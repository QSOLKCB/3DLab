// Native port of site/src/{sim,test-track}.js and site/vendor/grip.js.
// The browser export can include stock and runs. Neither enters this model.
use serde_json::{json, Value};
use std::fmt::Write;

pub const HZ: usize = 120;
const MAX_TICKS: usize = HZ * 90;
const DT: f64 = 1.0 / HZ as f64;
const CARS: [(&str, f64); 3] = [("Jackal", 1.15), ("Mako", 1.0), ("Rampart", 1.48)];
pub const SWEEP: [usize; 3] = [60, 100, 140];

pub fn catalogue() -> Value {
    json!({"experiments":[{
        "id":"3DL-002","name":"Copper Run","input":"3dlab.track/1",
        "hz":HZ,"maxTicks":MAX_TICKS,"chassis":CARS.map(|car|car.0),
        "settings":{"grip":[40,160],"power":[55,165],"mass":[60,180],"lateral":[40,160]},
        "sweep":SWEEP
    }]})
}

pub struct Track {
    pub lateral: usize,
    pub ticks: usize,
    power: usize,
    grip: usize,
    mass: usize,
    trace: Vec<(usize, f64, f64, bool)>,
}

fn integer(value: &Value, lo: usize, hi: usize) -> Option<usize> {
    let n = value.as_f64()?;
    (n.fract() == 0.0 && n >= lo as f64 && n <= hi as f64).then_some(n as usize)
}

impl Track {
    pub fn parse(data: &Value) -> Option<Self> {
        if data["format"] != "3dlab.track/1" || data["hz"].as_f64() != Some(HZ as f64) {
            return None;
        }
        let settings = &data["setup"];
        let rows = data["trace"].as_array()?;
        if rows.is_empty() || rows.len() > MAX_TICKS {
            return None;
        }
        let mut ticks = 0;
        let mut trace = Vec::with_capacity(rows.len());
        for row in rows {
            if row.as_array()?.len() != 4 {
                return None;
            }
            let n = integer(&row[0], 1, MAX_TICKS)?;
            ticks += n;
            let pedal = row[1].as_f64()?;
            let steering = row[2].as_f64()?;
            if ticks > MAX_TICKS || pedal.abs() > 1.0 || steering.abs() > 1.0 {
                return None;
            }
            trace.push((n, pedal, steering, row[3].as_bool()?));
        }
        Some(Self {
            lateral: integer(&data["lateral"], 40, 160)?,
            power: integer(&settings["power"], 55, 165)?,
            grip: integer(&settings["grip"], 40, 160)?,
            mass: integer(&settings["mass"], 60, 180)?,
            trace,
            ticks,
        })
    }

    fn lap(&self, (car, factor): (&'static str, f64), lateral: usize, cap: usize) -> Run {
        let mass = factor * self.mass as f64 / 100.0;
        let limit = self.grip as f64 / 100.0 * (mass * 9.81);
        let ratio = lateral as f64 / 100.0;
        let (mut speed, mut vx, mut distance, mut offset, mut peak) =
            (0.0, 0.0, 0.0, 0.0_f64, 0.0_f64);
        let (mut tick, mut saturated, mut barrier, mut passed) = (0, 0, 0, 0);
        let mut missed = Vec::new();
        'drive: for &(n, pedal, side, brake) in &self.trace {
            let fx = if pedal > 0.0 {
                10.0 * self.power as f64 / 100.0 * pedal
            } else {
                16.0 * pedal
            } - if brake { 7.0 } else { 0.0 };
            for _ in 0..n {
                tick += 1;
                let fy = (side * 14.0 - vx * if brake { 1.2 } else { 2.4 }) / ratio;
                let demand = fx.hypot(fy);
                if demand >= limit {
                    saturated += 1;
                }
                let scale = if demand > limit { limit / demand } else { 1.0 };
                speed = (speed + (fx * scale / mass - 0.55 - speed * speed * 0.003) * DT)
                    .clamp(0.0, 68.0);
                let bend = (slope(distance + 1.0) - slope(distance - 1.0)) / 2.0;
                vx += (fy * scale * ratio / mass - 0.063 * bend * speed * speed) * DT;
                if speed < 2.0 {
                    vx *= 0.92;
                }
                distance += speed * DT;
                offset += vx * DT;
                if offset.abs() > 5.65 {
                    barrier += 1;
                    offset = offset.signum() * 5.65;
                    vx *= -0.25;
                    speed *= 0.984;
                }
                if passed < 10 && distance >= (90 + 95 * passed) as f64 {
                    let centre = [0.0, -3.8, 3.8, 0.0][passed % 4];
                    passed += 1;
                    if (centre - offset).abs() >= 2.8 {
                        missed.push(passed);
                    }
                }
                peak = peak.max(speed * 3.6);
                if distance >= 1000.0 || tick == cap {
                    break 'drive;
                }
            }
        }
        let elapsed = tick as f64 / HZ as f64;
        let metres = distance.min(1000.0);
        Run {
            car,
            lateral,
            tick,
            metres: rounded(metres, 3),
            finish: (distance >= 1000.0).then(|| rounded(elapsed, 3)),
            average: rounded(metres / elapsed * 3.6, 2),
            peak: rounded(peak, 2),
            saturated,
            percent: rounded(100.0 * saturated as f64 / tick as f64, 2),
            barrier,
            missed,
            unreached: 10 - passed,
        }
    }

