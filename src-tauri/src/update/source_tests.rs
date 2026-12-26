use super::*;
use crate::test_util;

#[test]
fn reads_index_from_file_source() {
    let root = test_util::test_root("update-source-file");
    fs::write(
        root.join(INDEX_FILE_NAME),
        r#"{"contract_version":1,"core":{"version":"0.2.0","platforms":{}}}"#,
    )
    .expect("индекс источника");
    let source = UpdateSource {
        kind: "file".to_string(),
        location: root.to_string_lossy().to_string(),
    };

    let index = read_index(&source).expect("чтение индекса");
    assert_eq!(index.core.expect("выпуск ядра").version, "0.2.0");
    test_util::cleanup(&root);
}

#[test]
fn index_with_legacy_plugin_list_still_reads() {
    // Плагины обновляются через стор, и поля `plugins` в этом индексе больше
    // нет. Прежние индексы с ним должны по-прежнему разбираться: иначе
    // обновление ядра перестало бы работать у тех, кто не перевыпустил индекс.
    let root = test_util::test_root("update-source-legacy-plugins");
    fs::write(
        root.join(INDEX_FILE_NAME),
        r#"{"contract_version":1,"core":{"version":"0.3.0","platforms":{}},"plugins":[{"name":"format-pdf","version":"0.2.0","location":"p.zip"}]}"#,
    )
    .expect("индекс источника");
    let source = UpdateSource {
        kind: "file".to_string(),
        location: root.to_string_lossy().to_string(),
    };

    let index = read_index(&source).expect("старый индекс читается");
    assert_eq!(index.core.expect("выпуск ядра").version, "0.3.0");
    test_util::cleanup(&root);
}

#[test]
fn rejects_index_over_limit() {
    let root = test_util::test_root("update-source-limit");
    fs::write(root.join(INDEX_FILE_NAME), "x".repeat(MAX_INDEX_BYTES + 1)).expect("индекс");
    let source = UpdateSource {
        kind: "file".to_string(),
        location: root.to_string_lossy().to_string(),
    };

    assert!(
        read_index(&source).is_err(),
        "слишком большой индекс отклоняется"
    );
    test_util::cleanup(&root);
}

#[test]
fn rejects_insecure_network_source() {
    let source = UpdateSource {
        kind: "network".to_string(),
        location: "http://example.com/updates".to_string(),
    };
    assert!(read_index(&source).is_err(), "HTTP-источник отклоняется");

    let lookalike = UpdateSource {
        kind: "network".to_string(),
        location: "http://localhost.evil/updates".to_string(),
    };
    assert!(
        read_index(&lookalike).is_err(),
        "похожий на localhost хост отклоняется"
    );
}

#[test]
fn resolves_artifact_relative_to_source() {
    let path = resolve_file("/tmp/updates", "context.zip").expect("путь артефакта");
    assert_eq!(path, PathBuf::from("/tmp/updates/context.zip"));
}

#[test]
fn rejects_escaping_artifact_path() {
    assert!(resolve_file("/tmp/updates", "../context.zip").is_err());
}

/// Чтение сетевого индекса через редирект, как у GitHub Releases.
///
/// `/releases/latest/download/<файл>` отвечает 302 на адрес объекта, поэтому
/// без перехода по редиректу индекс ядра с GitHub не читался бы.
#[test]
fn reads_network_index_through_redirect() {
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::time::{Duration, Instant};

    let listener = TcpListener::bind("127.0.0.1:0").expect("локальный сервер");
    let address = listener.local_addr().expect("адрес сервера");
    listener.set_nonblocking(true).expect("неблокирующий режим");
    let server = std::thread::spawn(move || {
        let mut served = 0;
        let deadline = Instant::now() + Duration::from_secs(3);
        while served < 2 && Instant::now() < deadline {
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let mut buffer = [0u8; 4096];
                    let read = stream.read(&mut buffer).unwrap_or_default();
                    let request = String::from_utf8_lossy(&buffer[..read]);
                    let path = request
                        .lines()
                        .next()
                        .and_then(|line| line.split_whitespace().nth(1))
                        .unwrap_or("/");
                    let response = if path == "/latest/update-index.json" {
                        format!(
                            "HTTP/1.1 302 Found\r\nLocation: http://{address}/assets/update-index.json\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                        )
                    } else {
                        let body =
                            r#"{"contract_version":1,"core":{"version":"0.2.0","platforms":{}}}"#;
                        format!(
                            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                            body.len(),
                            body
                        )
                    };
                    let _ = stream.write_all(response.as_bytes());
                    served += 1;
                }
                Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(10));
                }
                Err(_) => break,
            }
        }
    });

    let source = UpdateSource {
        kind: "network".to_string(),
        location: format!("http://{address}/latest"),
    };
    let index = read_index(&source).expect("индекс читается после редиректа");
    assert_eq!(index.core.expect("выпуск ядра").version, "0.2.0");
    server.join().expect("поток сервера");
}
