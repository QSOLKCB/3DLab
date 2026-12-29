mod batch;
mod glb;
mod lighting;
mod portable;
mod project;
mod terrain;
mod track;

use serde_json::{json, Value};
use std::env;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use track::{Track, HZ, SWEEP};

const FORMAT: &str = "3dlab.agent/1";
const HELP: &str = "lab3d list
lab3d validate [FILE|-]
lab3d inspect [PROJECT|-]
lab3d batch [PLAN|-]
lab3d replay [FILE|-] [--ticks N] [--lateral N] [--csv NEW_FILE]
lab3d sweep [FILE|-] [--ticks N] [--lateral N,N,...] [--csv NEW_FILE]
lab3d terrain [FILE|-] [--csv NEW_FILE]
lab3d lighting [FILE|-] [--csv NEW_FILE]
Input defaults to stdin. Validate accepts experiment or project JSON, original portable ZIPs and binary GLBs.";
const MAX_BYTES: usize = 1048576;
type Measurement = (Value, &'static str, &'static str);
type Error = (&'static str, &'static str);
const USAGE: Error = ("USAGE", HELP);
const GRIP: Error = (
    "LATERAL",
    "Use distinct whole percentages from 40 to 160. Replay takes one value and sweep takes a list.",
);

fn integer(value: &Value, lo: usize, hi: usize) -> Option<usize> {
    let n = value.as_f64()?;
    (n.fract() == 0.0 && n >= lo as f64 && n <= hi as f64).then_some(n as usize)
}

fn table(rows: &[Value], columns: &str) -> String {
    let mut out = format!("{columns}\n");
    for row in rows {
        for (i, key) in columns.split(',').enumerate() {
            if i > 0 {
                out.push(',');
            }
            out.push_str(&row[key].to_string());
        }
        out.push('\n');
    }
    out
}

enum Input {
    Json(Value),
    Validated(Value),
}

fn input(path: &str, validate: bool) -> Result<Input, Error> {
    let mut reader: Box<dyn Read> = if path == "-" {
        Box::new(io::stdin())
    } else {
        Box::new(File::open(path).map_err(|_| ("IO", "Cannot open input."))?)
    };
    let mut buf = Vec::new();
    let error = ("IO", "Cannot read input.");
    reader
        .by_ref()
        .take(4)
        .read_to_end(&mut buf)
        .map_err(|_| error)?;
    let ext = Path::new(path)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("");
    // Treat an explicit binary suffix as a format requirement, even if a
    // corrupt header would otherwise look like another supported input.
    let zip = validate
        && (ext.eq_ignore_ascii_case("zip")
            || (!ext.eq_ignore_ascii_case("glb") && buf.starts_with(b"PK")));
    let model = validate && (buf == b"glTF" || ext.eq_ignore_ascii_case("glb"));
    let limit = if zip {
        portable::LIMIT
    } else if model {
        glb::LIMIT
    } else {
        MAX_BYTES
    };
    reader
        .take((limit + 1 - buf.len()) as u64)
        .read_to_end(&mut buf)
        .map_err(|_| error)?;
    if buf.len() > limit {
        return Err(("SIZE", "Input exceeds its byte limit."));
    }
    if zip || model {
        let (parsed, error) = if zip {
            (
                portable::validate(&buf),
                ("PORTABLE", "Invalid portable project ZIP."),
            )
        } else {
            (glb::validate(&buf), ("GLB", "Invalid embedded GLB."))
        };
        return parsed.map(Input::Validated).ok_or(error);
    }
    portable::json_bytes(&buf)
        .map(Input::Json)
        .ok_or(("JSON", "Expected one UTF-8 JSON input."))
}

// Write all bytes before publishing an exclusive destination. A source path,
// symlink or existing export can never be overwritten, even in a race.
fn export(path: &Path, data: &str) -> Result<(), Error> {
    let tmp = path.with_file_name(format!(".lab3d-{}.tmp", std::process::id()));
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&tmp)
        .map_err(|_| ("IO", "Cannot create CSV staging file."))?;
    let written = file
        .write_all(data.as_bytes())
        .and_then(|_| file.sync_all());
    drop(file);
    let saved = written.and_then(|_| fs::hard_link(&tmp, path));
    let _ = fs::remove_file(tmp);
    saved.map_err(|_| {
        (
            "IO",
            "Cannot publish CSV. Choose a new file on a writable filesystem.",
        )
    })
}

