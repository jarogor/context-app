use super::*;
use crate::test_util;
use crate::test_util::cleanup;
use std::fs;
use std::sync::{Arc, Mutex};

const WAT_WITH_INVOKE: &str = r#"
    (module
      (func (export "invoke") (result i32)
        i32.const 0))
  "#;

fn setup_base_plugins(name: &str) -> PathBuf {
    let dir = test_util::test_root(&format!("app-state-{name}"));
    let plugin_dir = dir.join("base-sample");
    fs::create_dir_all(&plugin_dir).expect("директория плагина");
    fs::write(
        plugin_dir.join("plugin-manifest.json"),
        r#"{
        "contract_version": 1,
        "level": "framework", "kind": "framework",
        "id": "313fbeb9-8537-48bc-bb5f-5296e7b1c81e",
        "name": "sample",
        "description": "Образец базового плагина",
        "module": "plugin.wasm",
        "export": "invoke",
        "host_functions": []
      }"#,
    )
    .expect("манифест плагина");
    fs::write(plugin_dir.join("plugin.wasm"), WAT_WITH_INVOKE).expect("модуль");
    dir
}

fn state_with_base(name: &str, base_root: PathBuf) -> AppState {
    let app_state_root = test_util::test_root(&format!("app-state-root-{name}"));
    let session = PluginSession::idle(PathBuf::from("."), base_root.clone());
    let app_info = AppInfo::build("Контекст", "0.1.0", &app_state_root);
    let reader_config = ReaderConfig {
        directories: Vec::new(),
        disabled: Vec::new(),
        storage_root: app_state_root.clone(),
        cache: None,
    };
    let app_host_config = AppHostConfig {
        directories: vec![base_root.clone()],
        storage_root: app_state_root.join("storage"),
        user_plugins_dir: app_state_root.join("plugins"),
        activation_root: app_state_root.clone(),
        catalog_dirs: Vec::new(),
        cache: None,
    };
    AppState::new(
        session,
        app_state_root,
        app_info,
        reader_config,
        app_host_config,
    )
}

#[test]
fn app_host_is_lazy_at_creation() {
    let base_root = setup_base_plugins("lazy");
    let state = state_with_base("lazy", base_root.clone());
    assert!(
        state.app_host.is_none(),
        "runtime базовых плагинов не должен собираться при создании"
    );
    cleanup(&base_root);
}

#[test]
fn app_host_loads_on_first_access() {
    let base_root = setup_base_plugins("first-access");
    let mut state = state_with_base("first-access", base_root.clone());

    let names = state
        .with_app_host(|host| host.plugin_names())
        .expect("первое обращение дожидается готовности");
    assert_eq!(names, vec!["sample".to_string()], "базовый плагин загружен");

    let again = state
        .with_app_host(|host| host.plugin_names())
        .expect("повторное обращение использует готовый runtime");
    assert_eq!(again, vec!["sample".to_string()], "runtime переиспользован");

    cleanup(&base_root);
}

#[test]
fn app_host_handle_is_shared() {
    let base_root = setup_base_plugins("shared");
    let mut state = state_with_base("shared", base_root.clone());

    let first = state.app_host_handle();
    let second = state.app_host_handle();
    assert!(
        Arc::ptr_eq(&first, &second),
        "повторный дескриптор указывает на ту же фоновую сборку"
    );

    cleanup(&base_root);
}

#[test]
fn light_state_access_is_not_blocked_by_background_build() {
    let base_root = setup_base_plugins("nonblocking");
    let state = Arc::new(Mutex::new(state_with_base(
        "nonblocking",
        base_root.clone(),
    )));

    let handle = {
        let mut guard = state.lock().expect("замок состояния");
        guard.app_host_handle()
    };

    let readonly = state.lock().expect("лёгкое обращение при фоновой сборке");
    assert!(
        readonly.app_state_root().exists() || !readonly.app_state_root().as_os_str().is_empty(),
        "лёгкое чтение состояния доступно во время фоновой сборки"
    );
    drop(readonly);

    let names = handle
        .with_ready(|host| host.plugin_names())
        .expect("сборка завершилась");
    assert_eq!(names, vec!["sample".to_string()]);

    cleanup(&base_root);
}

