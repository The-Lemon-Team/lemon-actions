use tauri::{LogicalSize, Manager, Size};

#[tauri::command]
fn set_always_on_top(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window
            .set_always_on_top(enabled)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_window_preset(app: tauri::AppHandle, preset: String) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        let size = match preset.as_str() {
            "rail" => LogicalSize::new(420.0, 860.0),
            "ribbon" => LogicalSize::new(1360.0, 560.0),
            "cockpit" | _ => LogicalSize::new(1160.0, 840.0),
        };
        window
            .set_size(Size::Logical(size))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_window_title(app: tauri::AppHandle, title: String) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.set_title(&title).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            set_always_on_top,
            set_window_preset,
            set_window_title
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lemon NATS Tube");
}
