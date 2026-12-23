-- A calendar and a timeline can be saved too. SQLite cannot change a CHECK, so the table is made again.
CREATE TABLE new_saved_view (
  id         TEXT PRIMARY KEY,
  scope_kind TEXT NOT NULL CHECK (scope_kind IN ('space', 'folder', 'list')),
  scope_id   TEXT NOT NULL,
  layout     TEXT NOT NULL CHECK (layout IN ('list', 'board', 'calendar', 'timeline')),
  name       TEXT,
  config     TEXT NOT NULL,
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
INSERT INTO new_saved_view SELECT * FROM saved_view;
DROP TABLE saved_view;
ALTER TABLE new_saved_view RENAME TO saved_view;
CREATE UNIQUE INDEX saved_view_default ON saved_view (scope_kind, scope_id, layout) WHERE name IS NULL;
