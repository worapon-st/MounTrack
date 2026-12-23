-- Notes to self. A note can become a task and be added to a doc, and keeps a link to both.
CREATE TABLE message (
  id         TEXT PRIMARY KEY,
  body       TEXT NOT NULL,
  task_id    TEXT REFERENCES task (id) ON DELETE SET NULL,
  doc_id     TEXT REFERENCES doc (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX message_created ON message (created_at, id);
CREATE INDEX message_task ON message (task_id) WHERE task_id IS NOT NULL;
CREATE INDEX message_doc ON message (doc_id) WHERE doc_id IS NOT NULL;

CREATE VIEW live_message AS SELECT * FROM message WHERE deleted_at IS NULL;
