use crate::{execute, terrain, Error};
use serde_json::{json, Value};
use std::collections::HashSet;

const INVALID: Error = ("REQUEST", "Invalid batch structure or work budget.");

fn preflight(plan: &Value) -> Option<&[Value]> {
    let jobs = plan["jobs"].as_array()?;
    if plan["format"] != "3dlab.batch/1"
        || plan.as_object()?.len() != 2
        || !(1..=32).contains(&jobs.len())
    {
        return None;
    }
    let mut ids = HashSet::new();
    let (mut runs, mut metres) = (0, 0);
    for job in jobs {
        let id = job["id"].as_str()?;
        let cmd = job["command"].as_str()?;
        let input = job.get("input")?;
        if !(1..=48).contains(&id.len())
            || !id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
            || !ids.insert(id)
        {
            return None;
        }
        for key in job.as_object()?.keys() {
            match key.as_str() {
                "id" | "command" | "input" => {}
                "ticks" | "lateral" if matches!(cmd, "replay" | "sweep") => {}
                _ => return None,
            }
        }
        match cmd {
            "inspect" | "validate" => continue,
            "sweep" if job["lateral"].as_array().is_some_and(|a| a.len() > 8) => return None,
            "terrain" => {
                if let Some(options) = terrain::parse(input) {
                    metres += options["metres"].as_u64()?;
                }
            }
            "replay" | "sweep" | "lighting" => {}
            _ => return None,
        }
        runs += 1;
    }
    (runs <= 8 && metres <= 100000).then_some(jobs)
}

pub fn run(plan: &Value) -> Result<Value, Error> {
    let jobs = preflight(plan).ok_or(INVALID)?;
    let mut rows = Vec::with_capacity(jobs.len());
    let mut passed = 0;
    for job in jobs {
        let command = job["command"].as_str().ok_or(INVALID)?;
        let reply = execute(
            command,
            &job["input"],
            job.get("ticks"),
            job.get("lateral"),
            None,
        );
        let row = match reply {
            Ok(mut result) => {
                if command == "terrain" {
                    result = json!({"seed":result["seed"],"metres":result["metres"],
                        "stations":result["samples"].as_array().unwrap().len(),"summary":result["summary"]});
                }
                passed += 1;
                json!({"id":job["id"],"command":command,"ok":true,"result":result})
            }
            Err((code, _)) => json!({"id":job["id"],"command":command,"ok":false,"code":code}),
        };
        rows.push(row);
    }
    Ok(json!({"format":"3dlab.report/1","passed":passed,"failed":jobs.len()-passed,"jobs":rows}))
}
