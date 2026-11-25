// Оболонка Windows: вікно без системної смуги (її малює сам застосунок у стилі дизайну).
// Уся логіка живе у веб-частині. У Rust лише вікно, очищення старого кешу й підключення оновлювача.

use tauri::{Emitter, Manager, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

// Скрипт виконується в кожному вікні ще до коду сторінки.
// Ранні версії застосунку реєстрували сервіс-воркер із офлайн-кешем; після оновлення він міг віддавати
// застарілу сторінку з посиланням на файл, якого вже немає, і вікно лишалося порожнім.
// Тут воркер і його кеш прибираються, після чого сторінка один раз перезавантажується.
const CLEAN_OLD_CACHE: &str = r#"
(function () {
  try {
    if (!('serviceWorker' in navigator) || !window.caches) return;
    navigator.serviceWorker.getRegistrations().then(async function (regs) {
      var keys = await caches.keys();
      if (!regs.length && !keys.length) return;
      await Promise.all(regs.map(function (r) { return r.unregister(); }));
      await Promise.all(keys.map(function (k) { return caches.delete(k); }));
      if (!sessionStorage.getItem('mynote-cache-cleaned')) {
        sessionStorage.setItem('mynote-cache-cleaned', '1');
        location.reload();
      }
    });
  } catch (e) {}
})();
"#;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Автооновлення: застосунок сам знаходить нову версію, перевіряє підпис і ставить її поверх
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // Відкриває системний браузер для входу через Google
        .plugin(tauri_plugin_opener::init())
        // Нагадування: системні сповіщення Windows
        .plugin(tauri_plugin_notification::init())
        // Швидка нотатка: Ctrl+Alt+N з будь-якого місця Windows піднімає вікно й створює нову нотатку
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.unminimize();
                            let _ = w.show();
                            let _ = w.set_focus();
                            let _ = w.emit("quick-note", ());
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            // Вікно описане в tauri.conf.json (create: false), а створюється тут, щоб додати скрипт
            let config = app
                .config()
                .app
                .windows
                .first()
                .expect("у tauri.conf.json немає опису вікна")
                .clone();
            WebviewWindowBuilder::from_config(app.handle(), &config)?
                .initialization_script(CLEAN_OLD_CACHE)
                .build()?;
            // Якщо це сполучення вже зайняте іншою програмою, просто працюємо без нього
            let _ = app
                .global_shortcut()
                .register(Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyN));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("не вдалося запустити Mnemos Note");
}
