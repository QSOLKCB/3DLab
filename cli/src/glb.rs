// Independent implementation of the 3D Lab binary scene contract. Only the
// supplied slice is visible to the parser and geometry decoders.
mod bounds;
mod buffers;
mod surface;
use crate::{integer, portable};
use buffers::{Accessor, View};
use serde_json::{json, Value};
use std::collections::HashSet;
pub const LIMIT: usize = 32 * 1024 * 1024;
const DRACO: &str = "KHR_draco_mesh_compression";
const MESHOPT: &str = "EXT_meshopt_compression";
const QUANT: &str = "KHR_mesh_quantization";
const EXTENSIONS: [&str; 6] = [
    DRACO,
    MESHOPT,
    QUANT,
    "KHR_materials_unlit",
    "KHR_materials_emissive_strength",
    "KHR_texture_transform",
];

fn require(x: bool) -> Option<()> {
    x.then_some(())
}
fn index<T>(items: &[T], v: &Value) -> Option<usize> {
    integer(v, 0, items.len().checked_sub(1)?)
}
fn at<'a, T>(items: &'a [T], v: &Value) -> Option<&'a T> {
    items.get(index(items, v)?)
}
fn list<'a>(v: &'a Value, key: &str) -> Option<&'a [Value]> {
    match v.get(key) {
        None => Some(&[]),
        Some(a) => Some(a.as_array()?),
    }
}
fn uses(doc: &Value, name: &str) -> bool {
    doc["extensionsUsed"]
        .as_array()
        .is_some_and(|a| a.iter().any(|e| e == name))
}
fn metadata(v: &Value) -> Option<()> {
    match v {
        Value::Array(a) => {
            for item in a {
                metadata(item)?;
            }
        }
        Value::Object(o) => {
            for (k, val) in o {
                require(!matches!(
                    k.as_str(),
                    "uri" | "url" | "__proto__" | "prototype" | "constructor"
                ))?;
                if k == "extensions" {
                    require(val.as_object()?.iter().all(|(name, payload)| {
                        EXTENSIONS.contains(&name.as_str()) && payload.is_object()
                    }))?;
                }
                metadata(val)?;
            }
        }
        _ => {}
    }
    Some(())
}
fn chunks(bytes: &[u8]) -> Option<(Value, &[u8])> {
    require((28..=LIMIT).contains(&bytes.len()) && bytes.len() % 4 == 0)?;
    let read = |i| Some(u32::from_le_bytes(bytes.get(i..i + 4)?.try_into().ok()?) as usize);
    require(bytes.starts_with(b"glTF") && read(4)? == 2 && read(8)? == bytes.len())?;
    let end = read(12)?.checked_add(20)?;
    require(
        end <= 4 * 1024 * 1024
            && end % 4 == 0
            && end <= bytes.len() - 8
            && &bytes[16..20] == b"JSON",
    )?;
    require(&bytes[end + 4..end + 8] == b"BIN\0" && read(end)? == bytes.len() - end - 8)?;
    let doc = portable::json_bytes(&bytes[20..end])?;
    metadata(&doc)?;
    require(doc["asset"]["version"] == "2.0")?;
    for key in ["extensionsUsed", "extensionsRequired"] {
        for e in list(&doc, key)? {
            require(EXTENSIONS.contains(&e.as_str()?))?;
        }
    }
    Some((doc, &bytes[end + 8..]))
}

