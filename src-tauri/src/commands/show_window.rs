use tauri::window::Color;
use tauri::{Theme, WebviewWindow};

fn background_for(theme: Theme) -> Color {
    match theme {
        Theme::Dark => Color(0x09, 0x12, 0x24, 0xff),
        _ => Color(0xff, 0xff, 0xff, 0xff),
    }
}

fn background_for_preference(preference: Option<&str>) -> Option<Color> {
    match preference {
        Some("dark") => Some(Color(0x09, 0x12, 0x24, 0xff)),
        Some("light") => Some(Color(0xff, 0xff, 0xff, 0xff)),
        _ => None,
    }
}

#[tauri::command]
pub async fn show_window(window: WebviewWindow, theme: Option<String>) -> Result<(), String> {
    crate::startup::mark("показано окно (первый кадр)");
    let color = background_for_preference(theme.as_deref())
        .unwrap_or_else(|| background_for(window.theme().unwrap_or(Theme::Light)));
    let _ = window.set_background_color(Some(color));
    window.show().map_err(|error| error.to_string())
}

pub fn schedule_fallback_show(window: WebviewWindow) {
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(5));
        if matches!(window.is_visible(), Ok(false)) {
            let theme = window.theme().unwrap_or(Theme::Light);
            let _ = window.set_background_color(Some(background_for(theme)));
            let _ = window.show();
        }
    });
}
