#!/usr/bin/env python3
"""Export a Muse workspace document to a Notion-importable HTML/CSV ZIP."""

from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import html
import json
import mimetypes
import re
import shutil
import sys
import urllib.request
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


DATA_IMAGE_RE = re.compile(
    r"(?P<prefix>\bsrc\s*=\s*)(?P<quote>[\"'])(?P<src>data:[^\"']+)(?P=quote)",
    re.IGNORECASE,
)
LINE_P_RE = re.compile(
    r'<p(?P<attrs>[^>]*\bdata-line-kind=["\'](?P<kind>plain|bullet|ordered)["\'][^>]*)>'
    r'(?P<body>.*?)</p>',
    re.IGNORECASE | re.DOTALL,
)

MIME_EXTENSIONS = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "image/svg+xml": ".svg",
    "image/bmp": ".bmp",
    "image/x-icon": ".ico",
}


def safe_name(value: str, fallback: str = "Untitled") -> str:
    value = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", value).strip().rstrip(".")
    value = re.sub(r"\s+", " ", value)
    return (value or fallback)[:120]


def unique_path(directory: Path, stem: str, suffix: str, used: set[str]) -> Path:
    candidate = f"{stem}{suffix}"
    number = 2
    while candidate.casefold() in used:
        candidate = f"{stem} ({number}){suffix}"
        number += 1
    used.add(candidate.casefold())
    return directory / candidate


def timestamp(value: Any) -> str:
    if not isinstance(value, (int, float)):
        return ""
    try:
        return datetime.fromtimestamp(value / 1000, tz=timezone.utc).isoformat()
    except (OverflowError, OSError, ValueError):
        return str(value)


def attr_value(attrs: str, name: str, default: str = "") -> str:
    match = re.search(rf'\b{re.escape(name)}=["\']([^"\']*)["\']', attrs, re.IGNORECASE)
    return html.unescape(match.group(1)) if match else default


def normalize_muse_lines(fragment: str) -> str:
    """Turn Muse's paragraph-backed line model into importable HTML lists."""
    parts: list[str] = []
    cursor = 0
    matches = list(LINE_P_RE.finditer(fragment))
    index = 0
    while index < len(matches):
        match = matches[index]
        if match.start() < cursor:
            index += 1
            continue
        parts.append(fragment[cursor : match.start()])
        run: list[re.Match[str]] = [match]
        run_end = match.end()
        index += 1
        while index < len(matches) and matches[index].start() == run_end:
            run.append(matches[index])
            run_end = matches[index].end()
            index += 1
        parts.append(render_line_run(run))
        cursor = run_end
    parts.append(fragment[cursor:])
    return "".join(parts)


def render_line_run(run: list[re.Match[str]]) -> str:
    """Render Muse lines as conservative, validator-friendly HTML.

    Notion's importer rejects some valid-looking but structurally invalid nested
    lists (for example, a UL directly inside another UL).  Muse permits a line
    run to begin at indentation level 1+, so flatten the list containers and
    retain indentation with non-breaking spaces instead.
    """
    out: list[str] = []
    open_tag = ""
    open_indent = -1

    for match in run:
        attrs = match.group("attrs")
        kind = match.group("kind").lower()
        body = match.group("body")
        indent_text = attr_value(attrs, "data-line-indent", "0")
        try:
            indent = max(0, min(12, int(indent_text)))
        except ValueError:
            indent = 0

        if kind == "plain":
            if open_tag:
                out.append(f"</{open_tag}>")
                open_tag = ""
                open_indent = -1
            margin = f' style="margin-left:{indent * 2}em"' if indent else ""
            out.append(f"<p{margin}>{body}</p>")
            continue

        tag = "ul" if kind == "bullet" else "ol"
        if open_tag != tag or open_indent != indent:
            if open_tag:
                out.append(f"</{open_tag}>")
            start = ""
            if tag == "ol":
                number = attr_value(attrs, "data-line-number", "1")
                if number.isdigit() and number != "1":
                    start = f' start="{number}"'
            out.append(f"<{tag}{start}>")
            open_tag = tag
            open_indent = indent
        indentation = "&nbsp;" * (indent * 4)
        out.append(f"<li>{indentation}{body}</li>")

    if open_tag:
        out.append(f"</{open_tag}>")
    return "".join(out)


