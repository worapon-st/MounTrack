-- What I ask the agent, what it did, and what it suggests. Nothing here changes my tasks and docs:
-- a suggestion does that when I approve it. API keys are in the keychain of the system, never here.
CREATE TABLE ai_conversation (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  -- What it may read, as JSON.
  scope      TEXT NOT NULL,
  -- Without tools, for a model that cannot use them.
  plain      INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;

-- One request. It keeps where it runs, so a change in Settings never moves it to another place.
CREATE TABLE agent_run (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_conversation (id) ON DELETE CASCADE,
  state           TEXT NOT NULL CHECK (state IN ('queued', 'running', 'paused', 'stopped', 'failed', 'done')),
  -- Why it stopped or failed, for a person to read.
  problem         TEXT,
  -- The model cannot use tools.
  no_tools        INTEGER NOT NULL DEFAULT 0,
  place           TEXT NOT NULL CHECK (place IN ('local', 'cloud')),
  api             TEXT NOT NULL,
  url             TEXT NOT NULL,
  model           TEXT NOT NULL,
  scope           TEXT NOT NULL,
  plain           INTEGER NOT NULL,
  -- The item that was open, and the tasks that were selected, as JSON.
  here            TEXT,
  selection       TEXT NOT NULL,
  -- How it began, exactly as it was sent. Going on later must repeat that.
  opening         TEXT,
  max_steps       INTEGER NOT NULL,
  max_ms          INTEGER NOT NULL,
  worked_ms       INTEGER NOT NULL DEFAULT 0,
  running_since   TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
) STRICT;
CREATE INDEX agent_run_conversation ON agent_run (conversation_id, created_at);
CREATE INDEX agent_run_open ON agent_run (state) WHERE state IN ('queued', 'running', 'paused');

CREATE TABLE ai_message (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_conversation (id) ON DELETE CASCADE,
  run_id          TEXT NOT NULL REFERENCES agent_run (id) ON DELETE CASCADE,
  author          TEXT NOT NULL CHECK (author IN ('me', 'ai')),
  body            TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  UNIQUE (run_id, author)
) STRICT;
CREATE INDEX ai_message_conversation ON ai_message (conversation_id, created_at);

-- Either an answer of the model as it came, or one use of a tool.
CREATE TABLE agent_step (
  id         TEXT PRIMARY KEY,
  run_id     TEXT NOT NULL REFERENCES agent_run (id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  reply      TEXT,
  call_id    TEXT,
  tool       TEXT,
  -- What it is about, for a person to read. What was asked for is in the reply.
  about      TEXT,
  output     TEXT,
  failed     INTEGER NOT NULL DEFAULT 0,
  -- What it read, with the version of each, as JSON.
  items      TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  UNIQUE (run_id, position)
) STRICT;

-- A change that waits for me. action is what Approve does, and nothing else is.
CREATE TABLE suggestion (
  id         TEXT PRIMARY KEY,
  run_id     TEXT NOT NULL REFERENCES agent_run (id) ON DELETE CASCADE,
  step_id    TEXT NOT NULL REFERENCES agent_step (id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  reason     TEXT NOT NULL,
  action     TEXT NOT NULL,
  -- The item it changes, and the versions of it that the change still fits.
  item_kind  TEXT,
  item_id    TEXT,
  versions   TEXT NOT NULL DEFAULT '[]',
  state      TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
) STRICT;
CREATE INDEX suggestion_run ON suggestion (run_id);
CREATE INDEX suggestion_waiting ON suggestion (state) WHERE state = 'waiting';
