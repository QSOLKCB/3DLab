// Independent CPU implementation of depth-map.js and lighting.js. The only
// external input is a choice of pose and budget. All binary data is embedded.
use crate::{integer, Measurement};
use serde_json::{json, Value};

pub const SIZES: [usize; 5] = [1024, 512, 256, 128, 0];
const W: usize = 960;
const H: usize = 540;
const BAKE: usize = 384;
const SPLITS: [f64; 4] = [0., 12., 32., 90.];

pub fn parse(input: &Value) -> Option<Value> {
    let view = input["view"].as_str()?;
    if input["format"] != "3dl-lighting/1" || !matches!(view, "chase" | "overhead" | "kerb") {
        return None;
    }
    for (key, n) in [("tick", 480), ("hz", 120), ("width", W), ("height", H)] {
        if let Some(v) = input.get(key) {
            integer(v, n, n)?;
        }
    }
    let size = match input.get("selectedSize") {
        Some(s) => integer(s, 0, 1024)?,
        None => 256,
    };
    let flag = |key: &str| input.get(key).map_or(Some(true), Value::as_bool);
    let (baked, contacts) = (flag("baked")?, flag("contacts")?);
    SIZES.contains(&size).then(||json!({"format":input["format"],"view":view,"selectedSize":size,"baked":baked,"contacts":contacts}))
}

// Only unpack build-time assets from tools/lighting-inputs.py. Each carries
// a length-prefixed JSON header and little-endian typed buffers.
fn unpack(bytes: &[u8]) -> (Value, Vec<u8>) {
    let mut raw = miniz_oxide::inflate::decompress_to_vec_zlib(bytes).unwrap();
    let end = 4 + u32::from_le_bytes(raw[..4].try_into().unwrap()) as usize;
    (
        serde_json::from_slice(&raw[4..end]).unwrap(),
        raw.split_off(end),
    )
}
fn casters() -> Vec<Vec<f64>> {
    let (lengths, geometry) = unpack(include_bytes!("../../site/agents/lighting/casters.z"));
    let mut xyz = geometry
        .chunks_exact(4)
        .map(|a| f32::from_le_bytes(a.try_into().unwrap()) as f64);
    lengths
        .as_array()
        .unwrap()
        .iter()
        .map(|n| xyz.by_ref().take(n.as_u64().unwrap() as usize).collect())
        .collect()
}
fn number(v: &Value) -> f64 {
    v.as_f64().unwrap()
}
fn matrix(v: &Value, scale: f64) -> [f64; 16] {
    std::array::from_fn(|i| number(&v[i]) * if i % 4 < 2 { scale } else { 1. })
}
struct Frame {
    header: Value,
    f: f64,
    depth: Vec<f64>,
    receivers: Vec<u16>,
}
impl Frame {
    fn new(view: &str) -> Self {
        let compressed: &[u8] = match view {
            "chase" => include_bytes!("../../site/agents/lighting/chase.z"),
            "overhead" => include_bytes!("../../site/agents/lighting/overhead.z"),
            "kerb" => include_bytes!("../../site/agents/lighting/kerb.z"),
            _ => unreachable!(),
        };
        let (header, bytes) = unpack(compressed);
        let (mut delta, mut bits) = (0u32, 0u32);
        let depth = bytes[..4 * W * H]
            .chunks_exact(4)
            .map(|a| {
                delta = delta.wrapping_add(u32::from_le_bytes(a.try_into().unwrap()));
                bits = bits.wrapping_add(delta);
                1. / f32::from_bits(bits) as f64
            })
            .collect();
        let receivers = bytes[4 * W * H..]
            .chunks_exact(2)
            .map(|a| u16::from_le_bytes(a.try_into().unwrap()))
            .collect();
        Self {
            f: number(&header["f"]),
            header,
            depth,
            receivers,
        }
    }