def normalize_equations(fragment: str) -> str:
    def equation(match: re.Match[str]) -> str:
        latex = html.unescape(match.group("latex"))
        return f'<p class="equation"><code>{html.escape(latex)}</code></p>'

    fragment = re.sub(
        r'<div[^>]*\bdata-type=["\']math-equation["\'][^>]*\bdata-latex=["\'](?P<latex>[^"\']*)["\'][^>]*>.*?</div>',
        equation,
        fragment,
        flags=re.IGNORECASE | re.DOTALL,
    )
    return fragment


class Exporter:
    def __init__(self, source: Path, output: Path, download_remote: bool) -> None:
        self.source = source
        self.output = output
        self.download_remote = download_remote
        self.assets = output / "assets"
        self.pages_root = output / "pages"
        self.image_refs = 0
        self.asset_hashes: dict[str, str] = {}
        self.remote_failures: list[dict[str, str]] = []
        self.warnings: list[str] = []

    def save_asset(self, data: bytes, extension: str, prefix: str = "image") -> str:
        digest = hashlib.sha256(data).hexdigest()
        if digest in self.asset_hashes:
            return self.asset_hashes[digest]
        extension = extension.lower() or ".bin"
        filename = f"{prefix}-{digest[:16]}{extension}"
        (self.assets / filename).write_bytes(data)
        self.asset_hashes[digest] = filename
        return filename

    def extract_data_images(self, fragment: str, page_dir: Path) -> str:
        def replace(match: re.Match[str]) -> str:
            self.image_refs += 1
            src = html.unescape(match.group("src"))
            header, separator, encoded = src.partition(",")
            mime_match = re.match(r"data:([^;,]+)", header, re.IGNORECASE)
            if not separator or not mime_match or ";base64" not in header.lower():
                self.warnings.append("Found a non-base64 data image; it was left embedded.")
                return match.group(0)
            try:
                data = base64.b64decode(encoded, validate=True)
            except (ValueError, base64.binascii.Error):
                self.warnings.append("Found an invalid base64 image; it was left embedded.")
                return match.group(0)
            mime = mime_match.group(1).lower()
            extension = MIME_EXTENSIONS.get(mime) or mimetypes.guess_extension(mime) or ".bin"
            filename = self.save_asset(data, extension)
            relative = Path("..", "..", "assets", filename).as_posix()
            return f'{match.group("prefix")}{match.group("quote")}{relative}{match.group("quote")}'

        return DATA_IMAGE_RE.sub(replace, fragment)

    def cover_reference(self, cover: str, page_dir: Path) -> str:
        if not cover:
            return ""
        if cover.startswith("/"):
            local_name = cover.split("?", 1)[0].lstrip("/")
            candidates = [self.source.parent.parent / "public" / local_name, self.source.parent.parent / local_name]
            for candidate in candidates:
                if candidate.is_file():
                    filename = self.save_asset(candidate.read_bytes(), candidate.suffix, "cover")
                    return Path("..", "..", "assets", filename).as_posix()
            self.warnings.append(f"Local cover not found: {cover}")
            return ""
        if cover.startswith(("http://", "https://")) and self.download_remote:
            try:
                request = urllib.request.Request(cover, headers={"User-Agent": "Mozilla/5.0 Muse-Notion-Exporter"})
                with urllib.request.urlopen(request, timeout=30) as response:
                    data = response.read()
                    mime = response.headers.get_content_type()
                extension = MIME_EXTENSIONS.get(mime) or Path(cover.split("?", 1)[0]).suffix or ".jpg"
                filename = self.save_asset(data, extension, "cover")
                return Path("..", "..", "assets", filename).as_posix()
            except Exception as exc:  # network errors vary by platform
                self.remote_failures.append({"url": cover, "error": str(exc)})
        return cover

    def page_metadata(self, page: dict[str, Any], teamspace_name: str) -> dict[str, Any]:
        excluded = {"content", "databaseConfig", "comments", "syncedBlocks"}
        metadata = {key: value for key, value in page.items() if key not in excluded}
        metadata["createdAtISO"] = timestamp(page.get("createdAt"))
        metadata["updatedAtISO"] = timestamp(page.get("updatedAt"))
        metadata["teamspaceName"] = teamspace_name
        return metadata

    def comments_html(self, comments: list[dict[str, Any]]) -> str:
        if not comments:
            return ""
        rows = ["<hr><h2>Comments</h2>"]
        for comment in comments:
            status = "Resolved" if comment.get("resolved") else "Open"
            rows.append(
                f'<blockquote><p><strong>{html.escape(str(comment.get("author", "Unknown")))}</strong> '
                f'· {html.escape(status)} · {html.escape(timestamp(comment.get("timestamp")))}</p>'
                f'<p>{html.escape(str(comment.get("content", "")))}</p></blockquote>'
            )
            for reply in comment.get("replies") or []:
                rows.append(
                    f'<blockquote><p>↳ <strong>{html.escape(str(reply.get("author", "Unknown")))}</strong> '
                    f'· {html.escape(timestamp(reply.get("timestamp")))}</p>'
                    f'<p>{html.escape(str(reply.get("content", "")))}</p></blockquote>'
                )
        return "".join(rows)

    def export_database(self, page: dict[str, Any], page_dir: Path, stem: str) -> str:
        config = page.get("databaseConfig") or {}
        properties = config.get("properties") or []
        records = config.get("records") or []
        if not properties:
            return ""
        csv_path = page_dir / f"{stem} - database.csv"
        with csv_path.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow([prop.get("name") or prop.get("id") or "Property" for prop in properties])
            for record in records:
                values = record.get("values") or {}
                row: list[str] = []
                for prop in properties:
                    value = values.get(prop.get("id"))
                    if isinstance(value, (dict, list)):
                        row.append(json.dumps(value, ensure_ascii=False))
                    elif value is None:
                        row.append("")
                    else:
                        row.append(str(value))
                writer.writerow(row)
        return csv_path.name

    def run(self) -> dict[str, Any]:
        document = json.loads(self.source.read_text(encoding="utf-8"))
        if document.get("schema") != "muse.workspace.v2" or not isinstance(document.get("pages"), list):
            raise ValueError("The input is not a Muse workspace v2 document.")

        self.assets.mkdir(parents=True)
        self.pages_root.mkdir(parents=True)
        teams = {item.get("id"): item for item in document.get("teamspaces") or []}
        used_team_dirs: set[str] = set()
        team_dirs: dict[str | None, Path] = {}
        for team_id, team in teams.items():
            label = safe_name(f'{team.get("icon", "")} {team.get("name", "Teamspace")}'.strip())
            team_dirs[team_id] = unique_path(self.pages_root, label, "", used_team_dirs)
        team_dirs[None] = unique_path(self.pages_root, "General", "", used_team_dirs)
        team_dirs["__trash__"] = unique_path(self.pages_root, "Trash", "", used_team_dirs)
        for directory in team_dirs.values():
            directory.mkdir(parents=True, exist_ok=True)

        used_page_names: dict[Path, set[str]] = {}
        page_entries: list[dict[str, Any]] = []
        database_count = 0
        for page in document["pages"]:
            team = teams.get(page.get("teamspaceId"))
            team_name = str(team.get("name")) if team else "General"
            directory = team_dirs["__trash__"] if page.get("isTrash") else team_dirs.get(page.get("teamspaceId"), team_dirs[None])
            used = used_page_names.setdefault(directory, set())
            display_title = str(page.get("title") or "Untitled")
            icon = str(page.get("icon") or "").strip()
            file_title = safe_name(f"{icon} {display_title}".strip())
            html_path = unique_path(directory, file_title, ".html", used)
            stem = html_path.stem

            body = str(page.get("content") or "")
            body = normalize_muse_lines(body)
            body = normalize_equations(body)
            body = self.extract_data_images(body, directory)
            cover = self.cover_reference(str(page.get("coverImage") or ""), directory)
            cover_html = f'<img class="cover" src="{html.escape(cover, quote=True)}" alt="Cover">' if cover else ""
            comments = self.comments_html(page.get("comments") or [])
            db_file = self.export_database(page, directory, stem)
            if db_file:
                database_count += 1
                body += (
                    '<hr><h2>Database</h2><p>Import the accompanying CSV as a Notion database: '
                    f'<a href="{html.escape(db_file, quote=True)}">{html.escape(db_file)}</a></p>'
                )
            page_html = f"""<!doctype html>
<html lang="{html.escape('vi')}" data-muse-page-id="{html.escape(str(page.get('id', '')), quote=True)}">
<head>
<meta charset="utf-8">
<title>{html.escape(display_title)}</title>
<style>
body {{ max-width: 900px; margin: 32px auto; font: 16px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #252525; }}
.cover {{ display: block; width: 100%; max-height: 340px; object-fit: cover; border-radius: 12px; margin-bottom: 24px; }}
img:not(.cover) {{ max-width: 100%; height: auto; }}
blockquote {{ border-left: 3px solid #aaa; margin-left: 0; padding-left: 16px; color: #555; }}
code {{ background: #f3f3f3; border-radius: 4px; padding: 0.1em 0.3em; }}
.equation {{ text-align: center; }}
</style>
</head>
<body>
{cover_html}
{body}
{comments}
</body>
</html>
"""
            html_path.write_text(page_html, encoding="utf-8")
            metadata_path = html_path.with_suffix(".metadata.json")
            metadata_path.write_text(
                json.dumps(self.page_metadata(page, team_name), ensure_ascii=False, indent=2), encoding="utf-8"
            )
            page_entries.append(
                {
                    "id": page.get("id"),
                    "title": display_title,
                    "icon": icon,
                    "teamspace": team_name,
                    "parentId": page.get("parentId"),
                    "isTrash": bool(page.get("isTrash")),
                    "html": html_path.relative_to(self.output).as_posix(),
                    "databaseCsv": (html_path.parent / db_file).relative_to(self.output).as_posix() if db_file else None,
                }
            )

        manifest = {
            "source": self.source.name,
            "sourceSchema": document.get("schema"),
            "sourceExportedAt": document.get("exportedAt"),
            "notionExportedAt": datetime.now(timezone.utc).isoformat(),
            "pageCount": len(page_entries),
            "databaseCount": database_count,
            "imageReferences": self.image_refs,
            "uniqueLocalAssets": len(self.asset_hashes),
            "teamspaces": document.get("teamspaces") or [],
            "pages": page_entries,
            "remoteDownloadFailures": self.remote_failures,
            "warnings": sorted(set(self.warnings)),
        }
        (self.output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        shutil.copy2(self.source, self.output / "source-workspace.muse")

        index_rows = ["<!doctype html><html><head><meta charset=\"utf-8\"><title>Muse workspace</title></head><body>",
                      "<h1>Muse workspace</h1>",
                      f"<p>{len(page_entries)} pages · {database_count} databases · {self.image_refs} image references</p>"]
        for team_name in sorted({entry["teamspace"] for entry in page_entries}):
            index_rows.append(f"<h2>{html.escape(team_name)}</h2><ul>")
            for entry in [item for item in page_entries if item["teamspace"] == team_name and not item["isTrash"]]:
                index_rows.append(f'<li><a href="{html.escape(entry["html"], quote=True)}">{html.escape(entry["icon"] + " " + entry["title"])}</a></li>')
            index_rows.append("</ul>")
        index_rows.append("</body></html>")
        (self.output / "Workspace index.html").write_text("".join(index_rows), encoding="utf-8")

        readme = """# Muse → Notion import package

Import the generated ZIP into Notion using **Settings → Import → HTML**.

- `pages/` contains one HTML file per Muse page, grouped by teamspace.
- `assets/` contains extracted images and downloaded/local covers.
- `*-database.csv` files can be imported separately as Notion databases.
- `*.metadata.json` and `manifest.json` retain Muse-only metadata that Notion's HTML importer cannot represent.
- `source-workspace.muse` is an untouched copy of the source workspace.

Notion does not provide an import format that can restore every app-specific feature automatically. Page icons,
database views/formulas, comments, lock/verification state, and cover assignment may require manual adjustment after import.
The visible content and images are included in the HTML package.
"""
        (self.output / "README.md").write_text(readme, encoding="utf-8")
        return manifest


def create_zip(output: Path, zip_path: Path) -> None:
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for path in sorted(output.rglob("*")):
            if path.is_file():
                archive.write(path, path.relative_to(output).as_posix())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--download-remote", action="store_true", help="Download remote cover images into the package")
    parser.add_argument("--force", action="store_true", help="Replace an existing generated output directory/ZIP")
    args = parser.parse_args()
    source = args.source.resolve()
    output = args.output.resolve()
    zip_path = output.with_suffix(".zip")
    if not source.is_file():
        parser.error(f"Source does not exist: {source}")
    if output.exists() or zip_path.exists():
        if not args.force:
            parser.error("Output already exists; use --force to replace generated export files")
        if output.exists():
            shutil.rmtree(output)
        if zip_path.exists():
            zip_path.unlink()
    exporter = Exporter(source, output, args.download_remote)
    manifest = exporter.run()
    create_zip(output, zip_path)
    print(json.dumps({
        "output": str(output),
        "zip": str(zip_path),
        "pages": manifest["pageCount"],
        "databases": manifest["databaseCount"],
        "imageReferences": manifest["imageReferences"],
        "uniqueLocalAssets": manifest["uniqueLocalAssets"],
        "remoteDownloadFailures": len(manifest["remoteDownloadFailures"]),
        "warnings": manifest["warnings"],
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
