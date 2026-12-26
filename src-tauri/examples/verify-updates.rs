//! Сквозная проверка обновлений через локальный HTTP-сервер.
//!
//! Проверяет сценарий GitHub Releases для ядра (редирект, `update-index.json`,
//! SHA-256, распаковка) и сценарий стора для демо-плагинов (установка 0.1.0,
//! поиск обновлений 0.2.0, установка обновления и загрузка нового модуля).
//!
//! Запускается через `make verify-updates`; все временные файлы живут в
//! `_tmp/verify-updates` и удаляются после проверки.

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{SocketAddr, TcpListener};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use context_app_lib::plugin::{AppPluginHost, PluginRuntime};
use context_app_lib::update::{self, package, source, UpdateSource};
use serde::Deserialize;
use serde_json::json;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

/// Пакет в индексе тестового стора.
#[derive(Debug, Clone, Deserialize)]
struct Package {
    /// Идентификатор плагина.
    id: String,
    /// Имя пакета.
    name: String,
    /// Версия пакета.
    version: String,
}

/// Индекс тестового стора.
#[derive(Debug, Deserialize)]
struct StoreIndex {
    /// Пакеты стора.
    packages: Vec<Package>,
}

/// Локальный HTTP-сервер с каталогом файлов и редиректом как у GitHub Releases.
struct HttpServer {
    /// Адрес, на котором слушает сервер.
    address: SocketAddr,
}

/// Запуск локального HTTP-сервера над каталогом.
fn start_server(root: PathBuf) -> Result<HttpServer, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|error| error.to_string())?;
    let address = listener.local_addr().map_err(|error| error.to_string())?;
    std::thread::spawn(move || {
        for incoming in listener.incoming() {
            let Ok(mut stream) = incoming else {
                continue;
            };
            let request = read_request(&stream);
            let Some(path) = request else {
                continue;
            };
            if let Some(rest) = path.strip_prefix("/latest/download/") {
                let location = format!("http://{address}/assets/{rest}");
                let response = format!(
                    "HTTP/1.1 302 Found\r\nLocation: {location}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                );
                let _ = stream.write_all(response.as_bytes());
                continue;
            }
            let relative = path.trim_start_matches('/');
            match fs::read(root.join(relative)) {
                Ok(bytes) => {
                    let header = format!(
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        bytes.len()
                    );
                    let _ = stream.write_all(header.as_bytes());
                    let _ = stream.write_all(&bytes);
                }
                Err(_) => {
                    let response =
                        "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                    let _ = stream.write_all(response.as_bytes());
                }
            }
        }
    });
    Ok(HttpServer { address })
}

/// Чтение пути запроса из первой строки HTTP-запроса.
fn read_request(stream: &std::net::TcpStream) -> Option<String> {
    let mut reader = BufReader::new(stream.try_clone().ok()?);
    let mut request_line = String::new();
    reader.read_line(&mut request_line).ok()?;
    loop {
        let mut line = String::new();
        let read = reader.read_line(&mut line).ok()?;
        if read == 0 || line == "\r\n" || line == "\n" {
            break;
        }
    }
    request_line
        .split_whitespace()
        .nth(1)
        .map(|value| value.split('?').next().unwrap_or(value).to_string())
}

/// Рекурсивное копирование каталога.
fn copy_dir(from: &Path, to: &Path) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|error| error.to_string())?;
    for entry in fs::read_dir(from).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let target = to.join(entry.file_name());
        if entry
            .file_type()
            .map_err(|error| error.to_string())?
            .is_dir()
        {
            copy_dir(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), target).map_err(|error| error.to_string())?;
        }
    }
    Ok(())
}

/// Чтение индекса тестового стора.
fn read_store(directory: &Path) -> Result<StoreIndex, String> {
    let text = fs::read_to_string(directory.join("store-index.json"))
        .map_err(|error| format!("индекс стора {}: {error}", directory.display()))?;
    serde_json::from_str(&text).map_err(|error| format!("индекс стора: {error}"))
}

/// Запись тестового portable-пакета ядра.
fn write_core_package(path: &Path) -> Result<(), String> {
    let file = fs::File::create(path).map_err(|error| error.to_string())?;
    let mut zip = ZipWriter::new(file);
    for (name, bytes) in [
        ("context", &b"updated-context"[..]),
        ("base-plugins/check.txt", &b"ok"[..]),
    ] {
        zip.start_file(name, SimpleFileOptions::default())
            .map_err(|error| error.to_string())?;
        zip.write_all(bytes).map_err(|error| error.to_string())?;
    }
    zip.finish().map_err(|error| error.to_string())?;
    Ok(())
}

/// Вызов операции базового плагина стора.
fn store_operation(
    host: &mut AppPluginHost,
    operation: &str,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let text = host
        .invoke_capability("plugin-store@1", operation, payload)
        .map_err(|error| error.to_string())?;
    serde_json::from_str(&text).map_err(|error| format!("ответ стора: {error}"))
}

