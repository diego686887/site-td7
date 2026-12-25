import { randomBytes, createHash } from 'node:crypto';
export const token = (n = 32) => randomBytes(n).toString('base64url');
const hash = (v) => createHash('sha256').update(v).digest('hex');
export const SESSION_MS = 8 * 60 * 60 * 1000;

export function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
export function createSessions(db) {
  return {
    create(userId) {
      db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());
      const id = token();
      db.prepare('INSERT INTO sessions VALUES (?,?,?,?,?)').run(hash(id), userId, token(), Date.now(), Date.now() + SESSION_MS);
      return id;
    },
    get(id) {
      if (!id) return null;
      const s = db.prepare('SELECT * FROM sessions WHERE id_hash=?').get(hash(id));
      return s && s.expires_at > Date.now() ? s : null;
    },
    destroy(id) { if (id) db.prepare('DELETE FROM sessions WHERE id_hash=?').run(hash(id)); },
  };
}
