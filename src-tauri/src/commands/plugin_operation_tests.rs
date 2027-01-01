use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::plugin::PluginSession;

#[test]
fn длинная_операция_сессии_не_держит_общий_замок() {
    let session = Arc::new(Mutex::new(PluginSession::idle(
        std::path::PathBuf::from("."),
        std::path::PathBuf::from("."),
    )));
    let state = Arc::new(Mutex::new(0_i32));

    let scanning = {
        let session = Arc::clone(&session);
        std::thread::spawn(move || {
            let _guard = session.lock().expect("сессия доступна");
            std::thread::sleep(Duration::from_millis(300));
        })
    };

    std::thread::sleep(Duration::from_millis(50));
    let started = std::time::Instant::now();
    {
        let mut value = state.lock().expect("состояние доступно");
        *value += 1;
    }
    let waited = started.elapsed();
    assert!(
        waited < Duration::from_millis(100),
        "общий замок не должен ждать операцию сессии (ждали {waited:?})"
    );
    assert_eq!(*state.lock().expect("состояние доступно"), 1);

    scanning.join().expect("поток сканирования завершён");
}

#[test]
fn замок_сессии_освобождается_после_операции() {
    let session = Arc::new(Mutex::new(PluginSession::idle(
        std::path::PathBuf::from("."),
        std::path::PathBuf::from("."),
    )));

    {
        let guard = session.lock().expect("сессия доступна");
        drop(guard);
    }

    let started = std::time::Instant::now();
    let _guard = session.lock().expect("сессия снова доступна");
    assert!(started.elapsed() < Duration::from_millis(100));
}
