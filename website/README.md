# Muse Download Site

A self-hosted Rust/Axum website for introducing and distributing Muse. A single binary serves the public site, admin dashboard, API, download files, and SQLite-backed content.

## Quick start

PowerShell:

```powershell
$env:MUSE_ADMIN_PASSWORD = 'use-a-long-random-password'
$env:MUSE_SITE_ADDR = '127.0.0.1:8787'
cargo run --release
```

Open:

- Public site: `http://127.0.0.1:8787`
- Admin dashboard: `http://127.0.0.1:8787/admin`

In development, the server falls back to `change-me-now` and prints a warning when `MUSE_ADMIN_PASSWORD` is not set. Never use the default password on a public server.

## Data

- `data/site.db`: page content, posts, and release metadata.
- `data/releases/setup.exe`: installer uploaded by an administrator.
- `data/releases/portable.zip` or `portable.exe`: Portable build.

Runtime files are excluded through `.gitignore`. The site exposes no source-code endpoint, directory listing, or database backup. Public downloads are limited to `/download/setup` and `/download/portable`.

## Production deployment

Build the optimized binary:

```powershell
cargo build --release
```

Run it behind an HTTPS reverse proxy such as Caddy or Nginx. Expose only the web port, never the database or `data` directory. Configure these environment variables:

```text
MUSE_ADMIN_PASSWORD=<long random password>
MUSE_SITE_ADDR=127.0.0.1:8787
MUSE_SITE_DATA=<absolute persistent data directory>
MUSE_SECURE_COOKIE=true
```

The admin dashboard accepts only two release channels: an `.exe` installer and a Portable `.zip` or `.exe`. Uploads are capped at 512 MB and stored under fixed server-side names.
