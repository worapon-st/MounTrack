-- The blocked task waits for the blocker. The service keeps out circles.
CREATE TABLE dependency (
  blocked_id TEXT NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  blocker_id TEXT NOT NULL REFERENCES task (id) ON DELETE CASCADE,
  PRIMARY KEY (blocked_id, blocker_id),
  CHECK (blocked_id != blocker_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX dependency_blocker ON dependency (blocker_id);
