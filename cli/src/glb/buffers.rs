// Resolve each buffer view once, including the virtual Meshopt buffer.
// Read sparse overrides in order without expanding an entire accessor.
use super::*;
use std::borrow::Cow;

pub(super) struct View<'a> {
    pub data: Cow<'a, [u8]>,
    stride: Option<usize>,
}

fn range(v: &Value, limit: usize) -> Option<std::ops::Range<usize>> {
    let start = offset(v)?;
    let len = integer(&v["byteLength"], 1, limit)?;
    (start + len <= limit).then_some(start..start + len)
}
fn offset(v: &Value) -> Option<usize> {
    if v["byteOffset"].is_null() {
        Some(0)
    } else {
        integer(&v["byteOffset"], 0, 4 * LIMIT)
    }
}

fn decompress(m: &Value, source: &[u8], len: usize, stride: Option<usize>) -> Option<Vec<u8>> {
    let n = integer(&m["count"], 1, len)?;
    let width = integer(&m["byteStride"], 1, 256)?;
    require(n.checked_mul(width)? == len && stride.is_none_or(|s| s == width))?;
    let filter = m.get("filter").map_or(Some("NONE"), Value::as_str)?;
    let mode = m["mode"].as_str()?;
    if mode == "ATTRIBUTES" {
        require(width % 4 == 0)?;
        let mut out = vec![0; len];
        meshoptimizer::decode_vertex_buffer(&mut out, n, width, source, source.len()).ok()?;
        match filter {
            "NONE" => {}
            "OCTAHEDRAL" if matches!(width, 4 | 8) => {
                meshoptimizer::decode_filter_oct(&mut out, n, width).ok()?
            }
            "QUATERNION" if width == 8 => {
                meshoptimizer::decode_filter_quat(&mut out, n, width).ok()?
            }
            "EXPONENTIAL" => meshoptimizer::decode_filter_exp(&mut out, n, width).ok()?,
            _ => return None,
        }
        return Some(out);
    }
    require(matches!(width, 2 | 4) && filter == "NONE")?;
    let mut out = Vec::with_capacity(len);
    macro_rules! indices {
        ($t:ty) => {{
            let mut data = vec![0 as $t; n];
            match mode {
                "TRIANGLES" if n % 3 == 0 => {
                    meshoptimizer::decode_index_buffer(&mut data, n, source, source.len()).ok()?
                }
                "INDICES" => {
                    meshoptimizer::decode_index_sequence(&mut data, n, source, source.len()).ok()?
                }
                _ => return None,
            }
            for x in data {
                out.extend_from_slice(&x.to_le_bytes());
            }
        }};
    }
    if width == 2 {
        indices!(u16)
    } else {
        indices!(u32)
    }
    Some(out)
}

pub(super) fn views<'a>(doc: &Value, bin: &'a [u8]) -> Option<Vec<View<'a>>> {
    let buffers = doc["buffers"].as_array()?;
    require(matches!(buffers.len(), 1 | 2))?;
    let main = integer(&buffers[0]["byteLength"], 1, bin.len())?;
    require(bin.len() - main <= 3)?;
    let meshopt = uses(doc, MESHOPT);
    let fallback = if buffers.len() == 2 {
        require(
            meshopt
                && doc["extensionsRequired"]
                    .as_array()?
                    .iter()
                    .any(|e| e == MESHOPT),
        )?;
        integer(&buffers[1]["byteLength"], 1, 4 * LIMIT)?
    } else {
        0
    };
    let list = doc["bufferViews"].as_array()?;
    require(list.len() <= 16384)?;
    let mut out = Vec::new();
    let mut expanded = 0;
    for part in list {
        let id = integer(&part["buffer"], 0, 1)?;
        let bounds = range(part, if id == 0 { main } else { fallback })?;
        let stride = match part.get("byteStride") {
            Some(s) => Some(integer(s, 1, 256)?),
            None => None,
        };
        let data = if let Some(m) = part["extensions"].get(MESHOPT) {
            require(meshopt && m["buffer"].as_f64() == Some(0.))?;
            expanded += bounds.len();
            require(expanded <= 4 * LIMIT)?;
            let source = &bin[range(m, main)?];
            Cow::Owned(decompress(m, source, bounds.len(), stride)?)
        } else {
            require(id == 0)?;
            Cow::Borrowed(&bin[bounds])
        };
        out.push(View { data, stride });
    }
    Some(out)
}

