// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
use db::{BlockRecord, DbState, PageRecord};
use std::sync::Arc;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::process::Command;
use std::time::{Duration, Instant};
use tauri::{Manager, State};
use window_vibrancy::{apply_acrylic, apply_mica};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use url::Url;

#[derive(Serialize)]
struct GoogleOAuthResult {
    access_token: String,
    refresh_token: Option<String>,
    profile: GoogleProfile,
}

#[derive(Serialize, Deserialize)]
struct GoogleProfile {
    id: String,
    email: Option<String>,
    name: Option<String>,
    picture: Option<String>,
}

#[derive(Deserialize)]
struct GoogleTokenResponse {
    access_token: String,
    refresh_token: Option<String>,
}

fn open_system_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let mut command = { let mut c = Command::new("rundll32"); c.arg("url.dll,FileProtocolHandler").arg(url); c };
    #[cfg(target_os = "macos")]
    let mut command = { let mut c = Command::new("open"); c.arg(url); c };
    #[cfg(all(unix, not(target_os = "macos")))]
    let mut command = { let mut c = Command::new("xdg-open"); c.arg(url); c };
    command.spawn().map(|_| ()).map_err(|error| format!("Unable to open the system browser: {error}"))
}

#[tauri::command]
fn open_external_url(url: String) -> Result<bool, String> {
    let parsed = Url::parse(&url).map_err(|_| "Invalid update URL.".to_string())?;
    if parsed.scheme() != "https" || parsed.host_str().is_none() {
        return Err("Only secure HTTPS update links are allowed.".into());
    }
    open_system_browser(parsed.as_str())?;
    Ok(true)
}

#[tauri::command]
async fn google_oauth_sign_in(client_id: String) -> Result<GoogleOAuthResult, String> {
    let client_id = client_id.trim().to_string();
    if !client_id.ends_with(".apps.googleusercontent.com") {
        return Err("Enter a valid Google OAuth Desktop Client ID in Settings.".into());
    }
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|error| format!("Unable to start the secure local OAuth callback: {error}"))?;
    listener.set_nonblocking(true).map_err(|error| error.to_string())?;
    let port = listener.local_addr().map_err(|error| error.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{port}");
    let verifier = format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple());
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let state = uuid::Uuid::new_v4().simple().to_string();
    let mut auth_url = Url::parse("https://accounts.google.com/o/oauth2/v2/auth").map_err(|error| error.to_string())?;
    auth_url.query_pairs_mut()
        .append_pair("client_id", &client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", "openid email profile https://www.googleapis.com/auth/drive.file")
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent select_account")
        .append_pair("state", &state);
    open_system_browser(auth_url.as_str())?;

    let expected_state = state.clone();
    let code = tauri::async_runtime::spawn_blocking(move || -> Result<String, String> {
        let started = Instant::now();
        loop {
            if started.elapsed() > Duration::from_secs(180) { return Err("Google sign-in timed out. Please try again.".into()); }
            match listener.accept() {
                Ok((mut stream, _)) => {
                    stream.set_read_timeout(Some(Duration::from_secs(5))).ok();
                    let mut buffer = [0u8; 8192];
                    let count = stream.read(&mut buffer).map_err(|error| error.to_string())?;
                    let request = String::from_utf8_lossy(&buffer[..count]);
                    let path = request.lines().next().and_then(|line| line.split_whitespace().nth(1)).ok_or("Invalid OAuth callback.")?;
                    let callback = Url::parse(&format!("http://127.0.0.1{path}")).map_err(|error| error.to_string())?;
                    let params: std::collections::HashMap<_, _> = callback.query_pairs().into_owned().collect();
                    let success = params.get("code").is_some() && params.get("state") == Some(&expected_state);
                    let message = if success { "Muse is connected to Google Drive. You can close this tab and return to the app." } else { "Google sign-in was not completed. You can close this tab." };
                    let body = format!("<html><body style='font:16px system-ui;padding:40px;background:#111;color:#eee'><h2>{message}</h2></body></html>");
                    let response = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", body.len(), body);
                    let _ = stream.write_all(response.as_bytes());
                    if let Some(error) = params.get("error") { return Err(format!("Google sign-in failed: {error}")); }
                    if params.get("state") != Some(&expected_state) { return Err("OAuth state validation failed.".into()); }
                    return params.get("code").cloned().ok_or("Google did not return an authorization code.".into());
                }
                Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(120)),
                Err(error) => return Err(error.to_string()),
            }
        }
    }).await.map_err(|error| error.to_string())??;

    let client = reqwest::Client::new();
    let token_response = client.post("https://oauth2.googleapis.com/token").form(&[
        ("client_id", client_id.as_str()), ("code", code.as_str()), ("code_verifier", verifier.as_str()),
        ("grant_type", "authorization_code"), ("redirect_uri", redirect_uri.as_str()),
    ]).send().await.map_err(|error| format!("Token exchange failed: {error}"))?;
    if !token_response.status().is_success() { return Err(format!("Google token exchange failed: {}", token_response.text().await.unwrap_or_default())); }
    let token: GoogleTokenResponse = token_response.json().await.map_err(|error| error.to_string())?;
    let profile_response = client.get("https://www.googleapis.com/oauth2/v2/userinfo").bearer_auth(&token.access_token).send().await.map_err(|error| error.to_string())?;
    if !profile_response.status().is_success() { return Err("Connected to Google, but could not read the account profile.".into()); }
    let profile: GoogleProfile = profile_response.json().await.map_err(|error| error.to_string())?;
    Ok(GoogleOAuthResult { access_token: token.access_token, refresh_token: token.refresh_token, profile })
}

