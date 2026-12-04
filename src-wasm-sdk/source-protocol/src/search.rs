//! Поиск книг по запросу.
//!
//! Одно правило для всех source-плагинов: запрос ищется по названию, авторам,
//! ISBN, издателю и тегам. Поле поиска в интерфейсе обещает поиск по этим
//! полям, поэтому реализация не должна расходиться между источниками — иначе
//! одна и та же книга находится в одном хранилище и теряется в другом.

use crate::models::ExternalBook;

/// Подходит ли книга под запрос.
///
/// Сравнение — по вхождению без учёта регистра: поиск находят и по началу
/// фамилии автора, и по части ISBN.
pub fn book_matches(book: &ExternalBook, query: &str) -> bool {
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return true;
    }
    if book.title.to_lowercase().contains(&needle) {
        return true;
    }
    if book
        .authors
        .iter()
        .any(|author| author.to_lowercase().contains(&needle))
    {
        return true;
    }
    if book
        .identifier
        .as_deref()
        .is_some_and(|value| value.to_lowercase().contains(&needle))
    {
        return true;
    }
    if book
        .publisher
        .as_deref()
        .is_some_and(|value| value.to_lowercase().contains(&needle))
    {
        return true;
    }
    book.tags
        .iter()
        .any(|tag| tag.to_lowercase().contains(&needle))
}

/// Книги каталога, подходящие под запрос, в прежнем порядке.
pub fn filter_books(books: &[ExternalBook], query: &str) -> Vec<ExternalBook> {
    books
        .iter()
        .filter(|book| book_matches(book, query))
        .cloned()
        .collect()
}

#[cfg(test)]
#[path = "search_tests.rs"]
mod tests;
