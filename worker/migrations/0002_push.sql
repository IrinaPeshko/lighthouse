CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX push_subs_user ON push_subs (user_id);

-- Ключ (пользователь, вид, день) не даёт отправить одно напоминание дважды.
CREATE TABLE push_log (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  local_date TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, local_date)
);

CREATE TABLE push_state (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  ignored INTEGER NOT NULL DEFAULT 0,
  paused INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, kind)
);
