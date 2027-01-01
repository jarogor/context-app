pub mod models;
pub mod schema;
pub mod store;

pub use models::{DocumentKind, DocumentVersion, Owner, Upgrade};
pub use store::{read, read_or_default, write};

pub static PROJECTS: DocumentKind = DocumentKind {
    format: "context.projects",
    schema_name: "projects",
    owner: Owner::Core,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/projects.schema.json"),
    )],
};

pub static LIBRARY_HISTORY: DocumentKind = DocumentKind {
    format: "context.library-history",
    schema_name: "library-history",
    owner: Owner::Core,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/library-history.schema.json"),
    )],
};

pub static COVER_CACHE: DocumentKind = DocumentKind {
    format: "context.cover-cache",
    schema_name: "cover-cache",
    owner: Owner::Core,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/cover-cache.schema.json"),
    )],
};

pub static READER_CACHE: DocumentKind = DocumentKind {
    format: "context.reader-cache",
    schema_name: "reader-cache",
    owner: Owner::Core,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/reader-cache.schema.json"),
    )],
};

pub static DISABLED_PLUGINS: DocumentKind = DocumentKind {
    format: "context.disabled-plugins",
    schema_name: "disabled-plugins",
    owner: Owner::Core,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/disabled-plugins.schema.json"),
    )],
};

pub static UPDATES: DocumentKind = DocumentKind {
    format: "context.updates",
    schema_name: "updates",
    owner: Owner::Core,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/updates.schema.json"),
    )],
};

pub static PLUGIN_MANIFEST: DocumentKind = DocumentKind {
    format: "contract_version",
    schema_name: "plugin-manifest",
    owner: Owner::Framework,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/plugin-manifest.schema.json"),
    )],
};

pub static UPDATE_INDEX: DocumentKind = DocumentKind {
    format: "contract_version",
    schema_name: "update-index",
    owner: Owner::External,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/update-index.schema.json"),
    )],
};

pub static NOTES_STATE: DocumentKind = DocumentKind {
    format: "context.notes-state",
    schema_name: "notes-state",
    owner: Owner::Plugin,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/notes-state.schema.json"),
    )],
};

pub static SETTINGS_STATE: DocumentKind = DocumentKind {
    format: "context.settings-state",
    schema_name: "settings-state",
    owner: Owner::Plugin,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/settings-state.schema.json"),
    )],
};

pub static PLUGIN_STORE_STATE: DocumentKind = DocumentKind {
    format: "context.plugin-store-state",
    schema_name: "plugin-store-state",
    owner: Owner::Plugin,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/plugin-store-state.schema.json"),
    )],
};

pub static NOTES_SET: DocumentKind = DocumentKind {
    format: "context.notes-set",
    schema_name: "notes-set",
    owner: Owner::Plugin,
    versions: &[DocumentVersion::only(
        1,
        include_str!("../../../schemas/v1/notes-set.schema.json"),
    )],
};

pub static BOOK_PROPERTIES: DocumentKind = DocumentKind {
    format: "context.book-properties",
    schema_name: "book-properties",
    owner: Owner::Core,
    versions: &[
        DocumentVersion {
            version: 1,
            schema: include_str!("../../../schemas/v1/book-properties.schema.json"),
            upgrade: Some(upgrade_book_properties_1),
        },
        DocumentVersion::only(
            2,
            include_str!("../../../schemas/v2/book-properties.schema.json"),
        ),
    ],
};

fn upgrade_book_properties_1(_value: &mut serde_json::Value) -> Result<(), String> {
    Ok(())
}

pub static ALL: [&DocumentKind; 13] = [
    &PROJECTS,
    &LIBRARY_HISTORY,
    &COVER_CACHE,
    &READER_CACHE,
    &DISABLED_PLUGINS,
    &UPDATES,
    &PLUGIN_MANIFEST,
    &UPDATE_INDEX,
    &NOTES_STATE,
    &SETTINGS_STATE,
    &PLUGIN_STORE_STATE,
    &NOTES_SET,
    &BOOK_PROPERTIES,
];

#[cfg(test)]
#[path = "specs_tests.rs"]
mod specs;
