mod addons;
mod covers;
#[cfg(target_os = "linux")]
mod desktop;
mod discord;
mod finder;
mod folders;
mod helper;
mod history;
mod hotkey;
mod keep;
mod library;
mod lyrics;
mod overlay;
mod own;
#[cfg(debug_assertions)]
mod remote;
mod share;
mod sound;
mod system;
mod web;
mod words;

use tauri::{Emitter, Manager};
use tauri_plugin_window_state::StateFlags;

fn context() -> tauri::Context {
    tauri::generate_context!()
}

#[tauri::command]
fn start_safe() -> bool {
    std::env::args().any(|a| a == "--safe")
}

pub(crate) fn trial() -> bool {
    cfg!(debug_assertions) && std::env::var_os("ZT_REMOTE").is_some()
}

pub fn run() {
    #[cfg(target_os = "linux")]
    desktop::prepare();
    match std::env::args().nth(1).as_deref() {
        Some(words::ARGUMENT) => return words::run(context()),
        Some(overlay::ARGUMENT) => return overlay::run(context()),
        Some(zt_files::play::ARGUMENT) => return zt_files::play::serve(),
        _ => {}
    }
    let mut context = context();
    if system::start_hidden() {
        for window in &mut context.config_mut().app.windows {
            window.visible = false;
        }
    }
    let mut app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![system::HIDDEN]),
        ))
        .plugin(tauri_plugin_opener::init())
        .register_asynchronous_uri_scheme_protocol("cover", |context, request, reply| {
            covers::answer(context.app_handle(), request, reply);
        })
        .invoke_handler(tauri::generate_handler![
            start_safe,
            system::system_say,
            system::system_autostart,
            system::system_show,
            system::system_tray,
            system::system_quit,
            system::system_light,
            system::system_again,
            system::start_hidden,
            history::history_read,
            history::history_add,
            history::history_forget,
            library::account_state,
            library::account_login,
            library::account_cancel,
            library::account_logout,
            library::library_ask,
            sound::sound_state,
            sound::sound_download,
            sound::sound_pick_file,
            sound::sound_save_key,
            sound::sound_forget,
            sound::sound_restart,
            sound::sound_send,
            sound::sound_song,
            sound::sound_yield,
            sound::sound_hush,
            sound::sound_web,
            own::own_read,
            own::own_save,
            own::own_scan,
            own::own_pick,
            own::own_picture,
            own::own_show,
            lyrics::lyrics_get,
            lyrics::lyrics_others,
            lyrics::lyrics_take,
            sound::equalizer_get,
            sound::equalizer_set,
            sound::spectrum_start,
            sound::spectrum_stop,
            sound::firewall_opening,
            sound::open_page,
            system::system_now,
            system::system_stay,
            words::words_open,
            words::words_close,
            words::words_tell,
            overlay::overlay_press,
            overlay::overlay_warm,
            overlay::overlay_tell,
            overlay::overlay_end,
            hotkey::hotkey_by_desktop,
            hotkey::hotkey_set,
            hotkey::hotkey_listen,
            addons::themes_read,
            addons::theme_save,
            addons::theme_delete,
            addons::extensions_read,
            addons::extension_code,
            addons::extension_decide,
            addons::extension_add,
            addons::extension_write,
            addons::extension_remove,
            addons::extension_folder,
            addons::extension_data,
            addons::extension_fetch,
            share::share_save,
            share::share_open,
            share::extension_pack,
            share::extension_share,
            share::extension_unpack,
            history::history_merge,
            folders::folders_watch,
            folders::folder_look,
            folders::own_loudness,
            sound::sound_files,
            finder::find_songs,
            finder::find_match,
            finder::find_link,
            finder::find_dress,
            finder::find_videos,
            finder::people_find,
            finder::people_lists,
            finder::people_loved,
            finder::find_radio,
            web::web_player,
        ]);
    if !trial() {
        app = app
            .plugin(tauri_plugin_single_instance::init(|app, args, _| {
                if args.iter().any(|a| a == overlay::PRESS) {
                    overlay::press(app);
                } else {
                    system::show(app);
                }
            }))
            .plugin(
                tauri_plugin_window_state::Builder::default()
                    .with_state_flags(StateFlags::all() - StateFlags::VISIBLE)
                    .build(),
            );
    }
    app.on_window_event(|window, event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event
            && window.label() == "main"
            && system::stays(window.app_handle())
        {
            api.prevent_close();
            let _ = window.hide();
            let _ = window.emit("window-hidden", ());
        }
    })
    .setup(|app| {
        app.manage(system::System::default());
        app.manage(discord::Discord::start());
        app.manage(words::Words::default());
        app.manage(overlay::Overlay::default());
        app.manage(hotkey::Hotkey::default());
        app.manage(own::Own::default());
        app.manage(folders::Folders::default());
        app.manage(web::Web::default());
        app.manage(zt_finder::Finder::default());
        system::start(app.handle());
        #[cfg(target_os = "linux")]
        {
            system::watch_mouse(app.handle(), "main");
            std::thread::spawn(desktop::introduce);
        }
        tauri::async_runtime::spawn(system::refresh_autostart(app.handle().clone()));
        app.manage(sound::Sound::new(app.handle())?);
        app.manage(library::Library::new(app.handle())?);
        let handle = app.handle().clone();
        tauri::async_runtime::spawn(async move {
            handle.state::<library::Library>().start(&handle).await;
        });
        let handle = app.handle().clone();
        tauri::async_runtime::spawn(async move {
            handle.state::<sound::Sound>().start(&handle).await;
        });
        #[cfg(debug_assertions)]
        remote::listen(app.handle(), "ZT_REMOTE", "main");
        Ok(())
    })
    .build(context)
    .expect("the window could not be opened")
    .run(|app, event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = event {
            system::show(app);
        }
        if let tauri::RunEvent::Exit = event {
            words::words_close(app.state());
            overlay::overlay_end(app.state());
            tauri::async_runtime::block_on(app.state::<sound::Sound>().stop());
            system::leave(app);
        }
    });
}