/// Проверка обновления ядра через редирект GitHub Releases.
fn verify_core(root: &Path, server: &HttpServer) -> Result<(), String> {
    let assets = root.join("http").join("assets");
    fs::create_dir_all(&assets).map_err(|error| error.to_string())?;
    let archive = assets.join("context.zip");
    write_core_package(&archive)?;
    let sha256 = package::sha256_of(&archive)?;
    let platform = update::version::platform_key();
    let mut platforms = serde_json::Map::new();
    platforms.insert(
        platform,
        json!({
            "mode": "portable",
            "location": "context.zip",
            "sha256": sha256,
        }),
    );
    let index = json!({
        "contract_version": 1,
        "core": {
            "version": "0.2.0",
            "notes": "локальная проверка",
            "platforms": platforms,
        },
    });
    fs::write(assets.join("update-index.json"), format!("{index}\n"))
        .map_err(|error| error.to_string())?;

    let source = UpdateSource {
        kind: "network".to_string(),
        location: format!("http://{}/latest/download", server.address),
    };
    let state_root = root.join("core-state");
    update::set_source(&state_root, source.clone())?;
    let check = update::check(&state_root, "0.1.0")?;
    let core = check
        .core
        .ok_or_else(|| format!("обновление ядра не найдено: {:?}", check.errors))?;
    if core.version != "0.2.0" {
        return Err(format!("ожидалась версия 0.2.0, получена {}", core.version));
    }
    if !check.errors.is_empty() {
        return Err(format!("ошибки проверки ядра: {:?}", check.errors));
    }

    let download = root.join("context.zip");
    source::download(&source, "context.zip", &download, 1024 * 1024)?;
    package::verify_sha256(&download, Some(&sha256), true)?;
    if package::verify_sha256(&download, Some("00"), true).is_ok() {
        return Err("неверная SHA-256 не должна приниматься".to_string());
    }
    let payload = root.join("payload");
    package::extract_package(&download, &payload)?;
    let binary = fs::read(payload.join("context")).map_err(|error| error.to_string())?;
    if binary != b"updated-context" {
        return Err("распакован не тот пакет ядра".to_string());
    }
    println!("OK ядро: 0.1.0 → 0.2.0 через редирект, SHA-256 и распаковку");
    Ok(())
}

