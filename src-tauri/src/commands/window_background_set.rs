use tauri::window::Color;
use tauri::WebviewWindow;

#[tauri::command]
pub async fn window_background_set(window: WebviewWindow, color: String) -> Result<(), String> {
    let rgb = parse_hex_color(&color).ok_or_else(|| format!("неверный цвет: {color}"))?;
    window
        .set_background_color(Some(rgb))
        .map_err(|error| error.to_string())
}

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
