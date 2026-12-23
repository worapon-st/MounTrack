CREATE TABLE folder (
  id          TEXT PRIMARY KEY,
  space_id    TEXT NOT NULL REFERENCES space (id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  summary     TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  status      TEXT CHECK (status IN ('notStarted', 'active', 'done', 'cancelled')),
  priority    TEXT NOT NULL DEFAULT 'none' CHECK (priority IN ('urgent', 'high', 'normal', 'low', 'none')),
  start_date  TEXT,
  due_date    TEXT,
  sort_key    TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
) STRICT;
CREATE INDEX folder_space ON folder (space_id);

CREATE TABLE list (
  id          TEXT PRIMARY KEY,
  space_id    TEXT NOT NULL REFERENCES space (id) ON DELETE CASCADE,
  folder_id   TEXT REFERENCES folder (id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  summary     TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  status      TEXT CHECK (status IN ('notStarted', 'active', 'done', 'cancelled')),
  priority    TEXT NOT NULL DEFAULT 'none' CHECK (priority IN ('urgent', 'high', 'normal', 'low', 'none')),
  start_date  TEXT,
  due_date    TEXT,
  sort_key    TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
) STRICT;
CREATE INDEX list_space ON list (space_id);
CREATE INDEX list_folder ON list (folder_id);

-- A row with a list_id belongs to that List alone and replaces the Space's set.
CREATE TABLE status (
  id         TEXT PRIMARY KEY,
  space_id   TEXT NOT NULL REFERENCES space (id) ON DELETE CASCADE,
  list_id    TEXT REFERENCES list (id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  category   TEXT NOT NULL CHECK (category IN ('notStarted', 'active', 'done', 'cancelled')),
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX status_space ON status (space_id);
CREATE INDEX status_list ON status (list_id);

-- due_time is the time on my clock, so it moves with me and never with a time zone.
CREATE TABLE task (
  id               TEXT PRIMARY KEY,
  list_id          TEXT NOT NULL REFERENCES list (id) ON DELETE CASCADE,
  parent_id        TEXT REFERENCES task (id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  description      TEXT NOT NULL DEFAULT '',
  status_id        TEXT NOT NULL REFERENCES status (id),
  priority         TEXT NOT NULL DEFAULT 'none' CHECK (priority IN ('urgent', 'high', 'normal', 'low', 'none')),
  start_date       TEXT,
  due_date         TEXT,
  due_time         TEXT,
  estimate_minutes INTEGER,
  sort_key         TEXT NOT NULL,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  deleted_at       TEXT
) STRICT;
CREATE INDEX task_list ON task (list_id);
CREATE INDEX task_parent ON task (parent_id);
CREATE INDEX task_status ON task (status_id);
CREATE INDEX task_order ON task (sort_key);

CREATE TABLE checklist_item (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  done       INTEGER NOT NULL DEFAULT 0,
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX checklist_task ON checklist_item (task_id);

CREATE TABLE tag (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE UNIQUE INDEX tag_name ON tag (name COLLATE NOCASE) WHERE deleted_at IS NULL;

-- One tag list for tasks, folders and lists now, and docs and messages later.
CREATE TABLE item_tag (
  item_kind TEXT NOT NULL,
  item_id   TEXT NOT NULL,
  tag_id    TEXT NOT NULL REFERENCES tag (id) ON DELETE CASCADE,
  PRIMARY KEY (item_kind, item_id, tag_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_tag_tag ON item_tag (tag_id);

CREATE TABLE custom_field (
  id         TEXT PRIMARY KEY,
  space_id   TEXT NOT NULL REFERENCES space (id) ON DELETE CASCADE,
  list_id    TEXT REFERENCES list (id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL CHECK (type IN ('text', 'number', 'select', 'multiSelect', 'date', 'checkbox', 'url')),
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX field_space ON custom_field (space_id);

CREATE TABLE field_option (
  id         TEXT PRIMARY KEY,
  field_id   TEXT NOT NULL REFERENCES custom_field (id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX option_field ON field_option (field_id);

CREATE TABLE field_value (
  task_id        TEXT NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  field_id       TEXT NOT NULL REFERENCES custom_field (id) ON DELETE CASCADE,
  text_value     TEXT,
  number_value   REAL,
  date_value     TEXT,
  checkbox_value INTEGER,
  PRIMARY KEY (task_id, field_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX value_field ON field_value (field_id);

-- The chosen options of a select (one row) or multi-select (any number).
CREATE TABLE field_choice (
  task_id   TEXT NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  field_id  TEXT NOT NULL REFERENCES custom_field (id) ON DELETE CASCADE,
  option_id TEXT NOT NULL REFERENCES field_option (id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, field_id, option_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX choice_option ON field_choice (option_id);
CREATE INDEX choice_field ON field_choice (field_id);

CREATE TABLE resource (
  id         TEXT PRIMARY KEY,
  item_kind  TEXT NOT NULL CHECK (item_kind IN ('folder', 'list')),
  item_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  url        TEXT NOT NULL,
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;

-- The view every place starts with has no name. config is JSON that only the UI reads.
CREATE TABLE saved_view (
  id         TEXT PRIMARY KEY,
  scope_kind TEXT NOT NULL CHECK (scope_kind IN ('space', 'folder', 'list')),
  scope_id   TEXT NOT NULL,
  layout     TEXT NOT NULL CHECK (layout IN ('list', 'board')),
  name       TEXT,
  config     TEXT NOT NULL,
  sort_key   TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE UNIQUE INDEX saved_view_default ON saved_view (scope_kind, scope_id, layout) WHERE name IS NULL;

CREATE TABLE favourite (
  position  INTEGER PRIMARY KEY,
  kind      TEXT NOT NULL,
  target_id TEXT NOT NULL
) STRICT;

-- Something in Trash hides everything inside it. These say what still shows.
CREATE VIEW live_folder AS
  SELECT folder.* FROM folder JOIN space ON space.id = folder.space_id
  WHERE folder.deleted_at IS NULL AND space.deleted_at IS NULL;
CREATE VIEW live_list AS
  SELECT list.* FROM list JOIN space ON space.id = list.space_id LEFT JOIN folder ON folder.id = list.folder_id
  WHERE list.deleted_at IS NULL AND space.deleted_at IS NULL AND folder.deleted_at IS NULL;
CREATE VIEW live_task AS
  SELECT task.* FROM task JOIN live_list ON live_list.id = task.list_id LEFT JOIN task AS parent ON parent.id = task.parent_id
  WHERE task.deleted_at IS NULL AND parent.deleted_at IS NULL;

-- The log learns to undo. seq is the true order: a clock can be set back.
-- reverts names the change this one took back.
CREATE TABLE activity_next (
  seq        INTEGER PRIMARY KEY,
  id         TEXT NOT NULL UNIQUE,
  change_id  TEXT NOT NULL,
  mode       TEXT NOT NULL DEFAULT 'do' CHECK (mode IN ('do', 'undo', 'redo')),
  reverts    TEXT,
  actor      TEXT NOT NULL CHECK (actor IN ('me', 'ai')),
  entity     TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  action     TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'restore', 'purge')),
  before     TEXT,
  after      TEXT,
  created_at TEXT NOT NULL
) STRICT;
INSERT INTO activity_next (id, change_id, actor, entity, entity_id, action, before, after, created_at)
  SELECT id, change_id, actor, entity, entity_id, action, before, after, created_at FROM activity ORDER BY id;
DROP TABLE activity;
ALTER TABLE activity_next RENAME TO activity;
CREATE INDEX activity_item ON activity (entity, entity_id, seq);
CREATE INDEX activity_change ON activity (change_id);
CREATE INDEX activity_reverts ON activity (reverts) WHERE reverts IS NOT NULL;
