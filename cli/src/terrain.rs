// Native 3DL-003. Rebuild tiles on a global lattice, including a one-sample
// halo on every side. Only the 7 x 7 window and its survey statistics persist.
use crate::{integer, Measurement};
use serde_json::{json, Value};
use std::collections::HashMap;

pub fn parse(input: &Value) -> Option<Value> {
    for (key, n) in [
        ("interval", 40),
        ("simulationHz", 120),
        ("tileWidth", 192),
        ("cells", 24),
        ("residentTiles", 49),
    ] {
        if let Some(value) = input.get(key) {
            integer(value, n, n)?;
        }
    }
    let seed = integer(&input["seed"], 0, u32::MAX as usize)?;
    let metres = integer(&input["metres"], 1000, 100000)?;
    (input["format"] == "3dlab.terrain/1" && matches!(metres, 1000 | 5000 | 20000 | 100000))
        .then(|| json!({"format":input["format"],"seed":seed,"metres":metres}))
}

fn random(seed: u32, x: i32, s: i32) -> f64 {
    let mut h = seed ^ (x as u32).wrapping_mul(0x1f1f1f1f) ^ (s as u32).wrapping_mul(0x45d9f3b);
    h = (h ^ (h >> 16)).wrapping_mul(0x7feb352d);
    h = (h ^ (h >> 15)).wrapping_mul(0x846ca68b);
    (h ^ (h >> 16)) as f64 / 4294967296.
}
fn smooth(t: f64) -> f64 {
    t * t * (3. - 2. * t)
}
fn noise(seed: u32, x: f64, s: f64, scale: f64) -> f64 {
    let (x, s) = (x / scale, s / scale);
    let (i, j) = (x.floor() as i32, s.floor() as i32);
    let u = smooth(x - i as f64);
    let row = |k| {
        let a = random(seed, i, k);
        a + (random(seed, i + 1, k) - a) * u
    };
    let a = row(j);
    a + (row(j + 1) - a) * smooth(s - j as f64)
}
fn elevation(seed: u32, x: f64, s: f64) -> f64 {
    let bend =
        92. * (noise(seed ^ 117, 0., s, 230.) - 0.5) + 36. * (noise(seed ^ 37, 0., s, 104.) - 0.5);
    let bank = (x - bend).abs() - 30. - 23. * noise(seed ^ 9, x, s, 119.);
    let ridge = 1. - (2. * noise(seed ^ 73, x, s, 165.) - 1.).abs();
    let rock = noise(seed ^ 15, x, s, 62.) - 0.5;
    let scree = noise(seed ^ 54, x, s, 24.) - 0.5;
    let high = ((bank - 12.) / 203.).clamp(0., 1.);
    (bank * 0.36).min(38.)
        + smooth(high) * (6. + 111. * ridge * ridge + 44. * rock + 18. * scree)
        + 15. * rock
        + 6. * scree
        + 2. * (noise(seed ^ 123, x, s, 11.) - 0.5)
}
fn ground(seed: u32, x: f64, s: f64) -> f64 {
    let (i, j) = ((x / 8.).floor() * 8., (s / 8.).floor() * 8.);
    let (u, v) = ((x - i) / 8., (s - j) / 8.);
    let h = |a, b| elevation(seed, a, b).max(0.);
    let (a, b) = (h(i, j), h(i + 8., j + 8.));
    if u > v {
        a * (1. - u) + b * v + h(i + 8., j) * (u - v)
    } else {
        a * (1. - v) + b * u + h(i, j + 8.) * (v - u)
    }
}

fn colour(d: f64, ny: f64, v: f64) -> [f32; 3] {
    let rgb = if d < 0. {
        let k = (d * 0.24).exp();
        [0.012 + 0.068 * k, 0.16 + 0.46 * k, 0.245 + 0.29 * k]
    } else if d < 1.6 {
        [0.67, 0.63, 0.44]
    } else if d > 104. + 17. * v && ny > 0.55 {
        [0.86, 0.92, 0.98]
    } else if ny < 0.73 || d > 74. + 16. * v {
        [0.235, 0.247, 0.255]
    } else if d > 45. + 18. * v {
        [0.208, 0.29, 0.164]
    } else {
        [0.082, 0.244, 0.119]
    };
    let shade = if d < 0. {
        0.96 + 0.08 * v
    } else {
        0.78 + 0.41 * v
    };
    rgb.map(|c| (c * shade) as f32)
}

