use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // On small or high-DPI screens (e.g. 1080p at 150%) the default window can be
            // bigger than the screen, which cuts off the right side of the layout.
            // In that case open maximized instead.
            #[cfg(desktop)]
            if let Some(win) = app.get_webview_window("main") {
                if let (Ok(Some(monitor)), Ok(size)) = (win.current_monitor(), win.outer_size()) {
                    let screen = monitor.size();
                    if size.width + 40 > screen.width || size.height + 80 > screen.height {
                        let _ = win.maximize();
                    }
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
