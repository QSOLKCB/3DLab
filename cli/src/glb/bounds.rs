// glTF uses column-major affine matrices. Evaluate every imported vertex,
// including sparse replacements, initial morph weights and skin matrices.
use super::*;

type Mat = [f64; 16];
type Point = [f64; 3];
const ID: Mat = [
    1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.,
];

fn mul(a: Mat, b: Mat) -> Mat {
    std::array::from_fn(|i| (0..4).map(|j| a[i % 4 + j * 4] * b[i / 4 * 4 + j]).sum())
}
fn point(a: &Mat, p: Point) -> Point {
    std::array::from_fn(|i| a[i] * p[0] + a[i + 4] * p[1] + a[i + 8] * p[2] + a[i + 12])
}

fn local(n: &Value) -> Option<Mat> {
    if n.get("matrix").is_some() {
        require(
            ["translation", "rotation", "scale"]
                .iter()
                .all(|k| n.get(k).is_none()),
        )?;
        let mut a = vector(n, "matrix", ID)?;
        require(a[3] == 0. && a[7] == 0. && a[11] == 0. && (a[15] - 1.).abs() <= 1e-12)?;
        // Matrix inversion during a studio pose bake can leave a one-ulp residual.
        a[15] = 1.;
        // A glTF matrix must be decomposable into TRS (no shear).
        for i in [0, 4, 8] {
            let j = (i + 4) % 12;
            let dot = |i: usize, j: usize| (0..3).map(|k| a[i + k] * a[j + k]).sum::<f64>();
            // Match the studio's TRS decomposition, which needs three basis vectors.
            require(dot(i, i) > 0.)?;
            require(dot(i, j).abs() <= 1e-6 * (dot(i, i) * dot(j, j)).sqrt())?;
        }
        return Some(a);
    }
    let [x, y, z, w] = vector(n, "rotation", [0., 0., 0., 1.])?;
    require((x * x + y * y + z * z + w * w - 1.).abs() < 1e-4)?;
    let [u, v, t] = vector(n, "scale", [1.; 3])?;
    let [a, b, c] = vector(n, "translation", [0.; 3])?;
    Some([
        (1. - 2. * (y * y + z * z)) * u,
        2. * (x * y + w * z) * u,
        2. * (x * z - w * y) * u,
        0.,
        2. * (x * y - w * z) * v,
        (1. - 2. * (x * x + z * z)) * v,
        2. * (y * z + w * x) * v,
        0.,
        2. * (x * z + w * y) * t,
        2. * (y * z - w * x) * t,
        (1. - 2. * (x * x + y * y)) * t,
        0.,
        a,
        b,
        c,
        1.,
    ])
}

fn values<'a>(data: &'a [Accessor], id: &Value) -> Option<&'a [f32]> {
    Some(&at(data, id)?.stats.as_ref()?.values)
}
fn bones(skin: &Value, data: &[Accessor], world: &[Mat]) -> Option<Vec<Mat>> {
    let mut out = Vec::new();
    for (i, joint) in list(skin, "joints")?.iter().enumerate() {
        let inverse = if let Some(id) = skin.get("inverseBindMatrices") {
            let m = values(data, id)?.get(i * 16..i * 16 + 16)?;
            std::array::from_fn(|k| m[k] as f64)
        } else {
            ID
        };
        out.push(mul(*at(world, joint)?, inverse));
    }
    Some(out)
}
fn triple(data: &[f32], i: usize) -> Point {
    std::array::from_fn(|k| data[3 * i + k] as f64)
}

pub(super) fn measure(doc: &Value, data: &[Accessor]) -> Option<Value> {
    let nodes = list(doc, "nodes")?;
    let mut world = vec![ID; nodes.len()];
    let mut stack = vec![];
    let mut order = vec![];
    for root in list(&doc["scenes"][0], "nodes")? {
        stack.push((index(nodes, root)?, ID));
    }
    while let Some((i, parent)) = stack.pop() {
        let n = &nodes[i];
        world[i] = mul(parent, local(n)?);
        require(world[i].iter().all(|x| x.is_finite()))?;
        for child in list(n, "children")? {
            stack.push((index(nodes, child)?, world[i]));
        }
        if n.get("mesh").is_some() {
            order.push(i);
        }
    }
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for i in order {
        let n = &nodes[i];
        let mesh = at(list(doc, "meshes")?, &n["mesh"])?;
        let bones = if let Some(id) = n.get("skin") {
            bones(at(list(doc, "skins")?, id)?, data, &world)?
        } else {
            vec![]
        };
        for p in list(mesh, "primitives")? {
            let attrs = &p["attributes"];
            let pos = values(data, &attrs["POSITION"])?;
            let skin = if bones.is_empty() {
                None
            } else {
                Some((
                    values(data, &attrs["JOINTS_0"])?,
                    values(data, &attrs["WEIGHTS_0"])?,
                ))
            };
            let mut morphs = vec![];
            let targets = list(p, "targets")?;
            for o in [mesh, n] {
                if let Some(w) = o.get("weights") {
                    let v = w.as_array()?;
                    require(v.len() == targets.len() && v.iter().all(Value::is_number))?;
                }
            }
            if let Some(weights) = n.get("weights").or_else(|| mesh.get("weights")) {
                for (t, w) in targets.iter().zip(weights.as_array()?) {
                    if let Some(id) = t.get("POSITION") {
                        morphs.push((values(data, id)?, w.as_f64()?));
                    }
                }
            }
            for v in 0..pos.len() / 3 {
                let mut q = triple(pos, v);
                for &(d, w) in &morphs {
                    let delta = triple(d, v);
                    for k in 0..3 {
                        q[k] += w * delta[k];
                    }
                }
                let r = if let Some((joints, weights)) = skin {
                    let weights = &weights[4 * v..4 * v + 4];
                    let total: f64 = weights.iter().map(|&x| x as f64).sum();
                    let mut out = [0.; 3];
                    for k in 0..4 {
                        let w = if total == 0. {
                            if k == 0 {
                                1.
                            } else {
                                0.
                            }
                        } else {
                            (weights[k] as f64 / total) as f32 as f64
                        };
                        if w != 0. {
                            let b = point(bones.get(joints[4 * v + k] as usize)?, q);
                            for j in 0..3 {
                                out[j] += b[j] * w;
                            }
                        }
                    }
                    out
                } else {
                    point(&world[i], q)
                };
                for k in 0..3 {
                    require((r[k] as f32).is_finite())?;
                    lo[k] = lo[k].min(r[k]);
                    hi[k] = hi[k].max(r[k]);
                }
            }
        }
    }
    let size: Point = std::array::from_fn(|k| hi[k] - lo[k]);
    let dim = size.iter().map(|x| x * x).sum::<f64>().sqrt();
    require(dim.is_finite() && dim >= 1e-7)?;
    Some(json!({"min":lo.map(round),"max":hi.map(round),"size":size.map(round)}))
}
