use serde_json::{json, Value};
pub fn validate(v: &Value) -> Option<Value> {
    check_map(&v["map"], v.get("world"))?;
    settings(v)?;
    Some(json!({"format":v["format"],"scene":v["scene"]}))
}

use crate::integer;
use std::collections::{HashSet, VecDeque};

const SCENES: [&str; 6] = ["road", "range", "sky", "flag", "studio", "editor"];
fn require(condition: bool) -> Option<()> {
    condition.then_some(())
}

fn settings(v: &Value) -> Option<()> {
    require(v["format"] == "3dlab.project/1" && SCENES.contains(&v["scene"].as_str()?))?;
    for id in SCENES {
        let c = &v["config"][id];
        for (key, min, max) in [
            ("model", 0, 2),
            ("paint", 0, 4),
            ("coat", 0, 4),
            ("grip", 40, 160),
            ("power", 55, 165),
            ("mass", 60, 180),
            ("speed", 60, 175),
            ("response", 40, 160),
            ("thrust", 40, 180),
            ("jump", 50, 160),
            ("sun", 0, 200),
            ("fill", 0, 200),
            ("haze", 0, 100),
            ("resolution", 50, 125),
            ("sens", 25, 200),
            ("walk", 60, 160),
            ("strafe", 0, 180),
        ] {
            integer(&c[key], min, max)?;
        }
        for key in ["shadow", "wire", "invert", "cull"] {
            c[key].as_bool()?;
        }
        for (key, options) in [
            ("time", &["Daylight", "Sunset", "Twilight"][..]),
            ("gun", &["Swift S6", "F-03 Driver"]),
            ("sight", &["Blade", "Arch"]),
            ("stock", &["Loop", "Fin"]),
            ("asset", &["Loadout", "Kite"]),
        ] {
            require(options.contains(&c[key].as_str()?))?;
        }
        if id == "sky" {
            if let Some(n) = c.get("seed") {
                integer(n, 0, u32::MAX as usize)?;
            }
            if let Some(d) = c.get("detail") {
                require(["reference", "low", "medium", "high"].contains(&d.as_str()?))?;
            }
            if let Some(t) = c.get("terrain") {
                t.as_bool()?;
            }
        }
    }
    for id in ["drive", "air", "shot", "rack", "ping", "bump"] {
        let sound = &v["sounds"][id];
        let duration = match sound["patch"].as_str()? {
            "engine" | "machinery" | "wind" | "rain" => 250,
            "impact" | "blaster" | "footstep" | "thunder" => 20,
            _ => return None,
        };
        sound["tone"].as_bool()?;
        for (key, min, max) in [
            ("duration", duration, 3000),
            ("seed", 1, 9999),
            ("variation", 0, 31),
            ("throttle", 0, 100),
            ("hz", 80, 3200),
            ("end", 80, 3200),
        ] {
            integer(&sound[key], min, max)?;
        }
    }
    Some(())
}

pub(crate) fn trim(name: &str) -> &str {
    // Match ECMAScript trim for room labels, including the byte order mark.
    name.trim_matches(|c: char| c == '\u{feff}' || c.is_whitespace() && c != '\u{85}')
}
fn list(v: &Value, max: usize) -> Option<&[Value]> {
    let a = v.as_array()?;
    (a.len() <= max).then_some(a)
}

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
struct Rect {
    x: usize,
    y: usize,
    w: usize,
    h: usize,
}
impl Rect {
    fn contains(&self, p: usize, stride: usize) -> bool {
        (self.x..self.x + self.w).contains(&(p % stride))
            && (self.y..self.y + self.h).contains(&(p / stride))
    }
}

struct Grid {
    cells: Vec<u8>,
    w: usize,
    h: usize,
}
impl Grid {
    fn point(&self, x: &Value, y: &Value) -> Option<(usize, usize)> {
        Some((integer(x, 1, self.w - 2)?, integer(y, 1, self.h - 2)?))
    }
    fn rect(&self, t: &[Value]) -> Option<Rect> {
        require(matches!(t.len(), 2 | 4 | 5))?;
        let (x, y) = self.point(&t[0], &t[1])?;
        let (w, h) = if t.len() == 2 {
            (1, 1)
        } else {
            (
                integer(&t[2], 1, self.w - x - 1)?,
                integer(&t[3], 1, self.h - y - 1)?,
            )
        };
        Some(Rect { x, y, w, h })
    }

