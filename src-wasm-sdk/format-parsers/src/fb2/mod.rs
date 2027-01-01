mod decode;
mod html;
mod metadata;

pub use metadata::{extract, Fb2Metadata};

use roxmltree::{Document, Node};
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Fb2Chapter {
    pub title: Option<String>,
    pub html: String,
}

pub fn read_fb2_chapters(bytes: &[u8]) -> Result<Vec<Fb2Chapter>, String> {
    let source = decode::decode(bytes);
    let document = Document::parse(&source).map_err(|_| "не удалось разобрать FB2".to_string())?;
    let root = document.root_element();
    if root.tag_name().name() != "FictionBook" {
        return Err("файл не является FB2".to_string());
    }
    let binaries = html::binaries(root);
    let mut chapters = Vec::new();
    let mut main_body = None;
    let mut notes_body = None;
    for body in root.children().filter(|node| node.is_element()) {
        if body.tag_name().name() != "body" {
            continue;
        }
        if attribute(body, "name") == Some("notes") {
            notes_body = Some(body);
        } else if main_body.is_none() {
            main_body = Some(body);
        }
    }
    let Some(main_body) = main_body else {
        return Err("в FB2 нет тела книги".to_string());
    };
    chapters.extend(body_chapters(main_body, &binaries));
    if let Some(notes_body) = notes_body {
        let html = html::render_children(notes_body, &binaries);
        if !html.trim().is_empty() {
            chapters.push(Fb2Chapter {
                title: Some("Сноски".to_string()),
                html: format!(r#"<div class="fb2-notes">{html}</div>"#),
            });
        }
    }
    chapters.retain(|chapter| !chapter.html.trim().is_empty());
    if chapters.is_empty() {
        return Err("в FB2 нет читаемых глав".to_string());
    }
    Ok(chapters)
}

fn body_chapters(body: Node<'_, '_>, binaries: &html::Binaries) -> Vec<Fb2Chapter> {
    let sections = body
        .children()
        .filter(|node| node.is_element() && node.tag_name().name() == "section")
        .collect::<Vec<_>>();
    if sections.is_empty() {
        let html = html::render_children(body, binaries);
        if html.trim().is_empty() {
            return Vec::new();
        }
        return vec![Fb2Chapter {
            title: html::title_of(body),
            html,
        }];
    }
    sections
        .into_iter()
        .map(|section| Fb2Chapter {
            title: html::title_of(section),
            html: html::render_section(section, binaries),
        })
        .collect()
}

pub(crate) fn attribute<'a>(node: Node<'a, 'a>, name: &str) -> Option<&'a str> {
    node.attributes()
        .find(|attribute| attribute.name() == name)
        .map(|attribute| attribute.value())
}

#[cfg(test)]
#[path = "fb2_tests.rs"]
mod tests;