#[derive(Default)]
pub struct Info {
    pub triangles: usize,
    pub vertices: usize,
    morphs: usize,
    skins: usize,
    clips: usize,
    draco: bool,
    meshopt: bool,
    bounds: Value,
    images: Value,
    materials: Value,
}
impl Info {
    pub fn report(&self) -> Value {
        json!({"triangles":self.triangles,"vertices":self.vertices,"morphs":self.morphs,
            "skins":self.skins,"clips":self.clips,"draco":self.draco,"meshopt":self.meshopt,"bounds":self.bounds,"images":self.images,"materials":self.materials})
    }
}
fn primitive(
    p: &Value,
    skin: Option<usize>,
    data: &mut [Accessor],
    views: &[View],
    quant: bool,
    info: &mut Info,
) -> Option<bool> {
    require(p["mode"].is_null() || p["mode"].as_f64() == Some(4.))?;
    let attrs = p["attributes"].as_object()?;
    let pos = index(data, attrs.get("POSITION")?)?;
    let points = data[pos].count;
    require(
        data[pos].shape == "VEC3"
            && (data[pos].ty == 5126 || quant && matches!(data[pos].ty, 5120..=5123)),
    )?;
    let mut count = points;
    if let Some(id) = p.get("indices") {
        let idx = at(data, id)?;
        require(idx.shape == "SCALAR" && !idx.normalized && matches!(idx.ty, 5121 | 5123 | 5125))?;
        count = idx.count;
    }
    info.vertices += points;
    info.triangles += count / 3;
    require(count % 3 == 0 && info.vertices <= 3000000 && info.triangles <= 750000)?;
    for (name, id) in attrs {
        let a = at(data, id)?;
        require(a.count == points)?;
        let unsigned = matches!(a.ty, 5121 | 5123);
        let normalized = unsigned && a.normalized;
        match name.as_str() {
            "JOINTS_0" => require(a.shape == "VEC4" && unsigned && !a.normalized)?,
            "WEIGHTS_0" => require(a.shape == "VEC4" && (a.ty == 5126 || normalized))?,
            key if key.starts_with("TEXCOORD_") => {
                require(a.shape == "VEC2" && (a.ty == 5126 || normalized || quant && a.ty <= 5123))?
            }
            _ => {}
        }
    }
    if let Some(d) = p["extensions"].get(DRACO) {
        require(info.draco)?;
        buffers::draco(d, p, views, data, points, count / 3)?;
    }
    if let Some(id) = p.get("indices") {
        require(at(data, id)?.stats.as_ref()?.max < points as f64)?;
    }
    if let Some(joints) = skin {
        let j = at(data, attrs.get("JOINTS_0")?)?;
        let w = at(data, attrs.get("WEIGHTS_0")?)?;
        require(
            j.shape == "VEC4"
                && matches!(j.ty, 5121 | 5123)
                && w.shape == "VEC4"
                && !attrs.contains_key("JOINTS_1"),
        )?;
        require(j.stats.as_ref()?.max < joints as f64 && w.stats.as_ref()?.min >= 0.)?;
    }
    let targets = list(p, "targets")?;
    info.morphs += targets.len();
    require(targets.len() <= 32 && info.morphs <= 512)?;
    for t in targets {
        let obj = t.as_object()?;
        require(!obj.is_empty())?;
        for (key, id) in obj {
            let a = at(data, id)?;
            require(
                matches!(key.as_str(), "POSITION" | "NORMAL")
                    && a.shape == "VEC3"
                    && a.count == points,
            )?;
        }
    }
    Some(data[pos].stats.as_ref()?.spread)
}

fn animations(doc: &Value, seen: &HashSet<usize>, data: &[Accessor]) -> Option<Vec<f64>> {
    let clips = list(doc, "animations")?;
    require(clips.len() <= 128)?;
    let mut durations = vec![];
    let mut count = 0;
    for clip in clips {
        let mut duration = 0f64;
        let mut bindings = HashSet::new();
        let channels = clip["channels"].as_array()?;
        count += channels.len();
        require(!channels.is_empty() && count <= 8192)?;
        let samplers = clip["samplers"].as_array()?;
        for channel in channels {
            let target = &channel["target"];
            let n = integer(&target["node"], 0, 4095)?;
            require(seen.contains(&n))?;
            let path = target["path"].as_str()?;
            require(bindings.insert((n, path)))?;
            let (shape, arity) = match path {
                "translation" | "scale" => ("VEC3", 1),
                "rotation" => ("VEC4", 1),
                "weights" => {
                    let mesh = at(doc["meshes"].as_array()?, &doc["nodes"][n]["mesh"])?;
                    ("SCALAR", mesh["primitives"][0]["targets"].as_array()?.len())
                }
                _ => return None,
            };
            let s = at(samplers, &channel["sampler"])?;
            let input = at(data, &s["input"])?;
            let output = at(data, &s["output"])?;
            let factor = match s.get("interpolation") {
                None | Some(Value::Null) => 1,
                Some(mode) => match mode.as_str()? {
                    "LINEAR" | "STEP" => 1,
                    "CUBICSPLINE" => 3,
                    _ => return None,
                },
            };
            require(
                input.shape == "SCALAR"
                    && input.ty == 5126
                    && output.shape == shape
                    && output.count == input.count * arity * factor,
            )?;
            let times = input.stats.as_ref()?;
            require(times.increasing && times.min >= 0.)?;
            duration = duration.max(times.last);
        }
        durations.push(duration);
    }
    Some(durations)
}

fn check_pose(pose: &Value, durations: &[f64], morphs: usize) -> Option<()> {
    if pose.is_null() {
        return Some(());
    }
    let duration = if pose["clip"].as_f64() == Some(-1.) {
        0.
    } else {
        *at(durations, &pose["clip"])?
    };
    if let Some(blend) = pose.get("blend") {
        let primary = index(durations, &pose["clip"])?;
        let secondary = index(durations, &blend["clip"])?;
        require(primary != secondary && (0.0..=1.).contains(&blend["weight"].as_f64()?))?;
    }
    let weights = pose["weights"].as_array()?;
    require(
        (0.0..=duration).contains(&pose["time"].as_f64()?)
            && [0.25, 0.5, 1., 2.].contains(&pose["rate"].as_f64()?)
            && weights.len() == morphs
            && weights.iter().all(Value::is_number),
    )
}
pub fn pose_summary(pose: &Value) -> Value {
    if pose.is_null() {
        Value::Null
    } else {
        let mut result = json!({"clip":pose["clip"],"time":pose["time"],"rate":pose["rate"],"weights":pose["weights"]});
        if let Some(b) = pose.get("blend") {
            result["blend"] = json!({"clip":b["clip"],"weight":b["weight"]});
        }
        result
    }
}