    fn compile(map: &Value) -> Option<Self> {
        let plan = map["format"] == "plan/1";
        require(plan || map["format"] == "le/1")?;
        for key in map.as_object()?.keys() {
            require(match key.as_str() {
                "format" | "name" | "rooms" | "survey" => true,
                "size" | "links" | "marks" => plan,
                "rows" => !plan,
                _ => false,
            })?;
        }
        let name = map["name"].as_str()?;
        require(
            !trim(name).is_empty()
                && name.encode_utf16().count() <= 52
                && !name.chars().any(|c| c < ' '),
        )?;
        let (w, h, cells) = if plan {
            let size = map["size"].as_array()?;
            require(size.len() == 2)?;
            let (w, h) = (integer(&size[0], 5, 48)?, integer(&size[1], 3, 32)?);
            (w, h, vec![b'#'; w * h])
        } else {
            let rows = list(&map["rows"], 32)?;
            let (w, h) = (rows.first()?.as_str()?.len(), rows.len());
            require((5..=48).contains(&w) && h >= 3)?;
            let mut cells = Vec::with_capacity(w * h);
            for row in rows {
                let s = row.as_str()?;
                require(s.len() == w)?;
                cells.extend_from_slice(s.as_bytes());
            }
            (w, h, cells)
        };
        let mut g = Self { w, h, cells };
        if plan || map.get("rooms").is_some() {
            let mut labels = HashSet::new();
            for room in list(&map["rooms"], 256)? {
                let t = room.as_array()?;
                require(matches!(t.len(), 4 | 5))?;
                let r = g.rect(t)?;
                if let Some(label) = t.get(4) {
                    let s = label.as_str()?;
                    require(
                        !s.is_empty()
                            && trim(s) == s
                            && s.encode_utf16().count() <= 32
                            && !s.chars().any(|c| {
                                c < ' ' || matches!(c, '\u{7f}' | '\u{2028}' | '\u{2029}')
                            })
                            && labels.insert(s.to_lowercase()),
                    )?;
                }
                if plan {
                    for y in r.y..r.y + r.h {
                        let p = y * w + r.x;
                        g.cells[p..p + r.w].fill(b'.');
                    }
                }
            }
        }
        if plan {
            for link in list(&map["links"], 256)? {
                let t = link.as_array()?;
                require(t.len() == 4)?;
                let (x, y) = g.point(&t[0], &t[1])?;
                let (u, v) = g.point(&t[2], &t[3])?;
                require(x == u || y == v)?;
                for j in y.min(v)..=y.max(v) {
                    g.cells[j * w + x.min(u)..=j * w + x.max(u)].fill(b'.');
                }
            }
            let mut seen = HashSet::new();
            for mark in list(&map["marks"], 256)? {
                let t = mark.as_array()?;
                require(t.len() == 3)?;
                let (x, y) = g.point(&t[0], &t[1])?;
                let tile = t[2].as_str()?.as_bytes();
                require(tile.len() == 1 && seen.insert((x, y)))?;
                g.cells[y * w + x] = tile[0];
            }
        }
        for (p, &t) in g.cells.iter().enumerate() {
            require(b"#.~SEabAB".contains(&t))?;
            if p % w == 0 || p % w == w - 1 || p / w == 0 || p / w == h - 1 {
                require(t == b'#')?;
            }
        }
        Some(g)
    }

