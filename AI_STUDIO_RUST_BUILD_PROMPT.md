# Prompt cho Google AI Studio — Muse website dùng Rust

Copy toàn bộ phần bên dưới vào Google AI Studio. Nếu có thể đính kèm file, hãy tải lên `website/public/icon.png` và `website/public/cover.png` cùng prompt.

---

Bạn là một senior Rust full-stack engineer kiêm product designer. Hãy tạo một project hoàn chỉnh, chạy được trong production, tái hiện thật sát website giới thiệu và phân phối ứng dụng Windows tên **Muse** theo đặc tả dưới đây.

Đây là yêu cầu tạo source code thực tế, không phải mockup, wireframe hay bản mô tả. Hãy sinh đầy đủ file dự án, backend, frontend, database initialization, authentication, API, upload/download, validation, security headers, README và `.env.example`. Sau khi tạo code, phải chạy `cargo fmt`, `cargo check`, `cargo test` và tự sửa mọi lỗi trước khi kết thúc.

## 1. Kiến trúc bắt buộc

Không dùng React, Node.js, Firebase, Supabase, Next.js hoặc backend serverless.

- Rust stable, edition 2021.
- Web framework: Axum 0.8.
- Async runtime: Tokio.
- Database: SQLite thông qua `rusqlite` với feature `bundled`.
- Serialization: Serde và serde_json.
- Hash file/password comparison: `sha2`.
- Session token: UUID v4 hoặc token ngẫu nhiên mật mã an toàn.
- Stream file download bằng `tokio_util::io::ReaderStream`.
- Stream upload theo từng chunk; tuyệt đối không đọc toàn bộ file vào RAM.
- Frontend dùng HTML5, CSS3 và JavaScript thuần, không cần bước npm build.
- Nhúng HTML/CSS/JS/icon/cover vào Rust binary bằng `include_str!` và `include_bytes!`.
- Một binary duy nhất phục vụ public site, admin dashboard, JSON API, assets và file download.
- Không tạo directory listing hoặc endpoint đọc file tùy ý.

Cấu trúc dự án mong muốn:

```text
muse-download-site/
├─ Cargo.toml
├─ Cargo.lock
├─ .gitignore
├─ .env.example
├─ README.md
├─ public/
│  ├─ index.html
│  ├─ admin.html
│  ├─ style.css
│  ├─ site.js
│  ├─ admin.js
│  ├─ icon.png
│  └─ cover.png
├─ src/
│  └─ main.rs
└─ data/
   └─ releases/
```

Nếu code trong `main.rs` trở nên quá lớn, được phép tách thành `db.rs`, `auth.rs`, `routes.rs`, `models.rs` và `security.rs`, nhưng kết quả vẫn phải build thành một binary duy nhất.

## 2. Mục tiêu sản phẩm

Muse là một local-first desktop workspace cho Windows, phục vụ ghi chú, database, AI và tùy chọn đồng bộ Google Drive. Website gồm:

1. Landing page tại `/`.
2. Admin dashboard tại `/admin`.
3. Public JSON API phục vụ nội dung động.
4. Admin API được bảo vệ bằng session.
5. Hai download channel: Windows Setup và Windows Portable.

Phong cách phải premium, tối giản, yên tĩnh, giống website của một ứng dụng desktop cao cấp. Không thêm pricing, testimonial, logo wall, newsletter hoặc section SaaS chung chung.

## 3. Design system

- Background: `#f7f6f2`.
- Text chính: `#15151c`.
- Text phụ: `#686977`.
- Accent mặc định: `#7c5cff`, lấy động từ database settings.
- Card sáng: `#ffffff`.
- Download section: `#16161e`.
- Dark feature card: `#181820`.
- Border: `rgba(22, 22, 30, 0.12)`.
- Font: `Inter, "Segoe UI", system-ui, sans-serif`.
- Container tối đa 1180px.
- Card radius 20–24px; button radius 12px; hero preview radius 30px.
- Heading lớn, đậm, letter-spacing âm.
- H1: `clamp(48px, 6vw, 82px)`, line-height khoảng `0.96`.
- Reveal animation nhẹ trong khoảng 650ms; tôn trọng `prefers-reduced-motion`.
- Breakpoint chính: 850px và 520px.
- Không horizontal overflow từ 320px trở lên.

Không dùng ảnh stock. Dùng đúng `/assets/icon.png` và `/assets/cover.png`. Không dùng emoji làm icon nút. Có thể dùng SVG nội tuyến đơn giản, đồng nhất.

## 4. Landing page `/`

