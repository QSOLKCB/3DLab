// Evaluate glTF material inputs at the centre of the UV square, at level 0.
// Colour maps are converted to linear light before interpolation.
use super::*;
use lab3d_pixels::{decode, Image, MAX_PIXELS};
use serde_json::Map;
type Rgba = [f64; 4];

fn scalar(o: &Value, key: &str, default: f64) -> Option<f64> {
    o.get(key).map_or(Some(default), Value::as_f64)
}
fn unit(x: f64) -> bool {
    (0.0..=1.0).contains(&x)
}
fn wrap(x: i64, n: usize, mode: usize) -> usize {
    let n = n as i64;
    let v = match mode {
        33071 => x.clamp(0, n - 1),
        33648 => {
            let y = x.rem_euclid(2 * n);
            y.min(2 * n - 1 - y)
        }
        _ => x.rem_euclid(n),
    };
    v as usize
}
fn linear(x: f64) -> f64 {
    if x <= 0.04045 {
        x / 12.92
    } else {
        ((x + 0.055) / 1.055).powf(2.4)
    }
}

fn sample(
    img: &Image,
    u: f64,
    v: f64,
    wraps: [usize; 2],
    nearest: bool,
    srgb: bool,
) -> Option<Rgba> {
    let (x, y) = (u * img.width as f64, v * img.height as f64);
    require(x.abs() < 4.5e15 && y.abs() < 4.5e15)?;
    let texel = |x: i64, y: i64| -> Rgba {
        let id = wrap(y, img.height, wraps[1]) * img.width + wrap(x, img.width, wraps[0]);
        std::array::from_fn(|i| {
            let c = img.rgba[id * 4 + i] as f64 / 255.;
            if i < 3 && srgb {
                linear(c)
            } else {
                c
            }
        })
    };
    if nearest {
        return Some(texel(x.floor() as i64, y.floor() as i64));
    }
    let (x, y) = (x - 0.5, y - 0.5);
    let (a, b) = (x.floor() as i64, y.floor() as i64);
    let (s, t) = (x - a as f64, y - b as f64);
    let (p, q, r, w) = (
        texel(a, b),
        texel(a + 1, b),
        texel(a, b + 1),
        texel(a + 1, b + 1),
    );
    Some(std::array::from_fn(|i| {
        ((1. - s) * p[i] + s * q[i]) * (1. - t) + ((1. - s) * r[i] + s * w[i]) * t
    }))
}

fn sampler(s: &Value) -> Option<[usize; 4]> {
    let value = |key: &str, d: usize| s.get(key).map_or(Some(d), |v| integer(v, 0, 65535));
    let a = value("wrapS", 10497)?;
    let b = value("wrapT", 10497)?;
    let mag = value("magFilter", 9729)?;
    let min = value("minFilter", 9987)?;
    require(
        [a, b].iter().all(|x| matches!(x, 10497 | 33071 | 33648))
            && matches!(mag, 9728 | 9729)
            && matches!(min, 9728 | 9729 | 9984..=9987),
    )?;
    Some([a, b, mag, min])
}