// Validate PNG chunk boundaries and CRCs or the JPEG frame and scan headers.
// Reject invalid framing before passing any bytes to the pixel decoder.
// Three r169 includes up to three zero alignment bytes in the image view.
// Both PNG IEND and JPEG EOI have a nonzero final byte.
fn image_container<'a>(mut b: &'a [u8], mime: &str) -> Option<&'a [u8]> {
    if b.len() % 4 == 0 {
        for _ in 0..3 {
            let Some(shorter) = b.strip_suffix(&[0]) else {
                break;
            };
            b = shorter;
        }
    }
    let u32be = |i| Some(u32::from_be_bytes(b.get(i..i + 4)?.try_into().ok()?));
    let u16be = |i| Some(u16::from_be_bytes(b.get(i..i + 2)?.try_into().ok()?) as usize);
    if mime == "image/png" {
        require(b.starts_with(b"\x89PNG\r\n\x1a\n"))?;
        let mut i = 8;
        let mut data = false;
        while i + 12 <= b.len() {
            let len = u32be(i)? as usize;
            let end = (i + 12).checked_add(len)?;
            let kind = &b[i + 4..i + 8];
            require(end <= b.len() && crc32fast::hash(&b[i + 4..end - 4]) == u32be(end - 4)?)?;
            if i == 8 {
                require(kind == b"IHDR" && len == 13 && u32be(i + 8)? > 0 && u32be(i + 12)? > 0)?;
            }
            if kind == b"IDAT" && len > 0 {
                data = true;
            }
            if kind == b"IEND" {
                return (data && len == 0 && end == b.len()).then_some(b);
            }
            i = end;
        }
        return None;
    }
    require(mime == "image/jpeg" && b.starts_with(&[255, 216]) && b.ends_with(&[255, 217]))?;
    let mut i = 2;
    let mut frame = false;
    while i + 4 <= b.len() {
        require(b[i] == 255)?;
        while b.get(i) == Some(&255) {
            i += 1;
        }
        let marker = *b.get(i)?;
        i += 1;
        let size = u16be(i)?;
        require(size >= 2 && i + size <= b.len() - 2)?;
        if (0xc0..=0xcf).contains(&marker) && !matches!(marker, 0xc4 | 0xc8 | 0xcc) {
            require(size >= 8 && u16be(i + 3)? > 0 && u16be(i + 5)? > 0)?;
            frame = true;
        }
        if marker == 0xda {
            return (frame && size >= 6 && i + size < b.len() - 2).then_some(b);
        }
        i += size;
    }
    None
}

pub fn inspect(bytes: &[u8], pose: &Value) -> Option<Info> {
    let (doc, bin) = chunks(bytes)?;
    let nodes = doc["nodes"].as_array()?;
    let meshes = doc["meshes"].as_array()?;
    let skins = list(&doc, "skins")?;
    let scenes = doc["scenes"].as_array()?;
    require(
        nodes.len() <= 4096
            && meshes.len() <= 4096
            && scenes.len() == 1
            && (doc["scene"].is_null() || doc["scene"].as_f64() == Some(0.)),
    )?;
    let views = buffers::views(&doc, bin)?;
    let mut data = buffers::accessors(&doc, &views)?;
    let mut info = Info {
        draco: uses(&doc, DRACO),
        meshopt: uses(&doc, MESHOPT),
        skins: skins.len(),
        ..Default::default()
    };
    let quant = uses(&doc, QUANT);
    let mut seen = HashSet::new();
    let mut stack = Vec::new();
    let mut spread = false;
    for root in list(&scenes[0], "nodes")? {
        stack.push((index(nodes, root)?, 0));
    }
    while let Some((i, depth)) = stack.pop() {
        let node = &nodes[i];
        require(depth < 80 && seen.insert(i) && node.is_object() && node.get("camera").is_none())?;
        for (key, len) in [
            ("translation", 3),
            ("scale", 3),
            ("rotation", 4),
            ("matrix", 16),
        ] {
            if let Some(v) = node.get(key) {
                let a = v.as_array()?;
                require(a.len() == len && a.iter().all(Value::is_number))?;
            }
        }
        if let Some(m) = node.get("mesh") {
            let parts = at(meshes, m)?["primitives"].as_array()?;
            require(!parts.is_empty())?;
            let skin = match node.get("skin") {
                Some(id) => Some(at(skins, id)?["joints"].as_array()?.len()),
                None => None,
            };
            for p in parts {
                if let Some(mat) = p.get("material") {
                    at(list(&doc, "materials")?, mat)?;
                }
                spread |= primitive(p, skin, &mut data, &views, quant, &mut info)?;
            }
        }
        for c in list(node, "children")? {
            stack.push((index(nodes, c)?, depth + 1));
        }
    }
    require(info.triangles > 0 && spread && data.iter().all(|a| a.stats.is_some()))?;
    for skin in skins {
        let joints = skin["joints"].as_array()?;
        require((1..=256).contains(&joints.len()))?;
        let mut used = HashSet::new();
        for j in joints {
            let i = index(nodes, j)?;
            require(seen.contains(&i) && used.insert(i))?;
        }
        if let Some(root) = skin.get("skeleton") {
            require(seen.contains(&index(nodes, root)?))?;
        }
        if let Some(bind) = skin.get("inverseBindMatrices") {
            let a = at(&data, bind)?;
            require(a.shape == "MAT4" && a.ty == 5126 && a.count == joints.len())?;
        }
    }
    info.bounds = bounds::measure(&doc, &data)?;
    (info.images, info.materials) = surface::evaluate(&doc, &views)?;
    let durations = animations(&doc, &seen, &data)?;
    info.clips = durations.len();
    check_pose(pose, &durations, info.morphs)?;
    Some(info)
}

