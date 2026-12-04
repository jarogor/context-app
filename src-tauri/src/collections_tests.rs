use super::*;
use crate::test_util;

/// Подборка с одной книгой.
fn sample(id: &str, name: &str, book: &str) -> Collection {
    Collection {
        id: id.to_string(),
        name: name.to_string(),
        created_at_millis: 1,
        books: vec![book.to_string()],
    }
}

#[test]
fn missing_file_is_empty() {
    let root = test_util::test_root("collections-empty");
    std::fs::create_dir_all(&root).expect("корень");
    assert!(Collections::load(&root).collections.is_empty());
    test_util::cleanup(&root);
}

#[test]
fn saves_and_reads_collections() {
    let root = test_util::test_root("collections-save");
    std::fs::create_dir_all(&root).expect("корень");
    let store = Collections {
        collections: vec![sample("c1", "Наука логики", "/lib/a.pdf")],
    };
    store.save(&root).expect("запись");

    let loaded = Collections::load(&root);
    assert_eq!(loaded.collections.len(), 1);
    assert_eq!(loaded.collections[0].name, "Наука логики");
    assert_eq!(loaded.collections[0].books, vec!["/lib/a.pdf".to_string()]);
    test_util::cleanup(&root);
}

#[test]
fn preserves_book_order() {
    let root = test_util::test_root("collections-order");
    std::fs::create_dir_all(&root).expect("корень");
    let mut collection = sample("c1", "Тома", "/lib/t1.pdf");
    collection.books.push("/lib/t2.pdf".to_string());
    collection.books.push("/lib/t3.pdf".to_string());
    let store = Collections {
        collections: vec![collection],
    };
    store.save(&root).expect("запись");

    let loaded = Collections::load(&root);
    assert_eq!(
        loaded.collections[0].books,
        vec!["/lib/t1.pdf", "/lib/t2.pdf", "/lib/t3.pdf"]
    );
    test_util::cleanup(&root);
}

#[test]
fn broken_file_reads_as_empty() {
    let root = test_util::test_root("collections-broken");
    std::fs::create_dir_all(&root).expect("корень");
    std::fs::write(path(&root), "{ это не json").expect("файл");
    // Битый файл не должен валить страницу: подборки просто пусты.
    assert!(Collections::load(&root).collections.is_empty());
    test_util::cleanup(&root);
}

#[test]
fn ids_are_unique_enough_for_a_session() {
    let first = new_collection_id();
    let second = new_collection_id();
    assert_ne!(first, second, "идентификаторы не повторяются подряд");
}
