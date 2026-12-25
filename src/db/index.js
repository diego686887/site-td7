import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function openDb(path, seedPath = null) {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
    // Primeira subida num volume vazio: copia o banco que veio no pacote.
    // Depois disso o volume manda; a cópia nunca sobrescreve dados existentes.
    if (seedPath && !existsSync(path) && existsSync(seedPath)) copyFileSync(seedPath, path);
  }
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;');
  migrate(db);
  return db;
}
export function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
  const dir = join(import.meta.dirname, 'migrations');
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (db.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(name)) continue;
    transaction(db, () => {
      db.exec(readFileSync(join(dir, name), 'utf8'));
      db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(name, Date.now());
    });
  }
}
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const out = fn(); db.exec('COMMIT'); return out; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}
