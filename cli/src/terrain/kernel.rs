// Shared by the native survey and optional Wasm renderer. Keep operation
// order in sync with site/src/terrain.js, including negative noise cells.
pub(super) fn random(seed: u32, x: i32, s: i32) -> f64 {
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
fn channel(seed: u32, s: f64) -> f64 {
    92. * (noise(seed ^ 117, 0., s, 230.) - 0.5) + 36. * (noise(seed ^ 37, 0., s, 104.) - 0.5)
}

fn relief(seed: u32, x: f64, s: f64, bend: f64) -> f64 {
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

pub(super) fn elevation(seed: u32, x: f64, s: f64) -> f64 {
    relief(seed, x, s, channel(seed, s))
}

pub(super) fn halo(seed: u32, x: i32, s: i32, out: &mut [f64; 729]) {
    for (j, row) in out.chunks_exact_mut(27).enumerate() {
        let forward = ((s * 24 + j as i32 - 1) * 8) as f64;
        let bend = channel(seed, forward);
        for (i, value) in row.iter_mut().enumerate() {
            let east = ((x * 24 + i as i32 - 1) * 8) as f64;
            *value = relief(seed, east, forward, bend);
        }
    }
}