### Header

- Cao 76px.
- Bên trái là icon Muse 34px bo góc và chữ `Muse` đậm.
- Navigation giữa: `Features`, `Updates`, `Download`, smooth-scroll đúng section.
- Nút pill `Download Muse` bên phải.
- Dưới 850px ẩn navigation giữa; dưới 520px ẩn nút download phải.

### Hero

- Desktop dùng grid hai cột gần `0.88fr 1.12fr`, gap 64px, min-height khoảng 690px.
- Cột trái:
  - Eyebrow: `LOCAL-FIRST DESKTOP WORKSPACE`.
  - H1: `A calmer place for notes, databases, and AI.`
  - Description: `Muse keeps your workspace fast and focused, with local storage, portable backups, and optional Google Drive sync.`
  - CTA primary `Download for Windows` cuộn tới download.
  - CTA outline `Explore features` cuộn tới features.
  - Trust row: `Local storage`, `Portable workspace`, `No account required`, mỗi mục có chấm xanh nhỏ.
- Cột phải:
  - Cửa sổ app nghiêng nhẹ khoảng 1 độ, border sáng và shadow mềm lớn.
  - Window bar cao 44px với ba chấm đỏ/vàng/xanh và chữ Muse ở giữa.
  - Ảnh `/assets/cover.png`, aspect ratio khoảng 1.25, object-fit cover.
  - Floating glass card góc dưới phải: `✦ Muse AI` và `Ready beside your notes`.
- Mobile chuyển thành một cột.

### Manifesto

- Border-top mảnh và khoảng trắng lớn.
- Dòng nhỏ `Not another browser tab.`
- Heading `A dedicated space for work that deserves depth.`

### Feature grid

Grid hai cột desktop, một cột mobile, gap 16px. Có đúng bốn card:

1. Card rộng, số `01`, title `Write and organize without losing focus`, mô tả về flexible editor, nested pages và database views. Bên phải là mock editor với `Product brief` và fake text lines.
2. Card nửa chiều rộng, số `02`, title `Local-first`, mô tả dữ liệu trên thiết bị và offline; phía dưới có `SQLite` và `local data storage`.
3. Card tối, số `03`, title `AI when you need it`, mô tả AI cạnh document; có orb gradient tím phát sáng và ký hiệu `✦`.
4. Card rộng nền gradient tím nhạt, số `04`, title `Take your workspace anywhere`, mô tả portable files và Google Drive; có flow `Device ↔ Drive ↔ Workspace`.

### Development updates

- Section id `updates`.
- Eyebrow `DEVELOPMENT LOG`, H2 `Latest updates`.
- Grid ba cột desktop, một cột mobile.
- Mỗi post hiển thị ngày, title, summary và disclosure `Read more` nếu có body.
- Public API chỉ trả post đã publish, mới nhất trước.
- Có empty state `No updates yet.`.
- Escape toàn bộ dữ liệu trước khi chèn vào DOM. Không render raw HTML từ database.

### Download section

- Nền `#16161e`, padding dọc khoảng 110px.
- Eyebrow `CHOOSE HOW YOU RUN IT`.
- H2 `Download Muse for Windows`.
- Mô tả `Only official installer and Portable builds are distributed here.`
- Hai card:
  - `Windows Setup` / `Installer`: chỉ file `.exe`.
  - `Windows Portable` / `Portable build`: file `.zip` hoặc `.exe`.
- Chưa có release thì CTA disabled: `No release available`.
- Có release thì hiển thị version, dung lượng, download button và SHA-256 đầy đủ.
- Note cuối: `Windows 10/11 64-bit · Verify the displayed SHA-256 before installing.`

### Footer

- Logo Muse, text `Local-first knowledge workspace.` và link `Support`.
- Ẩn link Support nếu support email rỗng.

## 5. Admin `/admin`

### Login và session

- Khi chưa đăng nhập, hiển thị card login với logo `Muse Admin`, heading `Manage the download site`, password input và Sign in button.
- Password lấy từ biến môi trường `MUSE_ADMIN_PASSWORD`.
- Trong development, nếu biến chưa tồn tại có thể fallback `change-me-now`, nhưng phải in cảnh báo rõ ra stderr.
- Không lưu plaintext password trong database hoặc source code production.
- Có thể hash password bằng SHA-256 khi process khởi động và so sánh constant-time với input; hoặc dùng password hashing mạnh hơn nếu triển khai gọn và đúng.
- Khi login thành công, sinh token ngẫu nhiên và lưu session server-side.
- Session hết hạn sau 12 giờ và sliding expiration khi có request hợp lệ.
- Cookie tên `muse_admin`, có `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=43200`; thêm `Secure` khi `MUSE_SECURE_COOKIE=1`.
- Logout phải hủy session server-side và expire cookie.
- Mọi admin API đều kiểm tra session thật ở server, không chỉ ẩn giao diện bằng JavaScript.

