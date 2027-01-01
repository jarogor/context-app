use std::sync::{Arc, Condvar, Mutex};

enum Slot<T> {
    Pending,
    Ready(T),
    Failed(String),
}

pub struct SharedRuntime<T> {
    slot: Mutex<Slot<T>>,
    ready: Condvar,
}

impl<T: Send + 'static> SharedRuntime<T> {
    pub fn pending() -> Arc<Self> {
        Arc::new(Self {
            slot: Mutex::new(Slot::Pending),
            ready: Condvar::new(),
        })
    }

    pub fn spawn<F>(build: F) -> Arc<Self>
    where
        F: FnOnce() -> Result<T, String> + Send + 'static,
    {
        let shared = Self::pending();
        let handle = Arc::clone(&shared);
        std::thread::spawn(move || {
            let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(build))
                .unwrap_or_else(|_| Err("сборка runtime завершилась паникой".to_string()));
            handle.fulfill(result);
        });
        shared
    }

    pub fn fulfill(&self, result: Result<T, String>) {
        if let Ok(mut slot) = self.slot.lock() {
            *slot = match result {
                Ok(value) => Slot::Ready(value),
                Err(error) => Slot::Failed(error),
            };
            self.ready.notify_all();
        }
    }

    #[cfg(test)]
    pub fn is_ready(&self) -> bool {
        self.slot
            .lock()
            .map(|slot| matches!(&*slot, Slot::Ready(_)))
            .unwrap_or(false)
    }
    pub fn with_ready<R>(&self, action: impl FnOnce(&mut T) -> R) -> Result<R, String> {
        let mut guard = self.slot.lock().map_err(|error| error.to_string())?;
        loop {
            match &mut *guard {
                Slot::Ready(value) => {
                    return Ok(action(value));
                }
                Slot::Failed(error) => {
                    return Err(error.clone());
                }
                Slot::Pending => {
                    guard = self.ready.wait(guard).map_err(|error| error.to_string())?;
                }
            }
        }
    }
}

#[cfg(test)]
#[path = "shared_runtime_tests.rs"]
mod tests;