#[derive(Default)]
pub(super) struct Stats {
    pub min: f64,
    pub max: f64,
    pub last: f64,
    pub increasing: bool,
    pub spread: bool,
    pub values: Vec<f32>,
}
impl Stats {
    pub fn new() -> Self {
        Self {
            min: f64::INFINITY,
            max: f64::NEG_INFINITY,
            last: f64::NEG_INFINITY,
            increasing: true,
            spread: false,
            values: Vec::new(),
        }
    }
    fn add(&mut self, x: f64) -> Option<()> {
        require(x.is_finite())?;
        self.min = self.min.min(x);
        self.max = self.max.max(x);
        self.increasing &= x > self.last;
        self.last = x;
        Some(())
    }
}

pub(super) struct Accessor<'a> {
    pub shape: &'a str,
    pub ty: usize,
    pub count: usize,
    pub components: usize,
    pub stats: Option<Stats>,
    pub(super) normalized: bool,
}
fn width(ty: usize) -> Option<usize> {
    match ty {
        5120 | 5121 => Some(1),
        5122 | 5123 => Some(2),
        5125 | 5126 => Some(4),
        _ => None,
    }
}
// Each element's range has already been checked against the view.
fn scalar(bytes: &[u8], ty: usize) -> f64 {
    match ty {
        5120 => bytes[0] as i8 as f64,
        5121 => bytes[0] as f64,
        5122 => i16::from_le_bytes([bytes[0], bytes[1]]) as f64,
        5123 => u16::from_le_bytes([bytes[0], bytes[1]]) as f64,
        5125 => u32::from_le_bytes(bytes[..4].try_into().unwrap()) as f64,
        5126 => f32::from_le_bytes(bytes[..4].try_into().unwrap()) as f64,
        _ => unreachable!(),
    }
}

fn component(x: f64, ty: usize, normalized: bool) -> Option<f32> {
    if !normalized {
        return Some(x as f32);
    }
    let divisor = match ty {
        5120 => 127.,
        5121 => 255.,
        5122 => 32767.,
        5123 => 65535.,
        _ => return None,
    };
    Some((x / divisor).max(-1.) as f32)
}

fn scan(a: &Value, views: &[View], n: usize, ty: usize, components: usize) -> Option<Stats> {
    let w = width(ty)?;
    let size = w * components;
    let (base, stride) = if let Some(index) = a.get("bufferView") {
        let view = at(views, index)?;
        let stride = view.stride.unwrap_or(size);
        require(stride >= size && stride <= 252 && stride % w == 0)?;
        let buf = view.data.get(offset(a)?..)?;
        require((n - 1) * stride + size <= buf.len())?;
        (Some(buf), stride)
    } else {
        (None, size)
    };
    let mut patches = Vec::new();
    if let Some(s) = a.get("sparse") {
        let count = integer(&s["count"], 1, n)?;
        let indices = &s["indices"];
        let index_type = integer(&indices["componentType"], 5121, 5125)?;
        require(matches!(index_type, 5121 | 5123 | 5125))?;
        let iw = width(index_type)?;
        let slice = |d: &Value, len: usize| {
            at(views, &d["bufferView"])?
                .data
                .get(offset(d)?..)?
                .get(..len)
        };
        let values = slice(&s["values"], count * size)?;
        let ids = slice(indices, count * iw)?;
        let mut previous = None;
        for (id, v) in ids.chunks_exact(iw).zip(values.chunks_exact(size)) {
            let i = scalar(id, index_type) as usize;
            require(i < n && previous.is_none_or(|p| i > p))?;
            previous = Some(i);
            patches.push((i, v));
        }
    }
    let mut patch = patches.into_iter().peekable();
    let mut stats = Stats::new();
    let mut first = [0.; 16];
    if components >= 3 {
        stats.values.reserve_exact(n * components);
    }
    let normalized = a["normalized"] == true;
    for i in 0..n {
        let bytes = if patch.peek().is_some_and(|p| p.0 == i) {
            Some(patch.next()?.1)
        } else {
            base.map(|buf| &buf[i * stride..])
        };
        for (k, initial) in first[..components].iter_mut().enumerate() {
            let x = bytes.map_or(0., |buf| scalar(&buf[k * w..], ty));
            stats.add(x)?;
            if components >= 3 {
                stats.values.push(component(x, ty, normalized)?);
            }
            if i == 0 {
                *initial = x;
            } else {
                stats.spread |= x != *initial;
            }
        }
    }
    Some(stats)
}

