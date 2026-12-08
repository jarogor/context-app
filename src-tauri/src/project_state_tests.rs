use super::*;
use crate::test_util;

/// Вкладка тестового проекта.
fn tab(id: &str, path: &str, zoom: u32, position: f64) -> ProjectTab {
    ProjectTab {
        id: id.to_string(),
        path: path.to_string(),
        title: format!("Книга {path}"),
        format: "epub".to_string(),
        zoom,
        position,
        mode: "scroll".to_string(),
        name: None,
        description: None,
        icon: None,
        color: None,
    }
}

/// Проект с одной вкладкой.
fn project(id: &str, name: &str) -> ProjectRecord {
    ProjectRecord {
        id: id.to_string(),
        name: name.to_string(),
        created_at_millis: 1_700_000_000_000,
        opened_at_millis: 1_700_000_001_000,
        description: None,
        icon: None,
        color: None,
        layout: DEFAULT_LAYOUT.to_string(),
        pane_tab_ids: Vec::new(),
        tabs: vec![tab("t1", "book-1", 120, 42.5)],
        active_tab_id: Some("t1".to_string()),
    }
}

#[test]
fn missing_file_loads_empty_registry() {
    let root = test_util::test_root("projects-missing");

    let file = load(&root).expect("загрузка");

    assert!(file.projects.is_empty());
    assert_eq!(file.active_project_id, None);
    test_util::cleanup(&root);
}

#[test]
fn saves_and_loads_registry() {
    let root = test_util::test_root("projects-roundtrip");
    let file = ProjectsFile {
        projects: vec![project("ws-1", "Исследование"), project("ws-2", "Второе")],
        active_project_id: Some("ws-2".to_string()),
        note_set_projects: std::collections::BTreeMap::from([(
            "ns-1".to_string(),
            vec!["ws-2".to_string(), "ws-1".to_string()],
        )]),
    };

    save(&root, &file).expect("сохранение");
    let loaded = load(&root).expect("загрузка");

    assert_eq!(loaded, file);
    assert_eq!(
        loaded.note_set_projects.get("ns-1").map(Vec::as_slice),
        Some(["ws-2".to_string(), "ws-1".to_string()].as_slice()),
        "история проектов набора переживает перезапуск"
    );
    test_util::cleanup(&root);
}

#[test]
fn keeps_projects_tabs_independent() {
    let root = test_util::test_root("projects-independent");
    let mut first = project("ws-1", "Первое");
    first.tabs = vec![
        tab("t1", "book-1", 100, 10.0),
        tab("t2", "book-1", 160, 80.0),
    ];
    let second = project("ws-2", "Второе");
    let file = ProjectsFile {
        projects: vec![first, second],
        active_project_id: Some("ws-1".to_string()),
        ..Default::default()
    };

    save(&root, &file).expect("сохранение");
    let loaded = load(&root).expect("загрузка");

    assert_eq!(loaded.projects[0].tabs.len(), 2);
    assert_eq!(loaded.projects[0].tabs[1].zoom, 160);
    assert_eq!(loaded.projects[1].tabs.len(), 1);
    assert_eq!(loaded.projects[1].tabs[0].zoom, 120);
    test_util::cleanup(&root);
}

#[test]
fn defaults_missing_tab_fields() {
    let root = test_util::test_root("projects-defaults");
    std::fs::create_dir_all(&root).expect("каталог");
    std::fs::write(
        root.join("projects.json"),
        r#"{"projects":[{"id":"ws-1","name":"Первое","tabs":[{"id":"t1","path":"book.epub","title":"Книга"}]}]}"#,
    )
    .expect("файл");

    let file = load(&root).expect("загрузка");

    assert_eq!(file.projects[0].tabs[0].zoom, 100);
    assert_eq!(file.projects[0].tabs[0].position, 0.0);
    assert_eq!(file.projects[0].tabs[0].name, None);
    assert_eq!(file.projects[0].tabs[0].color, None);
    assert_eq!(file.projects[0].active_tab_id, None);
    assert_eq!(file.active_project_id, None);
    test_util::cleanup(&root);
}

