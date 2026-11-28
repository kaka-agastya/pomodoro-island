#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, PhysicalPosition};
use tauri_plugin_notification::NotificationExt;

/// Area kerja monitor tempat jendela berada (tanpa taskbar), dalam piksel fisik.
#[tauri::command]
fn work_area(win: tauri::Window) -> Option<(i32, i32, u32, u32)> {
    // Jendela yang terlanjur jauh di luar layar bisa tidak punya monitor;
    // jatuh ke monitor utama supaya pill masih bisa ditarik pulang.
    let m = win
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| win.primary_monitor().ok().flatten())?;
    let a = m.work_area();
    Some((a.position.x, a.position.y, a.size.width, a.size.height))
}

#[tauri::command]
fn notify(app: tauri::AppHandle, title: String, body: String) {
    let _ = app.notification().builder().title(title).body(body).show();
}

fn main() {
    tauri::Builder::default()
        // Cegah dua pill bertumpuk bila .exe dibuka dua kali
        .plugin(tauri_plugin_single_instance::init(|_app, _args, _cwd| {}))
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![notify, work_area])
        .setup(|app| {
            let win = app.get_webview_window("main").unwrap();
            // Tengah-atas area kerja monitor utama (tanpa taskbar)
            if let Some(m) = win.primary_monitor()? {
                let area = m.work_area();
                let size = win.outer_size()?;
                win.set_position(PhysicalPosition::new(
                    area.position.x + (area.size.width as i32 - size.width as i32) / 2,
                    area.position.y,
                ))?;
            }
            win.show()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("gagal menjalankan Pomodoro Island");
}