#[test]
fn book_chunks_rebuild_the_whole_file() {
    let dir = test_util::test_root("app-state-book-chunk");
    fs::create_dir_all(&dir).expect("каталог книги");
    let path = dir.join("book.pdf");
    let bytes: Vec<u8> = (0..5000u32).map(|value| (value % 251) as u8).collect();
    fs::write(&path, &bytes).expect("файл книги");

    let mut state = state_with_base("book-chunk", dir.join("base"));
    let mut offset = 0;
    let mut parts = String::new();
    loop {
        let chunk = state
            .book_chunk_response(path.to_str().unwrap(), offset, 300)
            .expect("порция книги");
        let encoded = chunk["chunk"].as_str().expect("порция").to_string();
        let total = chunk["total"].as_u64().expect("полный размер") as usize;
        let next = chunk["next"].as_u64().expect("смещение конца") as usize;
        let done = chunk["done"].as_bool().expect("признак конца");

        assert_eq!(total, bytes.len(), "полный размер файла для прогресса");
        assert_eq!(
            &encoded,
            &base64::Engine::encode(
                &base64::engine::general_purpose::STANDARD,
                &bytes[offset..next],
            ),
            "порция содержит ровно свои байты"
        );
        assert!(next - offset <= 300, "порция не больше запрошенной длины");
        if !done {
            assert_eq!(next - offset, 300, "порция ровно запрошенной длины");
            assert!(!encoded.contains('='), "промежуточная порция без паддинга");
        }
        parts.push_str(&encoded);
        offset = next;
        if done {
            break;
        }
        assert!(offset < bytes.len(), "чтение не зацикливается");
    }

    assert_eq!(offset, bytes.len());
    assert_eq!(
        parts,
        base64::Engine::encode(&base64::engine::general_purpose::STANDARD, &bytes,)
    );

    cleanup(&dir);
}

#[test]
fn support_report_contains_everything_needed_to_investigate() {
    let info = AppInfo::build("Контекст", "1.2.3", Path::new("/data/context"));
    let entry =
        |name: &str, kind: &str, version: &str, description: &str, enabled: bool| PluginEntry {
            id: format!("id-{name}"),
            name: name.to_string(),
            version: version.to_string(),
            level: "application".to_string(),
            kind: kind.to_string(),
            description: description.to_string(),
            enabled,
            removable: false,
            sample: false,
        };
    let installed = vec![
        entry("books-source", "books", "0.1.0", "Источник книг", true),
        entry("format-pdf", "format", "0.2.0", "Плагин формата PDF", true),
        entry(
            "format-djvu",
            "format",
            "0.1.0",
            "Плагин формата DjVu",
            false,
        ),
    ];
    let loaded = vec![entry(
        "books-source",
        "books",
        "0.1.0",
        "Источник книг",
        true,
    )];
    let source = crate::update::UpdateSource {
        kind: "file".to_string(),
        location: "/data/updates".to_string(),
    };
    let diagnostics = Some("2026-11-01T10:00:00.000Z ERROR [core] вызов упал\n".to_string());

    let report = build_support_report(&info, &installed, &loaded, Some(&source), diagnostics);

    assert!(report.contains("Версия: 1.2.3"), "версия в отчёте");
    assert!(report.contains("Платформа:"), "платформа в отчёте");
    assert!(report.contains("/data/context"), "расположение данных");
    assert!(
        report.contains("format-pdf"),
        "незагруженный плагин в отчёте"
    );
    assert!(
        report.contains("format-djvu"),
        "отключённый плагин в отчёте"
    );
    assert!(
        report.contains("Плагины: установлено 3, загружено 1, отключено 1"),
        "счётчики состава: {report}"
    );
    assert!(
        report.contains("books-source [books] 0.1.0 — Источник книг — загружен"),
        "назначение, версия и состояние: {report}"
    );
    assert!(report.contains("Плагин формата PDF"), "описание плагина");
    assert!(
        report.contains("format-pdf [format] 0.2.0 — Плагин формата PDF — не загружен"),
        "признак незагруженного: {report}"
    );
    assert!(
        report.contains("format-djvu [format] 0.1.0 — Плагин формата DjVu — отключён"),
        "признак отключённого: {report}"
    );
    assert!(
        report.contains("file: /data/updates"),
        "источник обновлений"
    );
    assert!(
        report.contains("ERROR [core] вызов упал"),
        "журнал диагностики целиком"
    );
}

#[test]
fn support_report_is_honest_about_an_empty_journal() {
    let info = AppInfo::build("Контекст", "1.0.0", Path::new("/data"));
    let report = build_support_report(&info, &[], &[], None, None);

    assert!(report.contains("журнал пуст или недоступен"), "{report}");
    assert!(report.contains("ни один плагин не найден"), "{report}");
    assert!(report.contains("Плагины: установлено 0"), "{report}");
    assert!(report.contains("(не задан)"), "{report}");
}
