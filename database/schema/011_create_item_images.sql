-- 011 只存重新编码的处理图。position 为空表示上传后尚未回填，绝不公开或进入审核。
CREATE TABLE IF NOT EXISTS item_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id),
  path TEXT NOT NULL UNIQUE,
  content_hash TEXT NOT NULL,
  image BLOB NOT NULL,
  position INTEGER CHECK (position >= 0),
  created_at TEXT NOT NULL,
  UNIQUE(item_id,content_hash),
  UNIQUE(item_id,position)
);
CREATE INDEX IF NOT EXISTS idx_item_images_item ON item_images(item_id,position);