/// Проверка установки и обновления демо-плагинов через стор.
fn verify_plugins(
    root: &Path,
    server: &HttpServer,
    store_old: &Path,
    store_new: &Path,
    base_plugins: &Path,
) -> Result<(), String> {
    if !base_plugins.is_dir() {
        return Err(format!(
            "базовые плагины не собраны: {} (выполните make plugins)",
            base_plugins.display()
        ));
    }
    let old_index = read_store(store_old)?;
    let new_index = read_store(store_new)?;
    if old_index.packages.is_empty() || new_index.packages.is_empty() {
        return Err("тестовые сторы пусты".to_string());
    }
    if new_index.packages.iter().all(|package| {
        old_index
            .packages
            .iter()
            .any(|old| old.name == package.name && old.version == package.version)
    }) {
        return Err("версия обновления демо-плагинов совпадает со старой".to_string());
    }

    let http = root.join("http");
    let served_store = http.join("plugins");
    copy_dir(store_old, &served_store)?;

    let user_root = root.join("app-plugins");
    let state_root = root.join("plugin-state");
    let mut host = AppPluginHost::load_with_cache(
        &[base_plugins.to_path_buf()],
        state_root.join("base-plugins"),
        None,
    )
    .map_err(|error| error.to_string())?;
    host.set_plugin_store_root(user_root.clone());
    host.set_activation_root(state_root.clone());
    host.set_catalog_dirs(vec![user_root.clone()]);
    host.ensure_plugin_source(UpdateSource {
        kind: "network".to_string(),
        location: format!("http://{}/plugins", server.address),
    })
    .map_err(|error| error.to_string())?;

    let available = store_operation(&mut host, "available", json!({ "id": "plugin-updates" }))?;
    let available_count = available["packages"]
        .as_array()
        .map(Vec::len)
        .unwrap_or_default();
    if available_count != old_index.packages.len() {
        return Err(format!(
            "стор должен предлагать {} пакетов, получено {available_count}",
            old_index.packages.len()
        ));
    }

    for package in &old_index.packages {
        let installed = store_operation(
            &mut host,
            "install_from_store",
            json!({ "id": "plugin-updates", "name": package.name }),
        )?;
        if installed["plugin"]["version"] != package.version {
            return Err(format!(
                "установлена другая версия {}: {}",
                package.name, installed["plugin"]["version"]
            ));
        }
    }

    fs::remove_dir_all(&served_store).map_err(|error| error.to_string())?;
    copy_dir(store_new, &served_store)?;

    let updates = store_operation(&mut host, "updates", json!({}))?;
    if updates["errors"]
        .as_array()
        .map(|errors| !errors.is_empty())
        .unwrap_or(false)
    {
        return Err(format!("ошибки проверки обновлений: {}", updates["errors"]));
    }
    let list = updates["updates"]
        .as_array()
        .ok_or_else(|| "в ответе стора нет списка обновлений".to_string())?;
    if list.len() != old_index.packages.len() {
        return Err(format!(
            "ожидалось {} обновлений, получено {}: {updates}",
            old_index.packages.len(),
            list.len()
        ));
    }

    for package in &new_index.packages {
        let old = old_index
            .packages
            .iter()
            .find(|item| item.id == package.id)
            .ok_or_else(|| format!("нет старого пакета {}", package.name))?;
        let item = list
            .iter()
            .find(|item| item["package"]["name"] == package.name)
            .ok_or_else(|| format!("нет обновления для {}", package.name))?;
        if item["current_version"] != old.version || item["package"]["version"] != package.version {
            return Err(format!("неверное обновление {}: {}", package.name, item));
        }
        let installed = store_operation(
            &mut host,
            "install_from_store",
            json!({ "id": "plugin-updates", "name": package.name }),
        )?;
        if installed["plugin"]["version"] != package.version {
            return Err(format!(
                "после обновления не та версия {}: {}",
                package.name, installed["plugin"]["version"]
            ));
        }
        let manifest_path = user_root.join(&package.id).join("plugin-manifest.json");
        let manifest: serde_json::Value = serde_json::from_str(
            &fs::read_to_string(&manifest_path).map_err(|error| error.to_string())?,
        )
        .map_err(|error| error.to_string())?;
        if manifest["version"] != package.version {
            return Err(format!("манифест {} на диске не обновлён", package.name));
        }
    }

    let mut runtime =
        PluginRuntime::load_scopes(std::slice::from_ref(&user_root), &user_root, None, None)
            .map_err(|error| error.to_string())?;
    let names = runtime.plugin_names();
    for package in &new_index.packages {
        if !names.contains(&package.name) {
            return Err(format!(
                "обновлённый плагин {} не загружается: {names:?}",
                package.name
            ));
        }
    }
    let extension = new_index
        .packages
        .iter()
        .find(|package| package.name == "demo-extension")
        .ok_or_else(|| "в тестовом сторе нет demo-extension".to_string())?;
    let output = runtime
        .invoke(
            &extension.id,
            &json!({ "action": "ping", "payload": {} }).to_string(),
        )
        .map_err(|error| error.to_string())?;
    if !output.contains("demo-extension") {
        return Err(format!("demo-extension ответил неожиданно: {output}"));
    }
    let format_demo = new_index
        .packages
        .iter()
        .find(|package| package.name == "format-demo")
        .ok_or_else(|| "в тестовом сторе нет format-demo".to_string())?;
    let viewer = runtime
        .viewer_path(&format_demo.id)
        .ok_or_else(|| "у format-demo нет модуля рисования".to_string())?;
    if !viewer.is_file() {
        return Err(format!("модуль рисования не найден: {}", viewer.display()));
    }
    println!(
        "OK плагины: {} → {} через сетевой стор, установка и загрузка модулей",
        old_index.packages[0].version, new_index.packages[0].version
    );
    Ok(())
}

/// Проверка по аргументам командной строки.
fn run(root: &Path) -> Result<(), String> {
    let args: Vec<String> = std::env::args().collect();
    let value_of = |name: &str, fallback: &str| -> String {
        args.iter()
            .position(|arg| arg == name)
            .and_then(|index| args.get(index + 1))
            .cloned()
            .unwrap_or_else(|| fallback.to_string())
    };
    let store_old = PathBuf::from(value_of("--store-old", "_tmp/demo-plugins/store-old"));
    let store_new = PathBuf::from(value_of("--store-new", "_tmp/demo-plugins/store-new"));
    let base_plugins = PathBuf::from(value_of(
        "--base-plugins",
        "src-tauri/resources/base-plugins",
    ));

    let http_root = root.join("http");
    fs::create_dir_all(&http_root).map_err(|error| error.to_string())?;
    let server = start_server(http_root)?;
    verify_core(root, &server)?;
    verify_plugins(root, &server, &store_old, &store_new, &base_plugins)?;
    Ok(())
}

/// Точка входа примера.
fn main() -> ExitCode {
    let root = PathBuf::from("_tmp").join("verify-updates");
    let _ = fs::remove_dir_all(&root);
    let result = fs::create_dir_all(&root)
        .map_err(|error| error.to_string())
        .and_then(|()| run(&root));
    let _ = fs::remove_dir_all(&root);
    match result {
        Ok(()) => {
            println!("Проверка обновлений пройдена.");
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("Ошибка проверки обновлений: {error}");
            ExitCode::FAILURE
        }
    }
}