    pub fn run(&self, grips: &[usize], ticks: usize, write_csv: bool) -> (Value, String) {
        let mut runs = Vec::new();
        let mut csv = String::new();
        if write_csv {
            csv.push_str("lateral_pct,chassis,ticks,finish_s,distance_m,avg_kmh,peak_kmh,saturated_ticks,saturated_pct,barrier_ticks,misses,unreached,missed_gates\n");
        }
        for &grip in grips {
            for car in CARS {
                let lap = self.lap(car, grip, ticks);
                if write_csv {
                    lap.append(&mut csv);
                }
                runs.push(lap.json());
            }
        }
        let result = json!({"hz":HZ,"ticks":ticks,"runs":runs,
            "setup":{"power":self.power,"grip":self.grip,"mass":self.mass}});
        (result, csv)
    }
}

fn slope(s: f64) -> f64 {
    0.456 * (s * 0.024).sin() + 0.222 * (s * 0.037).cos()
}

// Match JS toFixed for nonnegative measurements, including exact half ties.
// At p decimal places a binary tie is an odd multiple of 1 / 2^(p+1).
fn rounded(x: f64, p: usize) -> f64 {
    let scaled = x * (1u64 << (p + 1)) as f64;
    if scaled % 2.0 == 1.0 {
        let factor = 10_u32.pow(p as u32) as f64;
        return (x * factor).round() / factor;
    }
    format!("{x:.p$}").parse().unwrap()
}

struct Run {
    car: &'static str,
    lateral: usize,
    tick: usize,
    finish: Option<f64>,
    metres: f64,
    average: f64,
    peak: f64,
    saturated: usize,
    percent: f64,
    barrier: usize,
    missed: Vec<usize>,
    unreached: usize,
}

impl Run {
    fn json(&self) -> Value {
        json!({"chassis":self.car,"lateral":self.lateral,"ticks":self.tick,
            "finishSeconds":self.finish,"metres":self.metres,"averageKmh":self.average,
            "peakKmh":self.peak,"saturatedTicks":self.saturated,"saturatedPct":self.percent,
            "barrierTicks":self.barrier,"missed":self.missed.len(),"unreached":self.unreached,
            "missedGates":self.missed})
    }

    fn append(&self, csv: &mut String) {
        let finish = self
            .finish
            .map_or_else(|| "DNF".into(), |s| format!("{s:.3}"));
        let gates = self
            .missed
            .iter()
            .map(usize::to_string)
            .collect::<Vec<_>>()
            .join(" ");
        writeln!(
            csv,
            "{},{},{},{finish},{:.3},{:.2},{:.2},{},{:.2},{},{},{},{gates}",
            self.lateral,
            self.car,
            self.tick,
            self.metres,
            self.average,
            self.peak,
            self.saturated,
            self.percent,
            self.barrier,
            self.missed.len(),
            self.unreached
        )
        .unwrap();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn published_precision() {
        assert_eq!(rounded(1.125, 2), 1.13);
        assert_eq!(rounded(1.005, 2), 1.0);
        assert_eq!(rounded(2.0625, 3), 2.063);
    }
    #[test]
    fn published_nine_laps() {
        let input =
            serde_json::from_str(include_str!("../../site/agents/Copper-Run.json")).unwrap();
        let data = Track::parse(&input).unwrap();
        let (_, csv) = data.run(&SWEEP, data.ticks, true);
        assert_eq!(csv, include_str!("../../docs/test-track.csv"));
    }
}
