use std::cell::RefCell;
use std::rc::Rc;

use super::fs::Fs;
use super::index;
use super::models::SourceCatalog;

thread_local! {
    static CATALOG: RefCell<Option<Rc<SourceCatalog>>> = const { RefCell::new(None) };
}

pub(crate) fn open(fs: &impl Fs) -> Result<Rc<SourceCatalog>, String> {
    publish(index::sync(fs)?)
}

pub(crate) fn sync(fs: &impl Fs) -> Result<Rc<SourceCatalog>, String> {
    publish(index::sync(fs)?)
}

pub(crate) fn catalog() -> Option<Rc<SourceCatalog>> {
    CATALOG.with(|state| state.borrow().clone())
}

fn publish(catalog: SourceCatalog) -> Result<Rc<SourceCatalog>, String> {
    let shared = Rc::new(catalog);
    CATALOG.with(|stored| {
        *stored.borrow_mut() = Some(Rc::clone(&shared));
    });
    Ok(shared)
}
