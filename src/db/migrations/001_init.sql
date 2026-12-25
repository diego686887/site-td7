CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, csrf TEXT NOT NULL,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subject TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '', content TEXT NOT NULL, guidance TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL, updated_by TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE finance_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  old_bounty INTEGER NOT NULL, new_bounty INTEGER NOT NULL CHECK (new_bounty >= 0),
  old_money INTEGER NOT NULL, new_money INTEGER NOT NULL CHECK (new_money >= 0),
  user_id TEXT NOT NULL, user_name TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE demotions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, request_key TEXT NOT NULL UNIQUE,
  actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, target_id TEXT NOT NULL, target_name TEXT NOT NULL,
  from_role TEXT NOT NULL, to_role TEXT NOT NULL, removed_roles TEXT NOT NULL, reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pendente','concluido','falhou','nao_confirmado')),
  error TEXT, created_at INTEGER NOT NULL);
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT NOT NULL, action TEXT NOT NULL,
  actor_id TEXT, actor_name TEXT, target TEXT, before TEXT, after TEXT, reason TEXT,
  result TEXT NOT NULL, created_at INTEGER NOT NULL,
  delivered INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL,
  author_name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Históricos são imutáveis: nem a aplicação consegue apagar ou reescrever.
CREATE TRIGGER finance_no_delete BEFORE DELETE ON finance_history BEGIN SELECT RAISE(ABORT,'historico imutavel'); END;
CREATE TRIGGER finance_no_update BEFORE UPDATE ON finance_history BEGIN SELECT RAISE(ABORT,'historico imutavel'); END;
CREATE TRIGGER demotions_no_delete BEFORE DELETE ON demotions BEGIN SELECT RAISE(ABORT,'historico imutavel'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT,'historico imutavel'); END;
