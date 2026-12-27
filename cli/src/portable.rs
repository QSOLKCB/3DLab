// Read the exact stored ZIP profile emitted by site/src/archive.js. Names,
// offsets and headers are derived locally. No unzip step or file system paths.
use crate::{glb, integer, project};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

const META: usize = 256 * 1024;
const TOTAL: usize = 64 * 1024 * 1024;
pub const LIMIT: usize = TOTAL + 2 * META + 4096;
const PATHS: [&str; 10] = [
    "manifest.json",
    "project.json",
    "models/01.glb",
    "models/02.glb",
    "models/03.glb",
    "models/04.glb",
    "models/05.glb",
    "models/06.glb",
    "models/07.glb",
    "models/08.glb",
];

pub fn sha256(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

pub fn json_bytes(bytes: &[u8]) -> Option<Value> {
    serde_json::from_slice(bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes)).ok()
}

fn entries(bytes: &[u8]) -> Option<Vec<&[u8]>> {
    if bytes.len() > LIMIT {
        return None;
    }
    let end = bytes.len().checked_sub(22)?;
    let count = u16::from_le_bytes(bytes[end + 10..end + 12].try_into().ok()?) as usize;
    if !(2..=PATHS.len()).contains(&count) {
        return None;
    }
    let mut files = Vec::with_capacity(count);
    let mut directory = Vec::new();
    let mut offset = 0;
    let mut total = 0;
    for (i, name) in PATHS[..count].iter().enumerate() {
        let local = bytes.get(offset..offset + 30)?;
        let n = u32::from_le_bytes(local[18..22].try_into().ok()?) as usize;
        if n == 0 || n > if i < 2 { META } else { glb::LIMIT } {
            return None;
        }
        if i >= 2 {
            total += n;
            if total > TOTAL {
                return None;
            }
        }
        let start = offset + 30 + name.len();
        let body = bytes.get(start..start + n)?;
        let mut header = [0u8; 30];
        header[..4].copy_from_slice(b"PK\x03\x04");
        header[4] = 20;
        header[12] = 33;
        header[14..18].copy_from_slice(&crc32fast::hash(body).to_le_bytes());
        header[18..22].copy_from_slice(&(n as u32).to_le_bytes());
        header[22..26].copy_from_slice(&(n as u32).to_le_bytes());
        header[26] = name.len() as u8;
        if local != header || &bytes[offset + 30..start] != name.as_bytes() {
            return None;
        }
        directory.extend_from_slice(b"PK\x01\x02\x14\x00");
        directory.extend_from_slice(&header[4..]);
        directory.extend_from_slice(&[0; 10]);
        directory.extend_from_slice(&(offset as u32).to_le_bytes());
        directory.extend_from_slice(name.as_bytes());
        files.push(body);
        offset = start + n;
    }
    let mut footer = [0u8; 22];
    footer[..4].copy_from_slice(b"PK\x05\x06");
    footer[8] = count as u8;
    footer[10] = count as u8;
    footer[12..16].copy_from_slice(&(directory.len() as u32).to_le_bytes());
    footer[16..20].copy_from_slice(&(offset as u32).to_le_bytes());
    (bytes.get(offset..end)? == directory && bytes[end..] == footer).then_some(files)
}

pub fn validate(bytes: &[u8]) -> Option<Value> {
    let files = entries(bytes)?;
    let manifest = json_bytes(files[0])?;
    let models = manifest["models"].as_array()?;
    let show = manifest["showModel"].as_bool()?;
    if manifest["format"] != "3dlab.portable/1"
        || models.len() != files.len() - 2
        || manifest["projectSHA256"] != sha256(files[1])
    {
        return None;
    }
    let selected = manifest.get("selected")?;
    if models.is_empty() {
        if !selected.is_null() || show {
            return None;
        }
    } else {
        integer(selected, 0, models.len() - 1)?;
    }
    let settings = project::validate(&json_bytes(files[1])?)?;
    let mut output = vec![];
    let (mut size, mut triangles, mut vertices) = (0, 0, 0);
    for (i, m) in models.iter().enumerate() {
        let part = files[i + 2];
        let name = m["name"].as_str()?;
        if project::trim(name).is_empty()
            || name.encode_utf16().count() > 128
            || name
                .chars()
                .any(|c| c < ' ' || matches!(c, '/' | '\\' | '\x7f'))
            || m["path"] != PATHS[i + 2]
            || m["sha256"] != sha256(part)
        {
            return None;
        }
        integer(&m["size"], part.len(), part.len())?;
        let info = glb::inspect(part, &m["pose"])?;
        size += part.len();
        triangles += info.triangles;
        vertices += info.vertices;
        if triangles > 1_500_000 {
            return None;
        }
        output.push(json!({"path":PATHS[i+2],"name":name,"sha256":m["sha256"],
            "size":part.len(),"pose":glb::pose_summary(&m["pose"]),"info":info.report()}));
    }
    Some(
        json!({"format":"3dlab.portable/1","scene":settings["scene"],
        "projectSHA256":manifest["projectSHA256"],"selected":selected,"showModel":show,
        "models":output,"modelBytes":size,"triangles":triangles,"vertices":vertices}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_bad_directories() {
        for n in 0..100 {
            assert!(entries(&vec![0; n]).is_none());
        }
        let mut footer = [0; 22];
        footer[10] = 11;
        assert!(entries(&footer).is_none());
    }
}
