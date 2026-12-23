-- ended_at is null while the timer runs. Only one can run at a time.
CREATE TABLE time_entry (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at   TEXT CHECK (ended_at >= started_at),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX time_entry_task ON time_entry (task_id);
CREATE INDEX time_entry_started ON time_entry (started_at);
CREATE UNIQUE INDEX time_entry_running ON time_entry (ended_at IS NULL) WHERE ended_at IS NULL AND deleted_at IS NULL;