pub(super) fn accessors<'a>(doc: &'a Value, views: &[View]) -> Option<Vec<Accessor<'a>>> {
    let list = doc["accessors"].as_array()?;
    require(list.len() <= 16384)?;
    let mut total = 0;
    let mut scalars = 0;
    let mut out = vec![];
    for a in list {
        let count = integer(&a["count"], 1, 3_000_000)?;
        total += count;
        require(total <= 7_500_000)?;
        let shape = a["type"].as_str()?;
        let ty = integer(&a["componentType"], 5120, 5126)?;
        width(ty)?;
        let components = match shape {
            "SCALAR" => 1,
            "VEC2" => 2,
            "VEC3" => 3,
            "VEC4" => 4,
            "MAT4" => 16,
            _ => return None,
        };
        scalars += components * count;
        require(scalars <= 32 * 1024 * 1024)?;
        if let Some(v) = a.get("normalized") {
            require(v.is_boolean() && (v == false || ty <= 5123))?;
        }
        let stats = if a.get("bufferView").is_some() || a.get("sparse").is_some() {
            Some(scan(a, views, count, ty, components)?)
        } else {
            None
        };
        out.push(Accessor {
            shape,
            ty,
            count,
            components,
            stats,
            normalized: a["normalized"] == true,
        });
    }
    Some(out)
}

// Check the actual decoded counts before trusting compressed accessor metadata.
pub(super) fn draco(
    d: &Value,
    p: &Value,
    views: &[View],
    accessors: &mut [Accessor],
    points: usize,
    faces: usize,
) -> Option<()> {
    use draco_core::{DataType, DecodeLimits, MeshDecoder};
    let bytes = &at(views, &d["bufferView"])?.data;
    let limits = DecodeLimits::default()
        .with_max_faces(750000)
        .with_max_points(3000000)
        .with_max_decoded_bytes((4 * LIMIT) as u64);
    let mesh = MeshDecoder::new().decode_bytes(bytes, limits).ok()?;
    require(mesh.num_points() == points && mesh.num_faces() == faces)?;
    let mut indices = Stats::new();
    for f in mesh.faces() {
        for i in f {
            indices.add(i.0 as f64)?;
        }
    }
    require(indices.max < points as f64)?;
    if let Some(id) = p.get("indices") {
        let i = index(accessors, id)?;
        accessors[i].stats = Some(indices);
    }
    let attrs = d["attributes"].as_object()?;
    require(attrs.contains_key("POSITION"))?;
    for (key, unique) in attrs {
        let id = integer(unique, 0, u32::MAX as usize)?;
        let i = index(accessors, &p["attributes"][key])?;
        let a = &mut accessors[i];
        let attr = mesh.attribute_by_unique_id(id as u32)?;
        require(attr.num_components() as usize == a.components)?;
        let mut stats = Stats::new();
        macro_rules! read {
            ($t:ty) => {{
                let values = attr.read_values_strict::<$t>(points).ok()?;
                for (k, &v) in values.iter().enumerate() {
                    stats.add(v as f64)?;
                    if a.components >= 3 {
                        stats.values.push(component(v as f64, a.ty, a.normalized)?);
                    }
                    stats.spread |= values[k % a.components] != v;
                }
            }};
        }
        match attr.data_type() {
            DataType::Float32 => read!(f32),
            DataType::Int8 => read!(i8),
            DataType::Uint8 => read!(u8),
            DataType::Int16 => read!(i16),
            DataType::Uint16 => read!(u16),
            DataType::Uint32 => read!(u32),
            DataType::Int32 => read!(i32),
            _ => return None,
        }
        a.stats = Some(stats);
    }
    Some(())
}