fn run() -> Result<Value, Error> {
    let mut args = env::args_os()
        .skip(1)
        .map(|arg| arg.into_string().map_err(|_| USAGE))
        .collect::<Result<Vec<_>, _>>()?
        .into_iter();
    let command = args.next().ok_or(USAGE)?;
    let ok = |result| Ok(json!({"format":FORMAT,"ok":true,"command":command,"result":result}));
    let replay = command == "replay";
    let simulate = replay || command == "sweep";
    if command == "list" && args.next().is_none() {
        return ok(json!({"experiments":[
            track::descriptor(),
            {"id":"3DL-003","name":"Terrain","input":"3dlab.terrain/1",
                "routes":[1000,5000,20000,100000],"interval":40,"seed":[0,u32::MAX]},
            {"id":"3DL-004","name":"Lighting","input":"3dl-lighting/1",
                "views":["chase","overhead","kerb"],"sizes":lighting::SIZES,"tick":480}
        ]}));
    }
    let scene = matches!(command.as_str(), "terrain" | "lighting");
    if !scene && !simulate && !matches!(command.as_str(), "validate" | "inspect" | "batch") {
        return Err(USAGE);
    }
    let (mut file, mut lateral, mut ticks, mut csv) = (None, None, None, None);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--lateral" if simulate && lateral.is_none() => {
                lateral = Some(args.next().ok_or(USAGE)?)
            }
            "--ticks" if simulate && ticks.is_none() => ticks = Some(args.next().ok_or(USAGE)?),
            "--csv" if (simulate || scene) && csv.is_none() => {
                let dest = args.next().ok_or(USAGE)?;
                if dest.starts_with('-') || dest.is_empty() {
                    return Err(USAGE);
                }
                csv = Some(PathBuf::from(dest));
            }
            "-" if file.is_none() => file = Some(arg),
            s if !s.starts_with('-') && file.is_none() => file = Some(arg),
            _ => return Err(USAGE),
        }
    }
    let validate = command == "validate";
    let data = match input(file.as_deref().unwrap_or("-"), validate)? {
        Input::Json(data) => data,
        Input::Validated(report) => return ok(report),
    };
    if command == "batch" {
        return ok(batch::run(&data)?);
    }
    // Preserve an invalid argument as null so the common validator rejects it
    // after checking the whole input trace, in the same order as batch jobs.
    let number = |arg: &str| json!(arg.parse::<usize>().ok());
    let ticks = ticks.as_deref().map(number);
    let lateral = lateral.as_deref().map(|arg| {
        if replay {
            number(arg)
        } else {
            Value::Array(arg.split(',').map(number).collect())
        }
    });
    ok(execute(
        &command,
        &data,
        ticks.as_ref(),
        lateral.as_ref(),
        csv,
    )?)
}

fn execute(
    command: &str,
    data: &Value,
    ticks: Option<&Value>,
    lateral: Option<&Value>,
    csv: Option<PathBuf>,
) -> Result<Value, Error> {
    let replay = command == "replay";
    let simulate = replay || command == "sweep";
    let validate = command == "validate";
    if command == "inspect" {
        return project::inspect(data).ok_or(("PROJECT", "Invalid 3D Lab project."));
    }
    if validate && data["format"] == "3dlab.project/1" {
        return project::validate(data).ok_or(("PROJECT", "Invalid 3D Lab project."));
    }
    let measured = if command == "terrain" || (validate && data["format"] == "3dlab.terrain/1") {
        let options = terrain::parse(data).ok_or(("TERRAIN", "Invalid terrain survey."))?;
        if validate {
            return Ok(options);
        }
        Some(terrain::run(&options))
    } else if command == "lighting" || (validate && data["format"] == "3dl-lighting/1") {
        let options = lighting::parse(data).ok_or(("LIGHTING", "Invalid lighting capture."))?;
        if validate {
            return Ok(options);
        }
        Some(lighting::run(&options))
    } else {
        None
    };
    if let Some((result, rows, columns)) = measured {
        if let Some(dest) = csv {
            export(&dest, &table(result[rows].as_array().unwrap(), columns))?;
        }
        return Ok(result);
    }
    let track = Track::parse(data).ok_or(("TRACE", "Invalid Copper Run trace."))?;
    if !simulate {
        return Ok(json!({"format":"3dlab.track/1","hz":HZ,"ticks":track.ticks}));
    }
    let limit = match ticks {
        None => track.ticks,
        Some(value) => integer(value, 1, track.ticks).ok_or((
            "TICKS",
            "Choose a positive tick count within the input trace.",
        ))?,
    };
    let grips = match lateral {
        None if replay => vec![track.lateral],
        None => SWEEP.to_vec(),
        Some(v) if replay => vec![integer(v, 40, 160).ok_or(GRIP)?],
        Some(v) => {
            let input = v
                .as_array()
                .filter(|a| (1..=121).contains(&a.len()))
                .ok_or(GRIP)?;
            let mut values = Vec::new();
            for part in input {
                let n = integer(part, 40, 160).ok_or(GRIP)?;
                if values.contains(&n) {
                    return Err(GRIP);
                }
                values.push(n);
            }
            values
        }
    };
    let (result, text) = track.run(&grips, limit, csv.is_some());
    if let Some(dest) = csv {
        export(&dest, &text)?;
    }
    Ok(result)
}

fn main() -> ExitCode {
    if matches!(
        env::args_os().nth(1).as_deref().and_then(|s| s.to_str()),
        Some("--help" | "-h")
    ) {
        eprintln!("{HELP}");
        return ExitCode::SUCCESS;
    }
    match run().and_then(|reply| {
        writeln!(io::stdout().lock(), "{reply}").map_err(|_| ("IO", "Cannot write stdout."))
    }) {
        Ok(()) => ExitCode::SUCCESS,
        Err((code, message)) => {
            let _ = writeln!(
                io::stderr().lock(),
                "{}",
                json!({"format":FORMAT,"ok":false,"error":{"code":code,"message":message}})
            );
            ExitCode::from(if code == "IO" { 3 } else { 2 })
        }
    }
}
