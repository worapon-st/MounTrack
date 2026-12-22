CREATE TABLE space (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX space_order ON space (sort_key, id) WHERE deleted_at IS NULL;

-- One row per changed item. Rows from one action share a change_id, so a bulk
-- edit is undone as one step. before and after hold the item as JSON.
CREATE TABLE activity (
  id         TEXT PRIMARY KEY,
  change_id  TEXT NOT NULL,
  actor      TEXT NOT NULL CHECK (actor IN ('me', 'ai')),
  entity     TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  action     TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'restore')),
  before     TEXT,
  after      TEXT,
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX activity_item ON activity (entity, entity_id, id);
CREATE INDEX activity_change ON activity (change_id);

CREATE TABLE open_tab (
  position  INTEGER PRIMARY KEY,
  kind      TEXT NOT NULL,
  target_id TEXT,
  active    INTEGER NOT NULL
) STRICT;

CREATE TABLE setting (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;