#[test]
fn saves_and_loads_tab_appearance() {
    let root = test_util::test_root("projects-appearance");
    let mut decorated = tab("t1", "book-1", 100, 10.0);
    decorated.name = Some("Черновик".to_string());
    decorated.description = Some("сравнение глав".to_string());
    decorated.icon = Some("star".to_string());
    decorated.color = Some("blue".to_string());
    let file = ProjectsFile {
        projects: vec![ProjectRecord {
            tabs: vec![decorated.clone()],
            ..project("ws-1", "Первое")
        }],
        active_project_id: Some("ws-1".to_string()),
        ..Default::default()
    };

    save(&root, &file).expect("сохранение");
    let loaded = load(&root).expect("загрузка");

    assert_eq!(loaded.projects[0].tabs[0], decorated);
    // Незаданные поля оформления не пишутся в файл: контракт остаётся прежним.
    save(
        &root,
        &ProjectsFile {
            projects: vec![project("ws-2", "Второе")],
            active_project_id: None,
            ..Default::default()
        },
    )
    .expect("сохранение без оформления");
    let raw = std::fs::read_to_string(root.join("projects.json")).expect("файл");
    assert!(!raw.contains("description"));
    test_util::cleanup(&root);
}

#[test]
fn migrates_legacy_single_project() {
    let root = test_util::test_root("projects-migrate");
    std::fs::create_dir_all(&root).expect("каталог");
    std::fs::write(
        root.join("workspace.json"),
        r#"{"tabs":[{"id":"t1","book_id":"book-1","title":"Книга","zoom":140,"position":25.0}],"active_tab_id":"t1"}"#,
    )
    .expect("файл");

    let file = load(&root).expect("загрузка");

    assert_eq!(file.projects.len(), 1);
    assert_eq!(file.projects[0].id, DEFAULT_PROJECT_ID);
    assert_eq!(file.projects[0].name, DEFAULT_PROJECT_NAME);
    assert_eq!(file.projects[0].tabs[0].zoom, 140);
    assert_eq!(file.projects[0].active_tab_id.as_deref(), Some("t1"));
    assert_eq!(file.active_project_id.as_deref(), Some(DEFAULT_PROJECT_ID));
    test_util::cleanup(&root);
}

#[test]
fn migration_is_idempotent_without_saving() {
    let root = test_util::test_root("projects-migrate-repeat");
    std::fs::create_dir_all(&root).expect("каталог");
    std::fs::write(
        root.join("workspace.json"),
        r#"{"tabs":[{"id":"t1","book_id":"book-1","title":"Книга"}],"active_tab_id":"t1"}"#,
    )
    .expect("файл");

    let first = load(&root).expect("первое чтение");
    let second = load(&root).expect("второе чтение");

    assert_eq!(first.projects.len(), 1);
    assert_eq!(first.projects[0].tabs.len(), 1);
    assert_eq!(second, first);
    assert!(root.join("workspace.json").exists());
    test_util::cleanup(&root);
}

#[test]
fn saved_registry_wins_over_legacy() {
    let root = test_util::test_root("projects-legacy-ignored");
    std::fs::create_dir_all(&root).expect("каталог");
    std::fs::write(
        root.join("workspace.json"),
        r#"{"tabs":[{"id":"t1","book_id":"book-1","title":"Старая"}],"active_tab_id":"t1"}"#,
    )
    .expect("файл");
    let file = ProjectsFile {
        projects: vec![project("ws-2", "Новое")],
        active_project_id: Some("ws-2".to_string()),
        ..Default::default()
    };
    save(&root, &file).expect("сохранение");

    let loaded = load(&root).expect("загрузка");

    assert_eq!(loaded.projects.len(), 1);
    assert_eq!(loaded.projects[0].id, "ws-2");
    test_util::cleanup(&root);
}

