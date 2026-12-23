-- rule is JSON. date is the day of the rule that the task stands for, which stays
-- when its due date is moved. next_id is the task that finishing this one made.
CREATE TABLE recurrence (
  task_id TEXT PRIMARY KEY REFERENCES task (id) ON DELETE CASCADE,
  rule    TEXT NOT NULL,
  date    TEXT NOT NULL,
  next_id TEXT REFERENCES task (id) ON DELETE SET NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX recurrence_next ON recurrence (next_id);
