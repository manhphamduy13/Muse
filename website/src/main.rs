use std::{
    collections::HashMap,
    env,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use axum::{
    body::Body,
    extract::{Path as AxumPath, Request, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    middleware::{self, Next},
    response::{Html, IntoResponse, Response},
    routing::{delete, get, post, put},
    Json, Router,
};
use futures_util::StreamExt;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::{fs, io::AsyncWriteExt};
use tokio_util::io::ReaderStream;
use uuid::Uuid;

const INDEX_HTML: &str = include_str!("../public/index.html");
const ADMIN_HTML: &str = include_str!("../public/admin.html");
const STYLE_CSS: &str = include_str!("../public/style.css");
const SITE_JS: &str = include_str!("../public/site.js");
const ADMIN_JS: &str = include_str!("../public/admin.js");
const ICON_PNG: &[u8] = include_bytes!("../public/icon.png");
const COVER_PNG: &[u8] = include_bytes!("../public/cover.png");
const MAX_UPLOAD_BYTES: u64 = 512 * 1024 * 1024;
const SESSION_TTL: Duration = Duration::from_secs(12 * 60 * 60);

#[derive(Clone)]
struct AppState {
    db: Arc<Mutex<Connection>>,
    data_dir: PathBuf,
    password_hash: [u8; 32],
    secure_cookie: bool,
    sessions: Arc<Mutex<HashMap<String, Instant>>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct SiteSettings {
    name: String,
    eyebrow: String,
    headline: String,
    description: String,
    primary_color: String,
    support_email: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct PostRecord {
    id: i64,
    title: String,
    summary: String,
    body: String,
    published: bool,
    created_at: i64,
}

#[derive(Debug, Serialize, Deserialize)]
struct ReleaseRecord {
    channel: String,
    version: String,
    file_name: String,
    size: i64,
    sha256: String,
    updated_at: i64,
}

#[derive(Debug, Serialize)]
struct SitePayload {
    settings: SiteSettings,
    posts: Vec<PostRecord>,
    releases: Vec<ReleaseRecord>,
}

#[derive(Deserialize)]
struct LoginInput {
    password: String,
}

#[derive(Deserialize)]
struct PostInput {
    id: Option<i64>,
    title: String,
    summary: String,
    body: String,
    published: bool,
}

#[derive(Serialize)]
struct ApiMessage {
    ok: bool,
    message: String,
}

#[tokio::main]
async fn main() {
    let address = env::var("MUSE_SITE_ADDR").unwrap_or_else(|_| "127.0.0.1:8787".into());
    let data_dir = PathBuf::from(env::var("MUSE_SITE_DATA").unwrap_or_else(|_| "./data".into()));
    fs::create_dir_all(data_dir.join("releases"))
        .await
        .expect("create data directory");

    let connection = Connection::open(data_dir.join("site.db")).expect("open SQLite database");
    initialize_database(&connection).expect("initialize database");
    if env::args().any(|argument| argument == "--checkpoint") {
        connection
            .execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .expect("checkpoint SQLite database");
        println!("Muse site database checkpoint completed.");
        return;
    }

    let password = env::var("MUSE_ADMIN_PASSWORD").unwrap_or_else(|_| {
        eprintln!("WARNING: MUSE_ADMIN_PASSWORD is unset; using the development password 'change-me-now'.");
        "change-me-now".into()
    });
    let password_hash: [u8; 32] = Sha256::digest(password.as_bytes()).into();
    let secure_cookie = env::var("MUSE_SECURE_COOKIE").is_ok_and(|value| value == "1");

    let state = AppState {
        db: Arc::new(Mutex::new(connection)),
        data_dir,
        password_hash,
        secure_cookie,
        sessions: Arc::new(Mutex::new(HashMap::new())),
    };

    let app = Router::new()
        .route("/", get(|| async { Html(INDEX_HTML) }))
        .route("/admin", get(|| async { Html(ADMIN_HTML) }))
        .route("/assets/style.css", get(css))
        .route("/assets/site.js", get(site_js))
        .route("/assets/admin.js", get(admin_js))
        .route("/assets/icon.png", get(icon))
        .route("/assets/cover.png", get(cover))
        .route("/api/site", get(public_site))
        .route("/api/admin/login", post(login))
        .route("/api/admin/logout", post(logout))
        .route("/api/admin/site", get(admin_site))
        .route("/api/admin/settings", put(update_settings))
        .route("/api/admin/posts", post(save_post))
        .route("/api/admin/posts/{id}", delete(remove_post))
        .route("/api/admin/releases/{channel}", put(upload_release))
        .route("/download/{channel}", get(download_release))
        .fallback(not_found)
        .layer(middleware::from_fn(security_headers))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&address)
        .await
        .expect("bind web server");
    println!("Muse download site running at http://{address}");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("serve application");
}

fn initialize_database(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
         CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS posts (
           id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, summary TEXT NOT NULL,
           body TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
         );
         CREATE TABLE IF NOT EXISTS releases (
           channel TEXT PRIMARY KEY CHECK(channel IN ('setup','portable')), version TEXT NOT NULL,
           file_name TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, updated_at INTEGER NOT NULL
         );"
    )?;
    let defaults = SiteSettings {
        name: "Muse".into(),
        eyebrow: "Local-first desktop workspace".into(),
        headline: "A calmer place for notes, databases and AI.".into(),
        description: "Muse keeps your workspace fast and focused, with local storage, portable backups and optional Google Drive sync.".into(),
        primary_color: "#7c5cff".into(),
        support_email: String::new(),
    };
    for (key, value) in settings_pairs(&defaults) {
        db.execute(
            "INSERT OR IGNORE INTO settings(key,value) VALUES(?1,?2)",
            params![key, value],
        )?;
    }
    Ok(())
}

fn settings_pairs(value: &SiteSettings) -> [(&'static str, &str); 6] {
    [
        ("name", &value.name),
        ("eyebrow", &value.eyebrow),
        ("headline", &value.headline),
        ("description", &value.description),
        ("primary_color", &value.primary_color),
        ("support_email", &value.support_email),
    ]
}

fn load_settings(db: &Connection) -> rusqlite::Result<SiteSettings> {
    let get = |key: &str| {
        db.query_row("SELECT value FROM settings WHERE key=?1", [key], |row| {
            row.get::<_, String>(0)
        })
    };
    Ok(SiteSettings {
        name: get("name")?,
        eyebrow: get("eyebrow")?,
        headline: get("headline")?,
        description: get("description")?,
        primary_color: get("primary_color")?,
        support_email: get("support_email")?,
    })
}

fn load_posts(db: &Connection, include_drafts: bool) -> rusqlite::Result<Vec<PostRecord>> {
    let sql = if include_drafts {
        "SELECT id,title,summary,body,published,created_at FROM posts ORDER BY created_at DESC"
    } else {
        "SELECT id,title,summary,body,published,created_at FROM posts WHERE published=1 ORDER BY created_at DESC"
    };
    let mut statement = db.prepare(sql)?;
    let rows = statement
        .query_map([], |row| {
            Ok(PostRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                summary: row.get(2)?,
                body: row.get(3)?,
                published: row.get::<_, i64>(4)? == 1,
                created_at: row.get(5)?,
            })
        })?
        .collect();
    rows
}

fn load_releases(db: &Connection) -> rusqlite::Result<Vec<ReleaseRecord>> {
    let mut statement = db.prepare(
        "SELECT channel,version,file_name,size,sha256,updated_at FROM releases ORDER BY channel",
    )?;
    let rows = statement
        .query_map([], |row| {
            Ok(ReleaseRecord {
                channel: row.get(0)?,
                version: row.get(1)?,
                file_name: row.get(2)?,
                size: row.get(3)?,
                sha256: row.get(4)?,
                updated_at: row.get(5)?,
            })
        })?
        .collect();
    rows
}

fn payload(state: &AppState, include_drafts: bool) -> Result<SitePayload, StatusCode> {
    let db = state
        .db
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(SitePayload {
        settings: load_settings(&db).map_err(internal_error)?,
        posts: load_posts(&db, include_drafts).map_err(internal_error)?,
        releases: load_releases(&db).map_err(internal_error)?,
    })
}

async fn public_site(State(state): State<AppState>) -> Result<Json<SitePayload>, StatusCode> {
    payload(&state, false).map(Json)
}

async fn admin_site(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<SitePayload>, StatusCode> {
    require_admin(&state, &headers)?;
    payload(&state, true).map(Json)
}

async fn login(State(state): State<AppState>, Json(input): Json<LoginInput>) -> Response {
    let supplied: [u8; 32] = Sha256::digest(input.password.as_bytes()).into();
    if !constant_time_equal(&supplied, &state.password_hash) {
        return (
            StatusCode::UNAUTHORIZED,
            Json(ApiMessage {
                ok: false,
                message: "Incorrect password.".into(),
            }),
        )
            .into_response();
    }
    let token = Uuid::new_v4().to_string();
    state
        .sessions
        .lock()
        .expect("sessions lock")
        .insert(token.clone(), Instant::now() + SESSION_TTL);
    let secure = if state.secure_cookie { "; Secure" } else { "" };
    let cookie = format!(
        "muse_admin={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={}{secure}",
        SESSION_TTL.as_secs()
    );
    let mut response = Json(ApiMessage {
        ok: true,
        message: "Signed in.".into(),
    })
    .into_response();
    response.headers_mut().insert(
        header::SET_COOKIE,
        HeaderValue::from_str(&cookie).expect("valid cookie"),
    );
    response
}

async fn logout(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if let Some(token) = session_token(&headers) {
        state.sessions.lock().expect("sessions lock").remove(&token);
    }
    let mut response = Json(ApiMessage {
        ok: true,
        message: "Signed out.".into(),
    })
    .into_response();
    response.headers_mut().insert(
        header::SET_COOKIE,
        HeaderValue::from_static("muse_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"),
    );
    response
}

async fn update_settings(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<SiteSettings>,
) -> Result<Json<ApiMessage>, StatusCode> {
    require_admin(&state, &headers)?;
    if input.name.trim().is_empty()
        || input.headline.trim().is_empty()
        || !input.primary_color.starts_with('#')
    {
        return Err(StatusCode::BAD_REQUEST);
    }
    let mut db = state
        .db
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let transaction = db.transaction().map_err(internal_error)?;
    for (key, value) in settings_pairs(&input) {
        transaction.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value", params![key, value]).map_err(internal_error)?;
    }
    transaction.commit().map_err(internal_error)?;
    Ok(Json(ApiMessage {
        ok: true,
        message: "Website content updated.".into(),
    }))
}

async fn save_post(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<PostInput>,
) -> Result<Json<ApiMessage>, StatusCode> {
    require_admin(&state, &headers)?;
    if input.title.trim().is_empty() || input.summary.len() > 600 || input.body.len() > 50_000 {
        return Err(StatusCode::BAD_REQUEST);
    }
    let db = state
        .db
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if let Some(id) = input.id {
        db.execute(
            "UPDATE posts SET title=?1,summary=?2,body=?3,published=?4 WHERE id=?5",
            params![
                input.title,
                input.summary,
                input.body,
                input.published as i64,
                id
            ],
        )
        .map_err(internal_error)?;
    } else {
        db.execute(
            "INSERT INTO posts(title,summary,body,published,created_at) VALUES(?1,?2,?3,?4,?5)",
            params![
                input.title,
                input.summary,
                input.body,
                input.published as i64,
                now_unix()
            ],
        )
        .map_err(internal_error)?;
    }
    Ok(Json(ApiMessage {
        ok: true,
        message: "Post saved.".into(),
    }))
}

async fn remove_post(
    State(state): State<AppState>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<i64>,
) -> Result<Json<ApiMessage>, StatusCode> {
    require_admin(&state, &headers)?;
    state
        .db
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .execute("DELETE FROM posts WHERE id=?1", [id])
        .map_err(internal_error)?;
    Ok(Json(ApiMessage {
        ok: true,
        message: "Post deleted.".into(),
    }))
}

async fn upload_release(
    State(state): State<AppState>,
    headers: HeaderMap,
    AxumPath(channel): AxumPath<String>,
    request: Request,
) -> Result<Json<ApiMessage>, StatusCode> {
    require_admin(&state, &headers)?;
    if channel != "setup" && channel != "portable" {
        return Err(StatusCode::NOT_FOUND);
    }
    let file_name = safe_file_name(
        headers
            .get("x-file-name")
            .and_then(|v| v.to_str().ok())
            .unwrap_or(""),
    )?;
    let version = headers
        .get("x-version")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .trim()
        .to_string();
    if version.is_empty() || version.len() > 40 {
        return Err(StatusCode::BAD_REQUEST);
    }
    let extension = Path::new(&file_name)
        .extension()
        .and_then(|v| v.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if (channel == "setup" && extension != "exe")
        || (channel == "portable" && extension != "zip" && extension != "exe")
    {
        return Err(StatusCode::UNSUPPORTED_MEDIA_TYPE);
    }

    let release_dir = state.data_dir.join("releases");
    let temporary_path = release_dir.join(format!(".{channel}-{}.upload", Uuid::new_v4()));
    let final_name = format!("{channel}.{extension}");
    let final_path = release_dir.join(&final_name);
    let mut file = fs::File::create(&temporary_path)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut stream = request.into_body().into_data_stream();
    let mut size = 0_u64;
    let mut hash = Sha256::new();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|_| StatusCode::BAD_REQUEST)?;
        size += chunk.len() as u64;
        if size > MAX_UPLOAD_BYTES {
            let _ = fs::remove_file(&temporary_path).await;
            return Err(StatusCode::PAYLOAD_TOO_LARGE);
        }
        hash.update(&chunk);
        file.write_all(&chunk)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }
    file.flush()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    drop(file);
    if size == 0 {
        let _ = fs::remove_file(&temporary_path).await;
        return Err(StatusCode::BAD_REQUEST);
    }
    if fs::try_exists(&final_path).await.unwrap_or(false) {
        fs::remove_file(&final_path)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }
    fs::rename(&temporary_path, &final_path)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let sha256 = format!("{:x}", hash.finalize());
    state.db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?.execute(
        "INSERT INTO releases(channel,version,file_name,size,sha256,updated_at) VALUES(?1,?2,?3,?4,?5,?6)
         ON CONFLICT(channel) DO UPDATE SET version=excluded.version,file_name=excluded.file_name,size=excluded.size,sha256=excluded.sha256,updated_at=excluded.updated_at",
        params![channel, version, file_name, size as i64, sha256, now_unix()],
    ).map_err(internal_error)?;
    Ok(Json(ApiMessage {
        ok: true,
        message: "Release uploaded successfully.".into(),
    }))
}

async fn download_release(
    State(state): State<AppState>,
    AxumPath(channel): AxumPath<String>,
) -> Result<Response, StatusCode> {
    if channel != "setup" && channel != "portable" {
        return Err(StatusCode::NOT_FOUND);
    }
    let release = {
        let db = state
            .db
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        db.query_row("SELECT channel,version,file_name,size,sha256,updated_at FROM releases WHERE channel=?1", [&channel], |row| Ok(ReleaseRecord {
            channel: row.get(0)?, version: row.get(1)?, file_name: row.get(2)?, size: row.get(3)?, sha256: row.get(4)?, updated_at: row.get(5)?,
        })).map_err(|_| StatusCode::NOT_FOUND)?
    };
    let extension = Path::new(&release.file_name)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("bin");
    let file = fs::File::open(
        state
            .data_dir
            .join("releases")
            .join(format!("{channel}.{extension}")),
    )
    .await
    .map_err(|_| StatusCode::NOT_FOUND)?;
    let content_type = if extension.eq_ignore_ascii_case("exe") {
        "application/vnd.microsoft.portable-executable"
    } else {
        "application/zip"
    };
    let body = Body::from_stream(ReaderStream::new(file));
    let mut response = Response::new(body);
    response
        .headers_mut()
        .insert(header::CONTENT_TYPE, HeaderValue::from_static(content_type));
    response.headers_mut().insert(
        header::CONTENT_LENGTH,
        HeaderValue::from_str(&release.size.to_string())
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?,
    );
    let disposition = format!(
        "attachment; filename=\"{}\"",
        release.file_name.replace(['\"', '\r', '\n'], "")
    );
    response.headers_mut().insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_str(&disposition).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?,
    );
    response.headers_mut().insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    Ok(response)
}

fn require_admin(state: &AppState, headers: &HeaderMap) -> Result<(), StatusCode> {
    let token = session_token(headers).ok_or(StatusCode::UNAUTHORIZED)?;
    let mut sessions = state
        .sessions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    sessions.retain(|_, expiry| *expiry > Instant::now());
    match sessions.get_mut(&token) {
        Some(expiry) => {
            *expiry = Instant::now() + SESSION_TTL;
            Ok(())
        }
        None => Err(StatusCode::UNAUTHORIZED),
    }
}

fn session_token(headers: &HeaderMap) -> Option<String> {
    headers
        .get(header::COOKIE)?
        .to_str()
        .ok()?
        .split(';')
        .find_map(|part| {
            let (key, value) = part.trim().split_once('=')?;
            (key == "muse_admin").then(|| value.to_string())
        })
}

fn safe_file_name(value: &str) -> Result<String, StatusCode> {
    let name = Path::new(value)
        .file_name()
        .and_then(|v| v.to_str())
        .unwrap_or("")
        .trim();
    if name.is_empty() || name.len() > 180 || name.contains(['\r', '\n']) {
        return Err(StatusCode::BAD_REQUEST);
    }
    Ok(name.to_string())
}

fn constant_time_equal(a: &[u8; 32], b: &[u8; 32]) -> bool {
    a.iter()
        .zip(b)
        .fold(0_u8, |difference, (x, y)| difference | (x ^ y))
        == 0
}

fn now_unix() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}