#[test]
fn reads_registry_saved_under_previous_name() {
    let root = test_util::test_root("projects-previous-name");
    std::fs::create_dir_all(&root).expect("каталог");
    // Реестр под прежним именем файла и меткой: переименование не теряет данные.
    std::fs::write(
        root.join("workspaces.json"),
        r#"{"format":"context.workspaces","version":1,"workspaces":[{"id":"ws-1","name":"Старое","tabs":[{"id":"t1","path":"/lib/Книга.epub","title":"Книга"}]}],"active_workspace_id":"ws-1","note_set_workspaces":{"ns-1":["ws-1"]}}"#,
    )
    .expect("файл");

    let file = load(&root).expect("загрузка прежнего реестра");

    assert_eq!(file.projects.len(), 1);
    assert_eq!(file.projects[0].name, "Старое");
    assert_eq!(file.active_project_id.as_deref(), Some("ws-1"));
    assert_eq!(
        file.note_set_projects.get("ns-1").map(Vec::as_slice),
        Some(["ws-1".to_string()].as_slice())
    );
    test_util::cleanup(&root);
}

#[test]
fn registry_without_marker_is_read_and_marked_on_save() {
    let root = test_util::test_root("projects-legacy-registry");
    std::fs::create_dir_all(&root).expect("каталог");
    // Реестр прежней записи: ни метки, ни версии, путь книги — старым полем.
    std::fs::write(
        root.join("projects.json"),
        r#"{"projects":[{"id":"ws-1","name":"Старое","tabs":[{"id":"t1","book_id":"/lib/Книга.epub","title":"Книга"}]}]}"#,
    )
    .expect("файл");

    let file = load(&root).expect("загрузка прежнего реестра");
    assert_eq!(file.projects[0].tabs[0].path, "/lib/Книга.epub");

    save(&root, &file).expect("сохранение");
    let stored: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(root.join("projects.json")).expect("файл"))
            .expect("JSON");
    assert_eq!(stored["format"], "context.projects");
    assert_eq!(stored["version"], 1);
    test_util::cleanup(&root);
}

#[test]
fn saves_and_loads_project_appearance() {
    let root = test_util::test_root("projects-project-appearance");
    let mut decorated = project("ws-1", "Исследование");
    decorated.description = Some("Сравнение глав".to_string());
    decorated.icon = Some("star".to_string());
    decorated.color = Some("blue".to_string());
    let file = ProjectsFile {
        projects: vec![decorated.clone()],
        ..Default::default()
    };

    save(&root, &file).expect("сохранение");
    let loaded = load(&root).expect("загрузка");

    assert_eq!(loaded.projects[0], decorated);
    test_util::cleanup(&root);
}

#[test]
fn defaults_missing_project_appearance() {
    let root = test_util::test_root("projects-project-defaults");
    std::fs::create_dir_all(&root).expect("каталог");
    std::fs::write(
        root.join("projects.json"),
        r#"{"projects":[{"id":"ws-1","name":"Первое"}]}"#,
    )
    .expect("файл");

    let file = load(&root).expect("загрузка");

    assert_eq!(file.projects[0].description, None);
    assert_eq!(file.projects[0].icon, None);
    assert_eq!(file.projects[0].color, None);
    test_util::cleanup(&root);
}

#[test]
fn unknown_layout_reads_as_single() {
    // Испорченное или прежнее значение не ломает проект: читается обычное
    // чтение одной областью.
    let file: ProjectsFile = serde_json::from_str(
        r#"{"projects":[{"id":"p1","name":"Проект","layout":"spiral","tabs":[],"active_tab_id":null}],"active_project_id":null}"#,
    )
    .expect("разбор");

    assert_eq!(file.projects[0].layout, "single");
}

#[test]
fn default_layout_is_not_written() {
    // Обычная раскладка не шумит в файле: поле появляется только при выборе
    // нескольких областей.
    let file = ProjectsFile {
        projects: vec![project("p1", "Проект")],
        active_project_id: Some("p1".to_string()),
        note_set_projects: std::collections::BTreeMap::new(),
    };

    let text = serde_json::to_string(&file).expect("сериализация");

    assert!(!text.contains("layout"));
}

#[test]
fn layout_survives_saving_and_loading() {
    let root = test_util::test_root("projects-layout");
    let mut with_layout = project("p1", "Проект");
    with_layout.layout = "columns".to_string();
    let file = ProjectsFile {
        projects: vec![with_layout],
        active_project_id: Some("p1".to_string()),
        note_set_projects: std::collections::BTreeMap::new(),
    };

    save(&root, &file).expect("сохранение");
    let loaded = load(&root).expect("загрузка");

    assert_eq!(loaded.projects[0].layout, "columns");
    test_util::cleanup(&root);
}
