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
lab3d replay [FILE|-] [--ticks N] [--lateral N] [--csv NEW_FILE]
lab3d sweep [FILE|-] [--ticks N] [--lateral N,N,...] [--csv NEW_FILE]
Input defaults to stdin. Use a Copper Run trace from 3DL-002.";
const MAX_BYTES: u64 = 1048576;
type Error = (&'static str, &'static str);
const USAGE: Error = ("USAGE", HELP);
const GRIP: Error = (
    "LATERAL",
    "Use distinct whole percentages from 40 to 160. Replay takes one value and sweep takes a list.",
);

fn input(path: &str) -> Result<Value, Error> {
    let reader: Box<dyn Read> = if path == "-" {
        Box::new(io::stdin())
    } else {
        Box::new(File::open(path).map_err(|_| ("IO", "Cannot open input."))?)
    };
    let mut buf = Vec::new();
    reader
        .take(MAX_BYTES + 1)
        .read_to_end(&mut buf)
        .map_err(|_| ("IO", "Cannot read input."))?;
    if buf.len() as u64 > MAX_BYTES {
        return Err(("SIZE", "Input exceeds 1 MiB."));
    }
    serde_json::from_slice(&buf).map_err(|_| ("JSON", "Expected one UTF-8 JSON input."))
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
        return ok(track::catalogue());
    }
    if !simulate && command != "validate" {
        return Err(USAGE);
    }
    let (mut file, mut lateral, mut ticks, mut csv) = (None, None, None, None);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--lateral" if simulate && lateral.is_none() => {
                lateral = Some(args.next().ok_or(USAGE)?)
            }
            "--ticks" if simulate && ticks.is_none() => ticks = Some(args.next().ok_or(USAGE)?),
            "--csv" if simulate && csv.is_none() => {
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
    let data = input(file.as_deref().unwrap_or("-"))?;
    let track = Track::parse(&data).ok_or(("TRACE", "Invalid Copper Run trace."))?;
    if !simulate {
        return ok(json!({"format":"3dlab.track/1","hz":HZ,"ticks":track.ticks}));
    }
    let limit = match ticks {
        None => track.ticks,
        Some(s) => s
            .parse::<usize>()
            .ok()
            .filter(|n| *n > 0 && *n <= track.ticks)
            .ok_or((
                "TICKS",
                "Choose a positive tick count within the input trace.",
            ))?,
    };
    let grips = match lateral {
        None if replay => vec![track.lateral],
        None => SWEEP.to_vec(),
        Some(s) => {
            let mut values = Vec::new();
            for part in s.split(',') {
                let n = part.parse::<usize>().map_err(|_| GRIP)?;
                if !(40..=160).contains(&n) || values.contains(&n) || (replay && !values.is_empty())
                {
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
    ok(result)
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
