CREATE TABLE logo_cache (
  symbol TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  blob_key TEXT,
  content_type TEXT,
  source_url TEXT,
  fetched_at INTEGER NOT NULL DEFAULT 0
);
