use crate::models::ExternalBook;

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