struct Vertex {
    position: [f32; 3],
    normal: [f32; 3],
    colour: [f32; 3],
}
struct Tile {
    vertices: Vec<Vertex>,
    triangles: usize,
}
fn tile(seed: u32, x: i32, s: i32) -> Tile {
    let mut heights = [0.; 27 * 27];
    for (k, z) in heights.iter_mut().enumerate() {
        let i = x * 24 + k as i32 % 27 - 1;
        let j = s * 24 + k as i32 / 27 - 1;
        *z = elevation(seed, (i * 8) as f64, (j * 8) as f64);
    }
    let mut vertices = Vec::with_capacity(625);
    let mut triangles = 24 * 24 * 2;
    for j in 0..25 {
        for i in 0..25 {
            let p = ((j + 1) * 27 + i + 1) as usize;
            let d = heights[p];
            let dx = heights[p - 1].max(0.) - heights[p + 1].max(0.);
            let dz = heights[p + 27].max(0.) - heights[p - 27].max(0.);
            let len = (dx * dx + 256. + dz * dz).sqrt();
            let (u, v) = (x * 24 + i, s * 24 + j);
            let normal = [dx / len, 16. / len, dz / len].map(|n| n as f32);
            let y = d.max(0.) as f32;
            vertices.push(Vertex {
                position: [(i * 8) as f32, y, (-j * 8) as f32],
                normal,
                colour: colour(d, 16. / len, random(seed ^ 341, u, v)),
            });
            if i < 24
                && j < 24
                && (3.0..=61.0).contains(&y)
                && normal[1] as f64 >= 0.8
                && random(seed ^ 71, u, v)
                    <= random(seed ^ 95, u.div_euclid(6), v.div_euclid(6)) * 0.72
            {
                triangles += 5;
            }
        }
    }
    Tile {
        vertices,
        triangles,
    }
}

#[derive(Default)]
struct Stats {
    generated: usize,
    retired: usize,
    edges: usize,
    mismatches: usize,
    gap: f64,
    normal: f64,
    colour: f64,
    first: Value,
}
impl Stats {
    fn border(
        &mut self,
        a: &Tile,
        b: &Tile,
        (x, s): (i32, i32),
        (dx, ds): (i32, i32),
        metres: f64,
    ) {
        self.edges += 1;
        let (mut gap, mut normal, mut colour) = (0f64, 0f64, 0f64);
        let mut first = None;
        for i in 0..25 {
            let u = if dx != 0 {
                i * 25 + dx.max(0) * 24
            } else {
                i + ds.max(0) * 600
            };
            let v = u - 24 * (dx + 25 * ds);
            let (p, q) = (&a.vertices[u as usize], &b.vertices[v as usize]);
            let mut dist = 0.;
            for (c, offset) in [dx * 192, 0, -ds * 192].into_iter().enumerate() {
                dist += (p.position[c] as f64 - q.position[c] as f64 - offset as f64).powi(2);
                normal = normal.max((p.normal[c] as f64 - q.normal[c] as f64).abs());
                colour = colour.max((p.colour[c] as f64 - q.colour[c] as f64).abs());
            }
            gap = gap.max(dist.sqrt());
            if gap + normal + colour > 0. {
                first.get_or_insert(i);
            }
        }
        self.gap = self.gap.max(gap);
        self.normal = self.normal.max(normal);
        self.colour = self.colour.max(colour);
        if let Some(i) = first {
            self.mismatches += 1;
            if self.first.is_null() {
                self.first = json!({"metres":metres,"tile":[x,s],"neighbour":[x+dx,s+ds],
                    "gap":gap,"normal":normal,"color":colour,"first":i});
            }
        }
    }
}

// The survey has fixed attitude, assisted thrust and no collision boxes.
struct Plane {
    p: [f64; 3],
    v: [f64; 3],
    tick: usize,
}
impl Plane {
    fn fly_to(&mut self, seed: u32, station: f64) {
        let dt = 1. / 120.;
        let length = |[x, y, z]: [f64; 3]| (x * x + y * y + z * z).sqrt();
        while -self.p[2] < station {
            let t = self.tick as f64 * dt;
            let thrust = [
                0.54 * (t * 0.11).cos() * 0.75,
                0.15 * (t * 0.19).sin() * 0.65,
                -1.,
            ];
            let gain = 1. / length(thrust);
            let acc =
                std::array::from_fn(|i| (thrust[i] * gain * 28. - self.v[i]) * (100. * 0.033));
            let scale = (52. / length(acc)).min(1.);
            for (i, a) in acc.into_iter().enumerate() {
                self.v[i] += a * scale * dt;
                self.p[i] += self.v[i] * dt;
            }
            let floor = ground(seed, self.p[0], -self.p[2]) + 22.;
            if self.p[1] < floor || self.p[1] > 240. {
                self.v[1] = 0.;
            }
            self.p[1] = self.p[1].max(floor).min(240.);
            self.tick += 1;
        }
    }
}