fn internal_error(error: rusqlite::Error) -> StatusCode {
    eprintln!("database error: {error}");
    StatusCode::INTERNAL_SERVER_ERROR
}

async fn css() -> impl IntoResponse {
    (
        [
            (header::CONTENT_TYPE, "text/css; charset=utf-8"),
            (header::CACHE_CONTROL, "public, max-age=3600"),
        ],
        STYLE_CSS,
    )
}
async fn site_js() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
        SITE_JS,
    )
}
async fn admin_js() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
        ADMIN_JS,
    )
}
async fn icon() -> impl IntoResponse {
    (
        [
            (header::CONTENT_TYPE, "image/png"),
            (header::CACHE_CONTROL, "public, max-age=86400"),
        ],
        ICON_PNG,
    )
}
async fn cover() -> impl IntoResponse {
    (
        [
            (header::CONTENT_TYPE, "image/png"),
            (header::CACHE_CONTROL, "public, max-age=86400"),
        ],
        COVER_PNG,
    )
}
async fn not_found() -> impl IntoResponse {
    (StatusCode::NOT_FOUND, "Not found")
}

async fn security_headers(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers.insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    headers.insert("x-frame-options", HeaderValue::from_static("DENY"));
    headers.insert("referrer-policy", HeaderValue::from_static("no-referrer"));
    headers.insert(
        "content-security-policy",
        HeaderValue::from_static("default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"),
    );
    response
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
}
