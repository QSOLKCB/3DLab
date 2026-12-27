//! Straight RGBA8 in encoded row order. No colour management, premultiplication
//! or EXIF autorotation. The same scalar codecs run in the native and Wasm builds.
use std::io::Cursor;
use zune_jpeg::{
    zune_core::{bytestream::ZCursor, colorspace::ColorSpace, options::DecoderOptions},
    JpegDecoder,
};

pub struct Image {
    pub width: usize,
    pub height: usize,
    pub rgba: Vec<u8>,
}
pub const MAX_PIXELS: usize = 16_777_216;
const SIDE: usize = 8192;

fn count(w: usize, h: usize, budget: usize) -> Option<usize> {
    (w > 0 && h > 0 && w <= SIDE && h <= SIDE && w * h <= budget.min(MAX_PIXELS)).then(|| w * h)
}

pub fn decode(bytes: &[u8], budget: usize) -> Option<Image> {
    if bytes.starts_with(&[255, 216]) {
        let opts = DecoderOptions::default()
            .set_strict_mode(true)
            .set_max_width(SIDE)
            .set_max_height(SIDE)
            .jpeg_set_max_scans(128)
            .jpeg_set_out_colorspace(ColorSpace::RGBA);
        let mut decoder = JpegDecoder::new_with_options(ZCursor::new(bytes), opts);
        decoder.decode_headers().ok()?;
        let info = decoder.info()?;
        let (width, height) = (info.width as usize, info.height as usize);
        let n = count(width, height, budget)?;
        let mut rgba = decoder.decode().ok()?;
        if rgba.len() == n {
            rgba = rgba.into_iter().flat_map(|x| [x, x, x, 255]).collect();
        }
        return (rgba.len() == 4 * n).then_some(Image {
            width,
            height,
            rgba,
        });
    }
    let mut options = png::DecodeOptions::default();
    options.set_ignore_checksums(false);
    options.set_ignore_iccp_chunk(true);
    options.set_ignore_text_chunk(true);
    let mut decoder = png::Decoder::new_with_options(Cursor::new(bytes), options);
    decoder.set_transformations(png::Transformations::normalize_to_color8());
    let mut reader = decoder.read_info().ok()?;
    let info = reader.info();
    if info.animation_control.is_some() {
        return None;
    }
    let (width, height) = (info.width as usize, info.height as usize);
    let n = count(width, height, budget)?;
    let mut raw = vec![0; reader.output_buffer_size()?];
    let frame = reader.next_frame(&mut raw).ok()?;
    reader.finish().ok()?;
    use png::ColorType::*;
    let rgba = match frame.color_type {
        Rgba => raw,
        Rgb => raw
            .chunks_exact(3)
            .flat_map(|p| [p[0], p[1], p[2], 255])
            .collect(),
        Grayscale => raw.into_iter().flat_map(|x| [x, x, x, 255]).collect(),
        GrayscaleAlpha => raw
            .chunks_exact(2)
            .flat_map(|p| [p[0], p[0], p[0], p[1]])
            .collect(),
        Indexed => return None,
    };
    (rgba.len() == 4 * n).then_some(Image {
        width,
        height,
        rgba,
    })
}

// One instance per model. JS copies the result before the next reserve call.
// The host never supplies a pointer to Rust.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static BUFFER:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};
    }
    #[no_mangle]
    pub extern "C" fn reserve(size: usize) -> *mut u8 {
        if size > 32 * 1024 * 1024 {
            return std::ptr::null_mut();
        }
        BUFFER.with_borrow_mut(|b| {
            b.resize(size, 0);
            b.as_mut_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn pixels(budget: usize) -> *const u8 {
        BUFFER.with_borrow_mut(|b| {
            let Some(mut image) = decode(b, budget) else {
                return std::ptr::null();
            };
            image.rgba.extend_from_slice(&image.width.to_le_bytes());
            image.rgba.extend_from_slice(&image.height.to_le_bytes());
            *b = image.rgba;
            b.as_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn length() -> usize {
        BUFFER.with_borrow(Vec::len)
    }
}
