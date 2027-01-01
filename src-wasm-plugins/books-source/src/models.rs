#[allow(unused_imports)]
pub(crate) use source_protocol::models::{
    BookMetadata, DirEntry, EntryKind, ExternalBook, ExternalFile, ExternalFileKind,
    SourceCapabilities, SourceCatalog, SOURCE_PROTOCOL_VERSION,
};

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct FileListing {
    pub path: String,
    pub format: String,
    pub size: Option<u64>,
    pub mtime_ms: Option<i64>,
}
