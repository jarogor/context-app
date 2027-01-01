use super::extract;

#[test]
fn extracts_info_metadata() {
    let pdf =
        b"%PDF-1.4\n1 0 obj\n<< /Title (My Book) /Author (Ivan Petrov; Anna Sidorova) >>\nendobj\n";

    let metadata = extract(pdf);

    assert_eq!(metadata.title.as_deref(), Some("My Book"));
    assert_eq!(
        metadata.authors,
        vec!["Ivan Petrov".to_string(), "Anna Sidorova".to_string()]
    );
    assert!(metadata.cover.is_none());
}

#[test]
fn extracts_utf16_hex_title() {
    let pdf = b"<< /Title <FEFF0422043504410442> >>";

    let metadata = extract(pdf);

    assert_eq!(metadata.title.as_deref(), Some("Тест"));
}

#[test]
fn falls_back_without_metadata() {
    let metadata = extract(b"%PDF-1.4\nno info here");

    assert!(metadata.title.is_none());
    assert!(metadata.authors.is_empty());
    assert!(metadata.cover.is_none());
}

#[test]
fn extracts_language_without_publication_date() {
    let pdf = b"<< /Lang (ru-RU) /CreationDate (D:20190101000000) /Title (T) >>";

    let metadata = extract(pdf);

    assert_eq!(metadata.language.as_deref(), Some("ru-RU"));
    assert!(
        metadata.published.is_none(),
        "CreationDate — не дата издания"
    );
}

#[test]
fn decodes_utf16be_literal_title() {
    let mut pdf = Vec::from(&b"<< /Title ("[..]);
    pdf.extend_from_slice(&[0xFE, 0xFF]);
    for unit in "Тест".encode_utf16() {
        pdf.extend_from_slice(&unit.to_be_bytes());
    }
    pdf.extend_from_slice(b") >>");

    let metadata = extract(&pdf);

    assert_eq!(metadata.title.as_deref(), Some("Тест"));
}

#[test]
fn rejects_control_characters_in_title() {
    let pdf = b"<< /Title (\x01\x02\x03) >>";

    let metadata = extract(pdf);

    assert!(metadata.title.is_none(), "мусор не становится названием");
}
