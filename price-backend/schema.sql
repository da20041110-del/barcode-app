CREATE TABLE IF NOT EXISTS catalog_versions (
 store TEXT NOT NULL,
 revision INTEGER NOT NULL,
 created_at TEXT NOT NULL,
 item_count INTEGER NOT NULL,
 payload TEXT NOT NULL,
 PRIMARY KEY (store, revision)
);