    // As in Level.check, arrival at E ends a path. Keep searching the
    // remaining states so an optional room must be reachable before the exit.
    fn search(
        &self,
        start: usize,
        need: usize,
        exclude: Option<Rect>,
    ) -> (Option<usize>, Vec<bool>) {
        let mut visited = vec![false; self.cells.len()];
        let mut seen = vec![[false; 4]; self.cells.len()];
        let mut queue = VecDeque::from([(start, 0usize, 0usize)]);
        let mut steps = None;
        while let Some((p, mask, d)) = queue.pop_front() {
            if seen[p][mask] || exclude.is_some_and(|r| r.contains(p, self.w)) {
                continue;
            }
            seen[p][mask] = true;
            visited[p] = true;
            if self.cells[p] == b'E' {
                steps.get_or_insert(d);
                continue;
            }
            for q in [p - self.w, p + 1, p + self.w, p - 1] {
                let next = match self.cells[q] {
                    b'#' | b'~' => continue,
                    b'A' if mask & 1 == 0 => continue,
                    b'B' if mask & 2 == 0 => continue,
                    b'E' if mask != need => continue,
                    b'a' => mask | 1,
                    b'b' => mask | 2,
                    _ => mask,
                };
                if !seen[q][next] {
                    queue.push_back((q, next, d + 1));
                }
            }
        }
        (steps, visited)
    }
}
fn check_map(map: &Value, world: Option<&Value>) -> Option<(Grid, usize, usize)> {
    let g = Grid::compile(map)?;
    if let Some(items) = world {
        let mut seen = HashSet::new();
        for item in list(items, 256)? {
            let row = item.as_array()?;
            require(row.len() == 3)?;
            let (x, y) = g.point(&row[0], &row[1])?;
            let tile = match row[2].as_str()? {
                "moss" | "slate" => b'.',
                "crate" | "pine" | "amber" | "cyan" => b'#',
                _ => return None,
            };
            require(seen.insert((x, y)) && g.cells[y * g.w + x] == tile)?;
        }
    }
    let count = |tile| g.cells.iter().filter(|&&t| t == tile).count();
    require(count(b'S') == 1 && count(b'E') == 1)?;
    let (a, b) = (count(b'a'), count(b'b'));
    require(a <= 1 && b <= 1 && (a == 1 || count(b'A') == 0) && (b == 1 || count(b'B') == 0))?;
    let start = g.cells.iter().position(|&t| t == b'S')?;
    let need = a + 2 * b;
    let (steps, reachable) = g.search(start, need, None);
    let steps = steps?;
    if let Some(survey) = map.get("survey") {
        for (key, value) in survey.as_object()? {
            let optional = match key.as_str() {
                "minSteps" => {
                    require(integer(value, 0, 6144)? <= steps)?;
                    continue;
                }
                "checkpoints" => false,
                "optionalRooms" => true,
                _ => return None,
            };
            let mut seen = HashSet::new();
            for item in list(value, 8)? {
                let t = item.as_array()?;
                require(t.len() == if optional { 4 } else { 2 })?;
                let r = g.rect(t)?;
                require(seen.insert(r))?;
                if optional {
                    require(
                        reachable
                            .iter()
                            .enumerate()
                            .any(|(p, &hit)| hit && r.contains(p, g.w)),
                    )?;
                }
                require(g.search(start, need, Some(r)).0.is_some() == optional)?;
            }
        }
    }
    Some((g, steps, reachable.into_iter().filter(|hit| *hit).count()))
}

pub fn inspect(v: &Value) -> Option<Value> {
    let (grid, steps, reachable) = check_map(&v["map"], v.get("world"))?;
    settings(v)?;
    let walkable = grid
        .cells
        .iter()
        .filter(|&&c| c != b'#' && c != b'~')
        .count();
    let c = &v["config"][v["scene"].as_str()?];
    let sky = &v["config"]["sky"];
    let mut placements = std::collections::BTreeMap::new();
    if let Some(items) = v["world"].as_array() {
        for item in items {
            *placements.entry(item[2].as_str()?).or_insert(0usize) += 1;
        }
    }
    Some(json!({
        "format":"3dlab.inspection/1","scene":v["scene"],
        "settings":{"time":c["time"],"haze":c["haze"],"shadow":c["shadow"],"wire":c["wire"],"resolution":c["resolution"]},
        "sky":{"seed":sky.get("seed").cloned().unwrap_or(json!(1983)),
               "terrain":sky["terrain"].as_bool().unwrap_or(false),"detail":sky["detail"].as_str().unwrap_or("reference")},
        "placements":placements,
        "map":{"width":grid.w,"height":grid.h,"steps":steps,"reachableCells":reachable,
               "walkableCells":walkable,"isolatedCells":walkable-reachable}
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gate_and_relay_order() {
        let mut doc: Value =
            serde_json::from_str(include_str!("../../site/agents/Project.json")).unwrap();
        assert!(validate(&doc).is_some());
        doc["map"] = json!({"format":"le/1","name":"Locked","rows":["######","#SAaE#","######"]});
        assert!(validate(&doc).is_none());
        doc["map"]["rows"][1] = json!("#SaAE#");
        assert!(validate(&doc).is_some());
        doc["map"]["survey"] = json!({"optionalRooms":[[2,1,1,1]]});
        assert!(validate(&doc).is_none());
    }
}