### Dashboard

- Background `#efeff4`, max-width 1080px.
- Header: eyebrow `MUSE CONTROL ROOM`, H1 `Website administration`, `View public site`, `Sign out`.
- Ba tab: `Content`, `Posts`, `Releases`.

### Content

Form chỉnh sửa:

- Product name, tối đa 60 ký tự.
- Eyebrow text, tối đa 120 ký tự.
- Main headline, tối đa 180 ký tự.
- Description, tối đa 500 ký tự.
- Accent color, bắt buộc là hex color hợp lệ dạng `#RRGGBB`.
- Support email, rỗng hoặc email hợp lệ.

Save bằng `PUT /api/admin/settings`. Có trạng thái saving, success và error.

### Posts

- Danh sách có title, summary, badge Published/Draft, Edit, Delete.
- `New post` mở form Title, Summary, Content và checkbox Publish.
- Hỗ trợ create, update và delete.
- Delete cần native confirm hoặc accessible confirmation dialog.
- Giới hạn title 180, summary 600, body 50,000 ký tự.
- Backend phải validate lại toàn bộ, không tin validation phía client.

### Releases

- Hai form upload Setup và Portable.
- Mỗi form có version, file picker, upload button, progress bar và message.
- Frontend dùng `XMLHttpRequest` hoặc giải pháp có upload progress thực.
- Upload request gửi raw binary body; truyền original filename và version qua header đã validate.
- Backend stream từng chunk ra temporary file trong `data/releases` đồng thời cập nhật SHA-256.
- Giới hạn tối đa 512 MiB; vượt giới hạn phải xóa temporary file.
- File rỗng bị từ chối.
- Setup chỉ nhận `.exe`; Portable chỉ nhận `.zip` hoặc `.exe`, kiểm tra case-insensitive.
- Sanitize filename bằng cách chỉ lấy basename, từ chối CR/LF và tên quá 180 ký tự.
- Sau upload thành công, flush và đóng file, rồi atomic rename sang tên cố định phía server: `setup.exe`, `portable.zip` hoặc `portable.exe`.
- Nếu thay release cũ, không để database trỏ tới file bị thiếu. Xử lý rollback/cleanup hợp lý nếu rename hoặc DB update lỗi.
- Lưu metadata vào SQLite: channel, version, original filename, size, SHA-256, updated_at.

## 6. Database

Runtime directory lấy từ `MUSE_SITE_DATA`, mặc định `./data`. Tự tạo directory và `releases/` nếu chưa có.

SQLite file: `data/site.db`. Khi khởi động:

```sql
PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS releases (
  channel TEXT PRIMARY KEY CHECK(channel IN ('setup','portable')),
  version TEXT NOT NULL,
  file_name TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

Insert default settings bằng `INSERT OR IGNORE`, không ghi đè nội dung người dùng khi restart.

## 7. Routes bắt buộc

```text
GET    /                              public landing page
GET    /admin                         admin page
GET    /assets/style.css
GET    /assets/site.js
GET    /assets/admin.js
GET    /assets/icon.png
GET    /assets/cover.png

GET    /api/site                      public settings + published posts + releases
POST   /api/admin/login
POST   /api/admin/logout
GET    /api/admin/site                settings + all posts + releases
PUT    /api/admin/settings
POST   /api/admin/posts               create hoặc update post
DELETE /api/admin/posts/{id}
PUT    /api/admin/releases/{channel}  streaming upload

GET    /download/{channel}            streaming file download
```

`GET /download/{channel}` chỉ chấp nhận `setup` hoặc `portable`, đọc metadata từ database rồi mở đúng fixed server-side path. Response phải có:

- `Content-Type` phù hợp cho `.exe` hoặc `.zip`.
- `Content-Length`.
- `Content-Disposition: attachment` với filename đã sanitize.
- `X-Content-Type-Options: nosniff`.

Các response API lỗi nên trả JSON nhất quán:

```json
{
  "ok": false,
  "message": "Human-readable error"
}
```

Không lộ internal path, SQL error, stack trace, password hoặc session token ra client.

## 8. Models

Tạo Rust structs với Serde tương đương:

```rust
struct SiteSettings {
    name: String,
    eyebrow: String,
    headline: String,
    description: String,
    primary_color: String,
    support_email: String,
}

