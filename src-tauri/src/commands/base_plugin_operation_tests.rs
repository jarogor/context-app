use super::capability_changes_activation;
use crate::plugin::contract::{CAPABILITY_PLUGIN_STORE, CAPABILITY_SETTINGS};

#[test]
fn активность_перезагружается_только_после_сторовой_операции() {
    assert!(capability_changes_activation(
        CAPABILITY_PLUGIN_STORE,
        "set_enabled"
    ));
    assert!(!capability_changes_activation(
        CAPABILITY_PLUGIN_STORE,
        "catalog"
    ));
    assert!(!capability_changes_activation(CAPABILITY_SETTINGS, "save"));
    assert!(!capability_changes_activation(CAPABILITY_SETTINGS, "set"));
}
