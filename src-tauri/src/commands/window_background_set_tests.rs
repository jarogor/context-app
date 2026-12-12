//! Проверки разбора цвета фона окна.

use super::parse_hex_color;
use tauri::window::Color;

#[test]
fn разбирает_цвет_с_решёткой() {
    assert_eq!(
        parse_hex_color("#eae5de"),
        Some(Color(0xea, 0xe5, 0xde, 0xff))
    );
}

#[test]
fn разбирает_цвет_без_решётки() {
    assert_eq!(
        parse_hex_color("1b1815"),
        Some(Color(0x1b, 0x18, 0x15, 0xff))
    );
}

#[test]
fn отвергает_не_цвет() {
    assert_eq!(parse_hex_color("red"), None);
    assert_eq!(parse_hex_color("#fff"), None);
    assert_eq!(parse_hex_color("#gggggg"), None);
    assert_eq!(parse_hex_color(""), None);
}
