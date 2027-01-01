use super::fs::Fs;
use super::models::BookMetadata;
use super::{djvu, epub, fb2, pdf};

const HEAD_WINDOW: u64 = 256 * 1024;

const PDF_TAIL_WINDOW: u64 = 512 * 1024;

const RANGE_FORMATS: &[&str] = &["pdf", "fb2", "djvu", "djv"];

pub(crate) fn extract(fs: &impl Fs, path: &str, format: &str, size: Option<u64>) -> BookMetadata {
    if !matches!(format, "epub" | "fb2" | "pdf" | "djvu" | "djv") {
        return BookMetadata::default();
    }
    match format {
        "epub" => fs
            .read_bytes(path)
            .map(|bytes| epub::extract(&bytes).unwrap_or_default())
            .unwrap_or_default(),
        _ => read_range_metadata(fs, path, format, size),
    }
}

fn read_range_metadata(fs: &impl Fs, path: &str, format: &str, size: Option<u64>) -> BookMetadata {
    let Some(total) = size else {
        return fs
            .read_bytes(path)
            .map(|bytes| extract_bytes(&bytes, format))
            .unwrap_or_default();
    };
    if !RANGE_FORMATS.contains(&format) {
        return BookMetadata::default();
    }
    let (offset, length) = if format == "pdf" {
        let length = PDF_TAIL_WINDOW.min(total);
        (total - length, length)
    } else {
        (0, HEAD_WINDOW.min(total))
    };
    let Ok(bytes) = fs.read_range(path, offset, length) else {
        return BookMetadata::default();
    };
    extract_bytes(&bytes, format)
}

fn extract_bytes(bytes: &[u8], format: &str) -> BookMetadata {
    match format {
        "fb2" => fb2::extract(bytes),
        "pdf" => pdf::extract(bytes),
        "djvu" | "djv" => djvu::extract(bytes),
        _ => BookMetadata::default(),
    }
}

pub(crate) fn cover(fs: &impl Fs, path: &str, format: &str) -> Option<(Vec<u8>, String)> {
    extract(fs, path, format, None).cover
}