pub fn validate(bytes: &[u8]) -> Option<Value> {
    let info = inspect(bytes, &Value::Null)?;
    Some(
        json!({"format":"glb/2","size":bytes.len(),"sha256":portable::sha256(bytes),"info":info.report()}),
    )
}

fn vector<const N: usize>(obj: &Value, key: &str, mut out: [f64; N]) -> Option<[f64; N]> {
    if let Some(v) = obj.get(key) {
        let arr = v.as_array()?;
        require(arr.len() == N)?;
        for (d, n) in out.iter_mut().zip(arr) {
            *d = n.as_f64()?;
        }
    }
    Some(out)
}
fn round(x: f64) -> f64 {
    (x * 1e6).round() / 1e6
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn both_codecs_check_the_actual_triangles() {
        for bytes in [
            &include_bytes!("../../site/media/draco.glb")[..],
            &include_bytes!("../../site/media/meshopt.glb")[..],
        ] {
            let info = inspect(bytes, &Value::Null).unwrap();
            assert_eq!(info.triangles, 2776);
            assert_ne!(info.draco, info.meshopt);
            let mut bad = bytes.to_vec();
            let start = bytes.len() - chunks(bytes).unwrap().1.len();
            bad[start] = 0;
            assert!(inspect(&bad, &Value::Null).is_none());
        }
    }
    #[test]
    fn chart_decodes_every_channel_and_transforms_vertices() {
        let info = inspect(
            include_bytes!("../../site/agents/Surface.glb"),
            &Value::Null,
        )
        .unwrap();
        assert_eq!(info.bounds["min"], json!([-2.0, -3.0, 3.0]));
        assert_eq!(info.bounds["max"], json!([1.0, -1.0, 3.0]));
        let expected = [
            255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 64, 128, 192, 255,
        ];
        assert_eq!(info.images[0]["rgbaSHA256"], portable::sha256(&expected));
        let probe = &info.materials[0]["sample"];
        assert_eq!(probe["discard"], true);
        assert_eq!(probe["baseColor"], json!([0.6, 0.0, 0.0, 0.5]));
        assert_eq!(probe["lit"]["metallic"], round(0.5 * 192. / 255.));
    }
    #[test]
    fn pose_duration_comes_from_the_keys() {
        let model = include_bytes!("../../site/media/animation.glb");
        let mut pose = json!({"clip":1,"time":2,"rate":0.5,"weights":[]});
        assert!(inspect(model, &pose).is_some());
        pose["time"] = json!(2.001);
        assert!(inspect(model, &pose).is_none());
        pose["clip"] = json!(-1);
        pose["time"] = json!(0);
        assert!(inspect(model, &pose).is_some());
        pose["weights"] = json!([0.6]);
        assert!(inspect(model, &pose).is_none());
    }
    #[test]
    fn reject_truncated_or_misaligned_chunks() {
        let bytes = include_bytes!("../../site/media/kite.glb");
        for n in [0, 4, 11, 12, 16, 24, 28, bytes.len() - 4, bytes.len() - 1] {
            assert!(inspect(&bytes[..n], &Value::Null).is_none());
        }
        let mut wrong = bytes.to_vec();
        wrong[12..16].copy_from_slice(&u32::MAX.to_le_bytes());
        assert!(inspect(&wrong, &Value::Null).is_none());
    }
}