fn visible(dx: f64, ds: f64, y: f64) -> bool {
    let distance = |d: f64| ((d + 96.).abs() - 104.).max(0.).powi(2);
    if distance(dx) + distance(ds) >= 544f64.powi(2) {
        return false;
    }
    let tangent = 26f64.to_radians().tan();
    let tx = tangent * (764. / 451.);
    let (x, dy, z) = (dx + 96., 85. - y, -ds - 109.);
    let depth = (-4. * dy - 18. * z) / 340f64.sqrt();
    let up = (18. * dy - 4. * z) / 340f64.sqrt();
    depth + 185. >= 0.4
        && depth - 185. <= 1800.
        && x.abs() <= depth * tx + 185. * tx.hypot(1.)
        && up.abs() <= depth * tangent + 185. * tangent.hypot(1.)
}

pub fn run(data: &Value) -> Measurement {
    let seed = data["seed"].as_u64().unwrap() as u32;
    let metres = data["metres"].as_u64().unwrap();
    let mut plane = Plane {
        p: [0., 82., 0.],
        v: [0.; 3],
        tick: 0,
    };
    let mut tiles = HashMap::<(i32, i32), Tile>::new();
    let mut stats = Stats::default();
    let mut samples = vec![];
    let mut verified = 0;
    let fixed = |x: f64| (x * 1e6).round() / 1e6;
    for station in (0..=metres).step_by(40) {
        plane.fly_to(seed, station as f64);
        let [x, y, z] = plane.p;
        let (tx, ts) = ((x / 192.).floor() as i32, (-z / 192.).floor() as i32);
        tiles.retain(|&(i, j), _| (i - tx).abs() <= 3 && (j - ts).abs() <= 3);
        stats.retired = stats.generated - tiles.len();
        for j in ts - 3..=ts + 3 {
            for i in tx - 3..=tx + 3 {
                if tiles.contains_key(&(i, j)) {
                    continue;
                }
                let t = tile(seed, i, j);
                for (dx, ds) in [(0, -1), (-1, 0), (0, 1), (1, 0)] {
                    if let Some(other) = tiles.get(&(i + dx, j + ds)) {
                        stats.border(&t, other, (i, j), (dx, ds), -z);
                    }
                }
                tiles.insert((i, j), t);
                stats.generated += 1;
            }
        }
        let (mut calls, mut triangles) = (6, 4438);
        for (&(i, j), t) in &tiles {
            if visible((i * 192) as f64 - x, (j * 192) as f64 + z, y) {
                calls += 1;
                triangles += t.triangles;
            }
        }
        if stats.mismatches == 0 {
            verified = station;
        }
        samples.push(json!({"station":station,"tick":plane.tick,"x":fixed(x),"y":fixed(y),"forward":fixed(-z),
            "tileX":tx,"tileS":ts,"generated":stats.generated,"retired":stats.retired,
            "edges":stats.edges,"pairs":stats.edges*25,"mismatches":stats.mismatches,
            "maxGap":stats.gap,"maxNormal":stats.normal,"maxColor":stats.colour,
            "softwareCalls":calls,"softwareTriangles":triangles,"webgl2Calls":calls+1,"webgl2Triangles":triangles+1520}));
    }
    let report = json!({"seed":seed,"metres":metres,"interval":40,"simulationHz":120,
        "residentTiles":tiles.len(),"model":"3DL-003/764x451","samples":samples,
        "summary":{"generated":stats.generated,"retired":stats.retired,"edges":stats.edges,
            "pairs":stats.edges*25,"maxGap":stats.gap,"maxNormal":stats.normal,"maxColor":stats.colour,
            "mismatches":stats.mismatches,"firstFault":stats.first,"verifiedMetres":verified,"ticks":plane.tick}});
    (report,"samples","station,tick,x,y,forward,tileX,tileS,generated,retired,edges,pairs,mismatches,maxGap,maxNormal,maxColor,softwareCalls,softwareTriangles,webgl2Calls,webgl2Triangles")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn detects_bad_border() {
        let mut stats = Stats::default();
        let a = tile(42, -1, 0);
        let mut b = tile(42, 0, 0);
        stats.border(&a, &b, (-1, 0), (1, 0), 0.);
        assert_eq!(stats.mismatches, 0);
        b.vertices[25 * 7].position[1] += 2.;
        stats.border(&a, &b, (-1, 0), (1, 0), 0.);
        assert_eq!(stats.first["first"], 7);
        assert!(stats.gap > 1.);
    }
}