    fn contacts(&self) -> (Vec<u8>, usize) {
        let light = &self.header["light"];
        let [lx, ly, lz] = [0, 1, 2].map(|i| number(&light[i]));
        let mut samples = 0;
        let mut mask = vec![0; W * H];
        for (i, value) in mask.iter_mut().enumerate() {
            let d = self.depth[i];
            if self.receivers[i] == 0 || d > 32. {
                continue;
            }
            let px = ((i % W) as f64 + 0.5 - 480.) * d;
            let py = ((i / W) as f64 + 0.5 - 270.) * d;
            for step in 1..=16 {
                let t = step as f64 * 0.055;
                let ray = d - lz * t;
                if ray <= 0. {
                    break;
                }
                let u = (480. + (px + self.f * lx * t) / ray).floor();
                let v = (270. + (py - self.f * ly * t) / ray).floor();
                if u < 0. || v < 0. || u >= W as f64 || v >= H as f64 {
                    break;
                }
                samples += 1;
                let gap = ray - self.depth[v as usize * W + u as usize];
                if gap > 0.012 + 1.5 * d / self.f && gap < 0.24 {
                    *value = (255. * (1. - step as f64 / 17.)).round() as u8;
                    break;
                }
            }
        }
        (mask, samples)
    }

    fn ground(&self, meshes: &[Vec<f64>]) -> Vec<u8> {
        let spec = &self.header["maps"][0];
        let world = matrix(&self.header["pose"]["camera"]["world"], 1.);
        let uv = matrix(&spec["matrix"], 1.);
        let top = raster(spec, BAKE, 1., meshes);
        let vertical = &spec["vertical"];
        let (a, b) = (number(&vertical[0]), number(&vertical[1]));
        let heights: Vec<_> = top
            .iter()
            .map(|&v| ((v as f64 - b) / a).max(0.) as f32 as f64)
            .collect();
        let texture = bake(&heights);
        let mut mask = vec![0; W * H];
        for (i, value) in mask.iter_mut().enumerate() {
            if self.receivers[i] == 0 {
                continue;
            }
            let d = self.depth[i];
            let px = ((i % W) as f64 + 0.5 - 480.) * d / self.f;
            let py = (270. - (i / W) as f64 - 0.5) * d / self.f;
            let h = world[1] * px + world[5] * py - world[9] * d + world[13];
            if !(-0.07..=0.015).contains(&h) {
                continue;
            }
            let coord = |k: usize| uv[k] * px + uv[k + 4] * py - uv[k + 8] * d + uv[k + 12] - 0.5;
            *value = sample(BAKE, coord(0), coord(1), |j| texture[j] as f64).round() as u8;
        }
        mask
    }

    fn cascades(&self, n: usize, meshes: &[Vec<f64>]) -> Vec<u8> {
        let scale = n as f64 / 1024.;
        let mut mask = vec![0; W * H];
        for k in 1..SPLITS.len() {
            let spec = &self.header["maps"][k];
            let map = raster(spec, n, scale, meshes);
            let m = matrix(&spec["matrix"], scale);
            let bias = number(&spec["bias"]) / scale / 32.;
            for (i, value) in mask.iter_mut().enumerate() {
                let r = self.receivers[i];
                let d = self.depth[i];
                if r == 0 || d < SPLITS[k - 1] || d >= SPLITS[k] {
                    continue;
                }
                let px = ((i % W) as f64 + 0.5 - 480.) / self.f;
                let py = (270. - (i / W) as f64 - 0.5) / self.f;
                let coord = |j: usize| (m[j] * px + (m[j + 4] * py - m[j + 8])) * d + m[j + 12];
                let z = coord(2) - (r >> 8) as f64 * bias;
                if !(0.0..=1.0).contains(&z) {
                    continue;
                }
                let t = sample(n, coord(0) - 0.5, coord(1) - 0.5, |j| {
                    if z > map[j] as f64 {
                        1.
                    } else {
                        0.
                    }
                });
                *value = (255. * t).round() as u8;
            }
        }
        mask
    }
}

fn sample(n: usize, u: f64, v: f64, read: impl Fn(usize) -> f64) -> f64 {
    if u < 0. || v < 0. || u >= (n - 1) as f64 || v >= (n - 1) as f64 {
        return 0.;
    }
    let j = v as usize * n + u as usize;
    let (x, y) = (u.fract(), v.fract());
    let row = |k| read(k) * (1. - x) + read(k + 1) * x;
    row(j) * (1. - y) + row(j + n) * y
}