// -------------------------------------------------------------
// Window Management Commands
// -------------------------------------------------------------
#[tauri::command]
fn minimize_window(window: tauri::Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn maximize_window(window: tauri::Window) {
    if let Ok(maximized) = window.is_maximized() {
        if maximized {
            let _ = window.unmaximize();
        } else {
            let _ = window.maximize();
        }
    }
}

#[tauri::command]
fn close_window(window: tauri::Window) {
    let _ = window.close();
}

#[tauri::command]
fn is_window_maximized(window: tauri::Window) -> bool {
    window.is_maximized().unwrap_or(false)
}

// -------------------------------------------------------------
// SQLite Database Commands (Offline-First Sub-Millisecond)
// -------------------------------------------------------------
#[tauri::command]
fn get_pages(db: State<'_, Arc<DbState>>) -> Result<Vec<PageRecord>, String> {
    db.get_all_pages().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_page(page: PageRecord, db: State<'_, Arc<DbState>>) -> Result<(), String> {
    db.upsert_page(&page).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_page(id: String, db: State<'_, Arc<DbState>>) -> Result<(), String> {
    db.delete_page(&id).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_blocks(page_id: String, db: State<'_, Arc<DbState>>) -> Result<Vec<BlockRecord>, String> {
    db.get_blocks_for_page(&page_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_block(block: BlockRecord, db: State<'_, Arc<DbState>>) -> Result<(), String> {
    db.upsert_block(&block).map_err(|e| e.to_string())
}

#[tauri::command]
fn search_workspace(query: String, db: State<'_, Arc<DbState>>) -> Result<Vec<PageRecord>, String> {
    let pages = db.get_all_pages().map_err(|e| e.to_string())?;
    let q = query.to_lowercase();
    let matched = pages
        .into_iter()
        .filter(|p| {
            p.title.to_lowercase().contains(&q)
                || p.content.to_lowercase().contains(&q)
        })
        .collect();
    Ok(matched)
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let window = app.get_webview_window("main").unwrap();

            // 1. Native soft shadow is configured via "shadow": true in tauri.conf.json

            // 2. Hardware-accelerated Acrylic / Mica Blur on Windows DWM
            #[cfg(target_os = "windows")]
            {
                // Try applying Mica (Win 11), fallback to Acrylic (Win 10)
                if apply_mica(&window, Some(true)).is_err() {
                    let _ = apply_acrylic(&window, Some((18, 20, 28, 140)));
                }
            }

            // 3. Initialize SQLite in user's app data directory
            let app_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::current_dir().unwrap());
            std::fs::create_dir_all(&app_dir).unwrap();
            let db_path = app_dir.join("muse_notion_v2.db");

            let db_state = Arc::new(DbState::new(db_path).expect("Failed to initialize SQLite"));
            app.manage(db_state);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            minimize_window,
            maximize_window,
            close_window,
            is_window_maximized,
            get_pages,
            save_page,
            delete_page,
            get_blocks,
            update_block,
            search_workspace
            ,open_external_url
            ,google_oauth_sign_in
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
