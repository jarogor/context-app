use std::path::Path;

use super::fs::Fs;
use super::metadata;
use super::models::{EntryKind, ExternalBook, ExternalFile, ExternalFileKind, FileListing};

const BOOK_FORMATS: &[&str] = &[
    "pdf", "djvu", "djv", "epub", "fb2", "fbz", "mobi", "azw", "azw3", "kfx", "lit", "lrf", "pdb",
    "prc", "cbz", "cbr", "cb7", "cbt", "chm", "doc", "docx", "odt", "rtf", "txt", "md", "textile",
    "rst", "adoc", "org", "html", "htm", "xhtml",
];

const MAX_DEPTH: usize = 64;

pub(crate) const PROBE_PRIORITY: i32 = 1;

pub(crate) fn probe(fs: &impl Fs) -> Result<Option<i32>, String> {
    match fs.list_dir("") {
        Ok(_) => Ok(Some(PROBE_PRIORITY)),
        Err(_) => Ok(None),
    }
}

pub(crate) fn list_files(fs: &impl Fs) -> Result<Vec<FileListing>, String> {
    let mut files = Vec::new();
    collect(fs, "", 0, &mut files)?;
    files.sort_by(|left, right| left.path.cmp(&right.path));
    Ok(files)
}

fn collect(
    fs: &impl Fs,
    path: &str,
    depth: usize,
    files: &mut Vec<FileListing>,
) -> Result<(), String> {
    for entry in fs.list_dir(path)? {
        if is_hidden(&entry.name) || entry.kind == EntryKind::Symlink {
            continue;
        }
        let child = join(path, &entry.name);
        match entry.kind {
            EntryKind::Dir => {
                if depth < MAX_DEPTH {
                    collect(fs, &child, depth + 1, files)?;
                }
            }
            EntryKind::File => {
                if is_book_file(&entry.name) {
                    files.push(FileListing {
                        path: child,
                        format: extension(&entry.name),
                        size: entry.size,
                        mtime_ms: entry.mtime_ms,
                    });
                }
            }
            EntryKind::Symlink => {}
        }
    }
    Ok(())
}

pub(crate) fn read_book(
    fs: &impl Fs,
    relative: &str,
    size: Option<u64>,
) -> (ExternalBook, Option<(Vec<u8>, String)>) {
    let file_name = relative.rsplit('/').next().unwrap_or(relative);
    let format = extension(file_name);
    let metadata = metadata::extract(fs, relative, &format, size);
    let title = metadata
        .title
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| file_stem(file_name));
    let book = ExternalBook {
        id: relative.to_string(),
        title,
        authors: metadata.authors,
        tags: Vec::new(),
        files: vec![ExternalFile {
            kind: ExternalFileKind::Book,
            path: relative.to_string(),
            format,
        }],
        language: metadata.language,
        published: metadata.published,
        publisher: metadata.publisher,
        description: metadata.description,
        identifier: metadata.identifier,
        ..ExternalBook::default()
    };
    (book, metadata.cover)
}

fn is_book_file(name: &str) -> bool {
    BOOK_FORMATS.contains(&extension(name).as_str())
}

fn extension(name: &str) -> String {
    Path::new(name)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
}

fn file_stem(name: &str) -> String {
    Path::new(name)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or(name)
        .to_string()
}

fn join(parent: &str, name: &str) -> String {
    if parent.is_empty() {
        name.to_string()
    } else {
        format!("{parent}/{name}")
    }
}

fn is_hidden(name: &str) -> bool {
    name.starts_with('.')
}

#[cfg(test)]
#[path = "scanner_tests.rs"]
mod tests;
