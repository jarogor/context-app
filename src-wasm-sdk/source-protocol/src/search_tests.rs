use super::*;
use crate::models::ExternalBook;

/// Книга с заданными полями поиска.
fn book(title: &str, authors: &[&str], identifier: Option<&str>) -> ExternalBook {
    ExternalBook {
        id: title.to_string(),
        title: title.to_string(),
        authors: authors.iter().map(|value| value.to_string()).collect(),
        identifier: identifier.map(str::to_string),
        ..ExternalBook::default()
    }
}

#[test]
fn finds_by_title_and_author() {
    let catalog = vec![
        book("Наука логики", &["Гегель"], None),
        book("Критика чистого разума", &["Кант"], None),
    ];
    assert_eq!(filter_books(&catalog, "логик").len(), 1);
    assert_eq!(
        filter_books(&catalog, "кант")[0].title,
        "Критика чистого разума"
    );
}

#[test]
fn finds_by_isbn() {
    let catalog = vec![book("Наука логики", &["Гегель"], Some("978-5-244-00001-2"))];
    // Поле поиска обещает ISBN: часть номера тоже должна находить.
    assert_eq!(filter_books(&catalog, "978-5-244").len(), 1);
}

#[test]
fn finds_by_publisher_and_tag() {
    let mut other = book("Собрание сочинений", &["Гегель"], None);
    other.publisher = Some("Мысль".to_string());
    other.tags = vec!["немецкий идеализм".to_string()];
    let catalog = vec![other];
    assert_eq!(filter_books(&catalog, "мысль").len(), 1);
    assert_eq!(filter_books(&catalog, "идеализм").len(), 1);
}

#[test]
fn empty_query_returns_everything() {
    let catalog = vec![book("Книга", &["Автор"], None)];
    assert_eq!(filter_books(&catalog, "").len(), 1);
    assert_eq!(filter_books(&catalog, "   ").len(), 1);
}

#[test]
fn misses_unknown_query() {
    let catalog = vec![book("Книга", &["Автор"], None)];
    assert!(filter_books(&catalog, "нет такой").is_empty());
}