fn material(doc: &Value, images: &[Image], m: &Value, id: Option<usize>) -> Option<Value> {
    require(m.is_object())?;
    let p = &m["pbrMetallicRoughness"];
    require(m.get("pbrMetallicRoughness").is_none() || p.is_object())?;
    let unlit = m["extensions"].get("KHR_materials_unlit").is_some();
    let color = vector(p, "baseColorFactor", [1.; 4])?;
    let emission = vector(m, "emissiveFactor", [0.; 3])?;
    let strength = scalar(
        &m["extensions"]["KHR_materials_emissive_strength"],
        "emissiveStrength",
        1.,
    )?;
    let metallic = scalar(p, "metallicFactor", 1.)?;
    let roughness = scalar(p, "roughnessFactor", 1.)?;
    let normal_scale = scalar(&m["normalTexture"], "scale", 1.)?;
    let ao = scalar(&m["occlusionTexture"], "strength", 1.)?;
    let sided = m.get("doubleSided").map_or(Some(false), Value::as_bool)?;
    let mode = m.get("alphaMode").map_or(Some("OPAQUE"), Value::as_str)?;
    let cutoff = scalar(m, "alphaCutoff", 0.5)?;
    require(
        color.into_iter().all(unit)
            && emission.into_iter().all(unit)
            && [metallic, roughness, ao].into_iter().all(unit)
            && strength >= 0.
            && cutoff >= 0.
            && matches!(mode, "OPAQUE" | "MASK" | "BLEND"),
    )?;
    let mut maps = Map::new();
    let mut read = |key: &str, obj: &Value, srgb: bool, default: Rgba| -> Option<Rgba> {
        let Some(t) = obj.get(key) else {
            return Some(default);
        };
        let texture = at(list(doc, "textures")?, &t["index"])?;
        let src = index(images, &texture["source"])?;
        let s = match texture.get("sampler") {
            Some(i) => at(list(doc, "samplers")?, i)?,
            None => &Value::Null,
        };
        let [ws, wt, mag, min] = sampler(s)?;
        let transform = &t["extensions"]["KHR_texture_transform"];
        require(t["extensions"].get("KHR_texture_transform").is_none() || transform.is_object())?;
        let coord = t.get("texCoord").map_or(Some(0), |v| integer(v, 0, 3))?;
        let coord = transform
            .get("texCoord")
            .map_or(Some(coord), |v| integer(v, 0, 3))?;
        let offset = vector(transform, "offset", [0.; 2])?;
        let scale = vector(transform, "scale", [1.; 2])?;
        let angle = scalar(transform, "rotation", 0.)?;
        let (sin, cos) = angle.sin_cos();
        let u = offset[0] + 0.5 * (cos * scale[0] - sin * scale[1]);
        let v = offset[1] + 0.5 * (sin * scale[0] + cos * scale[1]);
        let pixel = sample(&images[src], u, v, [ws, wt], mag == 9728, srgb)?;
        maps.insert(
            key.into(),
            json!({"index":t["index"],"image":src,"texCoord":coord,
            "offset":offset,"scale":scale,"rotation":angle,"wrapS":ws,"wrapT":wt,
            "magFilter":mag,"minFilter":min,"srgb":srgb}),
        );
        Some(pixel)
    };
    let base = read("baseColorTexture", p, true, [1.; 4])?;
    let mr = read("metallicRoughnessTexture", p, false, [1.; 4])?;
    let em = read("emissiveTexture", m, true, [1.; 4])?;
    let oc = read("occlusionTexture", m, false, [1.; 4])?;
    let n = read("normalTexture", m, false, [0.5, 0.5, 1., 1.])?;
    let mut normal = [
        (2. * n[0] - 1.) * normal_scale,
        (2. * n[1] - 1.) * normal_scale,
        2. * n[2] - 1.,
    ];
    let len = normal.iter().map(|v| v * v).sum::<f64>().sqrt();
    require(len.is_finite())?;
    if len > 0. {
        normal = normal.map(|x| round(x / len));
    }
    let mut rgba: [f64; 4] = std::array::from_fn(|i| color[i] * base[i]);
    if mode == "OPAQUE" {
        rgba[3] = 1.;
    }
    let emissive: [f64; 3] = std::array::from_fn(|i| round(emission[i] * strength * em[i]));
    require(emissive.iter().all(|v| v.is_finite()))?;
    let lit = (!unlit).then(|| {
        json!({"metallic":round(metallic*mr[2]),"roughness":round(roughness*mr[1]),
        "occlusion":round(1.+ao*(oc[0]-1.)),"normal":normal,"emissive":emissive})
    });
    Some(
        json!({"index":id,"name":m.get("name").map_or(Some(""),Value::as_str)?,
        "unlit":unlit,"doubleSided":sided,"alphaMode":mode,"alphaCutoff":cutoff,
        "baseColorFactor":color,"metallicFactor":metallic,"roughnessFactor":roughness,
        "normalScale":normal_scale,"occlusionStrength":ao,"emissiveFactor":emission,
        "emissiveStrength":strength,"maps":maps,
        "sample":{"baseColor":rgba.map(round),"discard":mode=="MASK" && rgba[3]<cutoff,"lit":lit}}),
    )
}

pub(super) fn evaluate(doc: &Value, views: &[View]) -> Option<(Value, Value)> {
    let mut images = vec![];
    let mut reports = vec![];
    let mut budget = 2 * MAX_PIXELS;
    let declared = list(doc, "images")?;
    let materials = list(doc, "materials")?;
    require(declared.len() <= 256 && materials.len() <= 1024)?;
    for image in declared {
        let b = &at(views, &image["bufferView"])?.data;
        let mime = image["mimeType"].as_str()?;
        let b = image_container(b, mime)?;
        let img = decode(b, budget)?;
        budget -= img.width * img.height;
        reports.push(
            json!({"mimeType":mime,"width":img.width,"height":img.height,
            "rgbaSHA256":portable::sha256(&img.rgba)}),
        );
        images.push(img);
    }
    for s in list(doc, "samplers")? {
        require(s.is_object())?;
        sampler(s)?;
    }
    for t in list(doc, "textures")? {
        at(&images, &t["source"])?;
        if let Some(id) = t.get("sampler") {
            at(list(doc, "samplers")?, id)?;
        }
    }
    let mut result = vec![];
    for (i, m) in materials.iter().enumerate() {
        result.push(material(doc, &images, m, Some(i))?);
    }
    if list(doc, "meshes")?.iter().any(|m| {
        m["primitives"]
            .as_array()
            .is_some_and(|ps| ps.iter().any(|p| p.get("material").is_none()))
    }) {
        result.push(material(doc, &images, &json!({}), None)?);
    }
    Some((Value::Array(reports), Value::Array(result)))
}
