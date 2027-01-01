#[allow(unused_imports)]
pub(crate) use source_protocol::models::{
    DirEntry, EntryKind, ExternalBook, ExternalFile, ExternalFileKind, SourceCapabilities,
    SourceCatalog, SOURCE_PROTOCOL_VERSION,
};

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct BookListing {
    pub id: String,
    pub author: String,
    pub files: Vec<ExternalFile>,
    pub opf: Option<String>,
    pub signature: String,
    pub reliable: bool,
    pub size: Option<u64>,
    pub mtime_ms: Option<i64>,
}
