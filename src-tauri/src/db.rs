use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PageRecord {
    pub id: String,
    pub title: String,
    pub parent_id: Option<String>,
    pub icon: String,
    pub cover: Option<String>,
    pub is_favorite: bool,
    pub is_verified: bool,
    pub is_locked: bool,
    pub page_type: String,
    pub content: String,
    /// Serialized DatabaseConfig for database pages. Keeping the complete
    /// configuration beside the page makes SQLite the source of truth for
    /// calendar properties, views, and records.
    pub database_config: Option<String>,
    pub metadata_json: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BlockRecord {
    pub id: String,
    pub page_id: String,
    pub block_type: String,
    pub content: String, // JSON string
    pub order_index: f64,
    pub parent_block_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

pub struct DbState {
    pub conn: Mutex<Connection>,
}

impl DbState {
    pub fn new(db_path: PathBuf) -> Result<Self> {
        let conn = Connection::open(db_path)?;
        
        // Initialize SQLite Schema according to architecture_transformation.md Section 5.1
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;

            CREATE TABLE IF NOT EXISTS pages (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                parent_id TEXT,
                icon TEXT NOT NULL DEFAULT '📄',
                cover TEXT,
                is_favorite INTEGER NOT NULL DEFAULT 0,
                is_verified INTEGER NOT NULL DEFAULT 0,
                is_locked INTEGER NOT NULL DEFAULT 0,
                page_type TEXT NOT NULL DEFAULT 'document',
                content TEXT NOT NULL DEFAULT '',
                metadata_json TEXT,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS blocks (
                id TEXT PRIMARY KEY,
                page_id TEXT NOT NULL,
                block_type TEXT NOT NULL,
                content TEXT NOT NULL,
                order_index REAL NOT NULL,
                parent_block_id TEXT,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS database_records (
                id TEXT PRIMARY KEY,
                page_id TEXT NOT NULL,
                values_json TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                action TEXT NOT NULL,
                user_name TEXT NOT NULL,
                target TEXT NOT NULL,
                details TEXT,
                timestamp INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS app_metadata (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_blocks_page_id ON blocks(page_id, order_index);
            CREATE INDEX IF NOT EXISTS idx_pages_parent ON pages(parent_id);
            "
        )?;

        // Migration for workspaces created before database/calendar state was
        // persisted by the native backend.
        let has_database_config = {
            let mut statement = conn.prepare("PRAGMA table_info(pages)")?;
            let columns = statement.query_map([], |row| row.get::<_, String>(1))?;
            let mut found = false;
            for column in columns {
                if column? == "database_config" {
                    found = true;
                    break;
                }
            }
            found
        };
        if !has_database_config {
            conn.execute("ALTER TABLE pages ADD COLUMN database_config TEXT", [])?;
        }
        let has_metadata_json = {
            let mut statement = conn.prepare("PRAGMA table_info(pages)")?;
            let columns = statement.query_map([], |row| row.get::<_, String>(1))?;
            let mut found = false;
            for column in columns {
                if column? == "metadata_json" { found = true; break; }
            }
            found
        };
        if !has_metadata_json {
            conn.execute("ALTER TABLE pages ADD COLUMN metadata_json TEXT", [])?;
        }

        // The public 1.0.0 release starts with an intentionally empty
        // calendar. Run this destructive cleanup once for existing beta data.
        let calendar_was_reset: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM app_metadata WHERE key = 'calendar_events_reset_1_0_0')",
            [],
            |row| row.get(0),
        )?;
        if !calendar_was_reset {
            let configs = {
                let mut statement = conn.prepare(
                    "SELECT id, database_config FROM pages WHERE database_config IS NOT NULL",
                )?;
                let rows = statement.query_map([], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })?;
                let mut values = Vec::new();
                for row in rows {
                    values.push(row?);
                }
                values
            };
            for (page_id, config_json) in configs {
                if let Ok(mut config) = serde_json::from_str::<serde_json::Value>(&config_json) {
                    if let Some(records) = config.get_mut("records") {
                        *records = serde_json::Value::Array(Vec::new());
                        conn.execute(
                            "UPDATE pages SET database_config = ?1 WHERE id = ?2",
                            params![config.to_string(), page_id],
                        )?;
                    }
                }
            }
            conn.execute("DELETE FROM database_records", [])?;
            conn.execute(
                "INSERT INTO app_metadata(key, value) VALUES('calendar_events_reset_1_0_0', '1')",
                [],
            )?;
        }

        Ok(DbState {
            conn: Mutex::new(conn),
        })
    }

    pub fn get_all_pages(&self) -> Result<Vec<PageRecord>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, title, parent_id, icon, cover, is_favorite, is_verified, is_locked, page_type, content, database_config, metadata_json, created_at, updated_at FROM pages ORDER BY updated_at DESC"
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(PageRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                parent_id: row.get(2)?,
                icon: row.get(3)?,
                cover: row.get(4)?,
                is_favorite: row.get::<_, i64>(5)? != 0,
                is_verified: row.get::<_, i64>(6)? != 0,
                is_locked: row.get::<_, i64>(7)? != 0,
                page_type: row.get(8)?,
                content: row.get(9)?,
                database_config: row.get(10)?,
                metadata_json: row.get(11)?,
                created_at: row.get(12)?,
                updated_at: row.get(13)?,
            })
        })?;

        let mut pages = Vec::new();
        for page in rows {
            pages.push(page?);
        }
        Ok(pages)
    }

    pub fn upsert_page(&self, page: &PageRecord) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO pages (id, title, parent_id, icon, cover, is_favorite, is_verified, is_locked, page_type, content, database_config, metadata_json, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                parent_id = excluded.parent_id,
                icon = excluded.icon,
                cover = excluded.cover,
                is_favorite = excluded.is_favorite,
                is_verified = excluded.is_verified,
                is_locked = excluded.is_locked,
                page_type = excluded.page_type,
                content = excluded.content,
                database_config = excluded.database_config,
                metadata_json = excluded.metadata_json,
                updated_at = excluded.updated_at",
            params![
                page.id,
                page.title,
                page.parent_id,
                page.icon,
                page.cover,
                if page.is_favorite { 1 } else { 0 },
                if page.is_verified { 1 } else { 0 },
                if page.is_locked { 1 } else { 0 },
                page.page_type,
                page.content,
                page.database_config,
                page.metadata_json,
                page.created_at,
                page.updated_at
            ],
        )?;
        Ok(())
    }

    pub fn delete_page(&self, id: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM pages WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn upsert_block(&self, block: &BlockRecord) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO blocks (id, page_id, block_type, content, order_index, parent_block_id, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(id) DO UPDATE SET
                block_type = excluded.block_type,
                content = excluded.content,
                order_index = excluded.order_index,
                parent_block_id = excluded.parent_block_id,
                updated_at = excluded.updated_at",
            params![
                block.id,
                block.page_id,
                block.block_type,
                block.content,
                block.order_index,
                block.parent_block_id,
                block.created_at,
                block.updated_at
            ],
        )?;
        Ok(())
    }

    pub fn get_blocks_for_page(&self, page_id: &str) -> Result<Vec<BlockRecord>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, page_id, block_type, content, order_index, parent_block_id, created_at, updated_at
             FROM blocks WHERE page_id = ?1 ORDER BY order_index ASC"
        )?;
        let rows = stmt.query_map(params![page_id], |row| {
            Ok(BlockRecord {
                id: row.get(0)?,
                page_id: row.get(1)?,
                block_type: row.get(2)?,
                content: row.get(3)?,
                order_index: row.get(4)?,
                parent_block_id: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })?;

        let mut blocks = Vec::new();
        for block in rows {
            blocks.push(block?);
        }
        Ok(blocks)
    }
}
