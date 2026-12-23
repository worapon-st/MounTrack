CREATE TABLE doc (
  id         TEXT PRIMARY KEY,
  parent_id  TEXT REFERENCES doc (id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX doc_parent ON doc (parent_id);

-- A doc in Trash hides the docs inside it.
CREATE VIEW live_doc AS
  WITH RECURSIVE shown (id) AS (
    SELECT id FROM doc WHERE parent_id IS NULL AND deleted_at IS NULL
    UNION ALL
    SELECT doc.id FROM doc JOIN shown ON doc.parent_id = shown.id WHERE doc.deleted_at IS NULL)
  SELECT doc.* FROM doc JOIN shown ON shown.id = doc.id;

-- What the [[links]] in a text point to. Written again whenever that text changes.
CREATE TABLE link (
  source_kind TEXT NOT NULL,
  source_id   TEXT NOT NULL,
  target_kind TEXT NOT NULL,
  target_id   TEXT NOT NULL,
  PRIMARY KEY (source_kind, source_id, target_kind, target_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX link_target ON link (target_kind, target_id);

-- Search works on parts of words, for languages that are written without spaces.
-- search_item gives every item a number that a backup keeps.
CREATE TABLE search_item (
  number INTEGER PRIMARY KEY,
  kind   TEXT NOT NULL,
  id     TEXT NOT NULL,
  UNIQUE (kind, id)
) STRICT;
CREATE VIRTUAL TABLE search USING fts5 (title, body, tokenize = 'trigram');

INSERT INTO search_item (kind, id) SELECT 'task', id FROM task;
INSERT INTO search (rowid, title, body)
  SELECT number, title, description FROM search_item JOIN task ON task.id = search_item.id;