fn bake(heights: &[f64]) -> Vec<u8> {
    let mut texture = vec![0u8; BAKE * BAKE];
    let cell = 36. / BAKE as f64;
    for (i, value) in texture.iter_mut().enumerate() {
        let (x, y) = ((i % BAKE) as i32, (i / BAKE) as i32);
        let mut sum = 0.;
        for dx in -1..=1 {
            for dy in -1..=1 {
                if dx == 0 && dy == 0 {
                    continue;
                }
                let mut peak = 0f64;
                for r in [1, 2, 4, 8, 16, 32] {
                    let (u, v) = (x + r * dx, y + r * dy);
                    if u < 0 || v < 0 || u >= BAKE as i32 || v >= BAKE as i32 {
                        break;
                    }
                    let h = heights[v as usize * BAKE + u as usize];
                    let d2 = (r * r) as f64 * cell * cell * (dx * dx + dy * dy) as f64;
                    peak = peak.max(h * h / (h * h + d2) / (1. + d2));
                }
                sum += peak;
            }
        }
        *value = (255. * sum / 8.).round() as u8;
    }
    let mut smooth = texture.clone();
    for y in 1..BAKE - 1 {
        for x in 1..BAKE - 1 {
            let i = y * BAKE + x;
            let mut sum = 0;
            for j in [i - BAKE, i, i + BAKE] {
                for &v in &texture[j - 1..=j + 1] {
                    sum += v as u32;
                }
            }
            smooth[i] = ((sum + 4) / 9) as u8;
        }
    }
    smooth
}

// Preserve the browser's float32 projection and depth writes. Interpolation
// runs in double precision, beginning at the first covered pixel on each row.
fn raster(spec: &Value, n: usize, scale: f64, meshes: &[Vec<f64>]) -> Vec<f32> {
    let mut map = vec![1f32; n * n];
    for mesh in spec["meshes"].as_array().unwrap() {
        let m = matrix(&mesh[1], scale);
        for t in meshes[mesh[0].as_u64().unwrap() as usize].chunks_exact(9) {
            let vertex = |i: usize| {
                let project = |k: usize| {
                    (m[k] * t[i] + m[k + 4] * t[i + 1] + m[k + 8] * t[i + 2] + m[k + 12]
                        - if k < 2 { 0.5 } else { 0. }) as f32 as f64
                };
                [project(0), project(1), project(2)]
            };
            let [ax, ay, az] = vertex(0);
            let [bx, by, bz] = vertex(3);
            let [cx, cy, cz] = vertex(6);
            if ax.min(bx).min(cx).ceil().max(0.) > ax.max(bx).max(cx).floor().min(n as f64 - 1.) {
                continue;
            }
            let top = ay.min(by).min(cy).ceil().max(0.) as i32;
            let bottom = ay.max(by).max(cy).floor().min(n as f64 - 1.) as i32;
            if top > bottom {
                continue;
            }
            let area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
            if area.abs() < 1e-7 {
                continue;
            }
            let step = (by - cy) / area * (az - cz) + (cy - ay) / area * (bz - cz);
            let slope = (cx - bx) / area * (az - cz) + (ax - cx) / area * (bz - cz);
            let mut xy = [(ax, ay), (bx, by), (cx, cy)];
            xy.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap());
            let [(x0, y0), (x1, y1), (x2, y2)] = xy;
            let long = (x2 - x0) / (y2 - y0);
            let upper = if y0 == y1 { 0. } else { (x1 - x0) / (y1 - y0) };
            let lower = if y1 == y2 { 0. } else { (x2 - x1) / (y2 - y1) };
            for row in top..=bottom {
                let y = row as f64;
                let a = x0 + long * (y - y0);
                let b = if y < y1 || y2 == y1 {
                    x0 + upper * (y - y0)
                } else {
                    x1 + lower * (y - y1)
                };
                let left = (a.min(b) - 1e-6).ceil().max(0.) as i32;
                let right = (a.max(b) + 1e-6).floor().min(n as f64 - 1.) as i32;
                let mut z = cz + step * (left as f64 - cx) + slope * (y - cy);
                for x in left..=right {
                    let p = &mut map[row as usize * n + x as usize];
                    if z >= 0. && z < *p as f64 {
                        *p = z as f32;
                    }
                    z += step;
                }
            }
        }
    }
    map
}

