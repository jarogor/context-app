//! Фон окна приложения под оформление интерфейса.

use tauri::window::Color;
use tauri::WebviewWindow;

/// Установка фона окна цветом интерфейса.
///
/// Фон окна виден там, где webview ещё не перерисовал содержимое, — например, в
/// полосе, которая появляется при уменьшении высоты окна. Ядро не знает цветов
/// палитры: готовое значение приходит от оболочки как `#rrggbb` и ставится как
/// есть, поэтому полоса совпадает с фоном интерфейса, а не с цветом по умолчанию.
#[tauri::command]
pub async fn window_background_set(window: WebviewWindow, color: String) -> Result<(), String> {
    let rgb = parse_hex_color(&color).ok_or_else(|| format!("неверный цвет: {color}"))?;
    window
        .set_background_color(Some(rgb))
        .map_err(|error| error.to_string())
}

/// Разбор цвета `#rrggbb` в цвет окна; `None` — строка не является цветом.
pub(crate) fn parse_hex_color(value: &str) -> Option<Color> {
    let hex = value.strip_prefix('#').unwrap_or(value);
    if hex.len() != 6 || !hex.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let red = u8::from_str_radix(&hex[0..2], 16).ok()?;
    let green = u8::from_str_radix(&hex[2..4], 16).ok()?;
    let blue = u8::from_str_radix(&hex[4..6], 16).ok()?;
    Some(Color(red, green, blue, 0xff))
}

#[cfg(test)]
#[path = "window_background_set_tests.rs"]
mod tests;