struct PostRecord {
    id: i64,
    title: String,
    summary: String,
    body: String,
    published: bool,
    created_at: i64,
}

struct ReleaseRecord {
    channel: String,
    version: String,
    file_name: String,
    size: i64,
    sha256: String,
    updated_at: i64,
}
```

Public payload gồm settings, published posts và releases. Admin payload gồm settings, cả draft lẫn published posts, và releases.

## 9. Security bắt buộc

Thêm middleware áp dụng ít nhất:

```text
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
```

Ngoài ra:

- Không dùng inline script để CSP có thể giữ nghiêm ngặt.
- Dùng prepared statements/parameters cho mọi SQL query.
- Escape dữ liệu khi render vào HTML.
- Validate body size và string length ở server.
- Dọn session hết hạn định kỳ hoặc trong lúc xác thực.
- Không phục vụ `data/`, SQLite database, source code, temporary upload hoặc arbitrary filesystem path.
- Không chấp nhận filename/path từ URL để ghép trực tiếp vào filesystem.
- Unknown route trả 404 đơn giản.
- Không bật CORS vì frontend và API cùng origin.

## 10. Environment variables

Hỗ trợ:

```env
MUSE_ADMIN_PASSWORD=replace-with-a-long-random-password
MUSE_SITE_ADDR=127.0.0.1:8787
MUSE_SITE_DATA=./data
MUSE_SECURE_COOKIE=0
```

Production chạy sau HTTPS reverse proxy và đặt `MUSE_SECURE_COOKIE=1`.

## 11. Responsive và accessibility

- Có skip link tới main content.
- Navigation và form dùng semantic HTML.
- Mọi field có label.
- Focus-visible rõ ràng.
- Button/tap target tối thiểu 44px.
- Trạng thái lỗi dùng `aria-live` hoặc `role=alert` phù hợp.
- Tab admin có keyboard behavior hợp lý.
- Không dựa duy nhất vào màu sắc để truyền đạt status.
- Tôn trọng `prefers-reduced-motion`.
- Kiểm tra layout ở 375px, 768px và 1440px.

## 12. Test và tiêu chí nghiệm thu

Viết unit/integration tests thực tế cho các phần quan trọng:

- Filename sanitation và extension validation.
- Login sai/đúng và admin route không có session.
- Public API không trả draft.
- Create/update/delete post.
- Settings validation.
- Setup từ chối `.zip`; Portable chấp nhận `.zip` và `.exe`.
- Upload quá giới hạn hoặc file rỗng bị từ chối và temporary file được dọn.
- Unknown download channel trả 404.

Trước khi kết thúc phải đảm bảo:

- `cargo fmt --check` thành công.
- `cargo check` thành công.
- `cargo test` thành công.
- `cargo clippy -- -D warnings` thành công nếu môi trường có Clippy.
- `/` và `/admin` hoạt động trực tiếp.
- Không có nút chết hoặc placeholder lorem ipsum.
- CRUD settings/posts hoạt động.
- Draft không xuất hiện public.
- Upload/download stream, SHA-256 và metadata hoạt động.
- Giao diện sát đặc tả ở desktop và mobile.
- Không có lỗi encoding; hiển thị đúng `—`, `·`, `↔`, `✦`, `…`.

## 13. README bắt buộc

README phải có:

- Prerequisites và lệnh `cargo run --release`.
- Các environment variables.
- URL public `/` và admin `/admin`.
- Vị trí SQLite và release files.
- Cảnh báo không dùng password mặc định trong production.
- Hướng dẫn build `cargo build --release`.
- Hướng dẫn chạy sau Caddy/Nginx HTTPS reverse proxy.
- Backup an toàn cho `data/site.db` và `data/releases/`.
- Cách thay `public/icon.png` và `public/cover.png`, sau đó rebuild binary.

Hãy bắt đầu tạo toàn bộ project ngay. Không dừng ở kế hoạch. Sau khi tạo xong, hãy chạy format, check và test; tự sửa cho đến khi project build sạch và chạy được.

---

## Prompt tiếp nối nếu AI Studio dừng giữa chừng

```text
Continue from the current project. Compare every generated file against the original requirements, implement all missing Rust/Axum/SQLite functionality, then run cargo fmt, cargo check, cargo test, and cargo clippy. Fix every error and warning. Do not replace the Rust backend with Firebase, Node.js, mock APIs, or localStorage, and do not stop until the application is runnable end to end.
```