struct Contour {
    edges: Vec<usize>,
    near: Vec<bool>,
}
impl Contour {
    fn new(mask: &[u8]) -> Self {
        let mut edges = vec![];
        let mut near = vec![false; mask.len()];
        for (i, &v) in mask.iter().enumerate() {
            let x = i % W;
            if v < 51
                || !(x > 0 && mask[i - 1] < 51
                    || x < W - 1 && mask[i + 1] < 51
                    || i >= W && mask[i - W] < 51
                    || i + W < mask.len() && mask[i + W] < 51)
            {
                continue;
            }
            edges.push(i);
            let y = i / W;
            for row in y.saturating_sub(1)..=(y + 1).min(H - 1) {
                let j = row * W + x;
                near[j] = true;
                if x > 0 {
                    near[j - 1] = true;
                }
                if x + 1 < W {
                    near[j + 1] = true;
                }
            }
        }
        Self { edges, near }
    }
    fn matches(&self, other: &Self) -> f64 {
        if self.edges.is_empty() {
            return 1.;
        }
        self.edges.iter().filter(|&&i| other.near[i]).count() as f64 / self.edges.len() as f64
    }
}

pub fn run(data: &Value) -> Measurement {
    let frame = Frame::new(data["view"].as_str().unwrap());
    let meshes = casters();
    let ao = frame.ground(&meshes);
    let (ray, samples) = frame.contacts();
    let layers = SIZES.map(|n| {
        if n == 0 {
            vec![0; W * H]
        } else {
            frame.cascades(n, &meshes)
        }
    });
    let combine = |index: usize, baked: bool, contacts: bool| -> Vec<u8> {
        frame
            .receivers
            .iter()
            .enumerate()
            .map(|(i, &r)| {
                let direct = (r & 255) as f64 / 255.;
                let blocker = layers[index][i].max(if contacts { ray[i] } else { 0 });
                let ambient = if baked { ao[i] } else { 0 };
                (direct * blocker as f64 + (1. - direct) * ambient as f64).round() as u8
            })
            .collect()
    };
    let reference = combine(0, true, true);
    let a = Contour::new(&reference);
    let measure = |k: usize, baked: bool, contacts: bool| {
        let mask = combine(k, baked, contacts);
        let b = Contour::new(&mask);
        let (mut intersection, mut union) = (0u32, 0u32);
        for (&x, &y) in mask.iter().zip(&reference) {
            intersection += x.min(y) as u32;
            union += x.max(y) as u32;
        }
        let overlap = if union > 0 {
            intersection as f64 / union as f64
        } else {
            1.
        };
        let recall = a.matches(&b);
        let precision = b.matches(&a);
        let f1 = if precision + recall > 0. {
            2. * precision * recall / (precision + recall)
        } else {
            0.
        };
        let size = SIZES[k];
        let texels = size * size * 3;
        json!({"size":size,"depthTexels":texels,"depthBytes":4*texels,"bakeBytes":if baked{BAKE*BAKE}else{0},
            "contactSteps":if contacts{16}else{0},"overlap":overlap,"edgePixels":b.edges.len(),
            "recall":recall,"precision":precision,"edgeF1":f1})
    };
    let selected = SIZES
        .iter()
        .position(|&n| data["selectedSize"] == n)
        .unwrap();
    let mut report = frame.header["pose"].clone();
    for key in ["baked", "contacts", "selectedSize"] {
        report[key] = data[key].clone();
    }
    report["contactSamples"] = json!(samples);
    report["measurements"] = (0..SIZES.len())
        .map(|i| measure(i, data["baked"] == true, data["contacts"] == true))
        .collect();
    report["isolated"] = json!({"cascades":measure(selected,false,false),"baked":measure(4,true,false),
        "contacts":measure(4,false,true),"unshadowed":measure(4,false,false)});
    (report,"measurements","size,depthTexels,depthBytes,bakeBytes,contactSteps,overlap,edgePixels,recall,precision,edgeF1")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn contacts_stay_inside_frame() {
        let frame = Frame::new("chase");
        let (mask, count) = frame.contacts();
        assert_eq!(count, 5388728);
        assert_eq!(mask.len(), W * H);
    }
    #[test]
    fn edges_do_not_wrap() {
        let mut mask = vec![255; W * H];
        mask[W] = 0;
        let contour = Contour::new(&mask);
        assert_eq!(contour.edges, vec![0, W + 1, 2 * W]);
        assert!(!contour.near[W - 1]);
    }
}
