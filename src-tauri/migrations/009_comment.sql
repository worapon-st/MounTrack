-- Comments on tasks. What changed on a task is in the activity log already.
CREATE TABLE comment (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX comment_task ON comment (task_id);

CREATE VIEW live_comment AS
  SELECT * FROM comment WHERE deleted_at IS NULL AND task_id IN (SELECT id FROM live_task);
