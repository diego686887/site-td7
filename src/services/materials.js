import { AppError, text } from './errors.js';

export function createMaterials(db, audit) {
  const get = (id) => {
    const m = db.prepare('SELECT * FROM materials WHERE id=?').get(Number(id) || 0);
    if (!m) throw new AppError(404, 'Material não encontrado.');
    return m;
  };
  const clean = (b) => ({
    subject: text(b.subject, 'Assunto', { max: 60 }),
    title: text(b.title, 'Título', { max: 120 }),
    description: text(b.description ?? '', 'Descrição', { min: 0, max: 400 }),
    content: text(b.content, 'Conteúdo', { max: 20000 }),
    guidance: text(b.guidance ?? '', 'Orientações', { min: 0, max: 5000 }),
  });
  const label = (m) => `[${m.subject}] ${m.title}`;
  return {
    list: () => db.prepare('SELECT * FROM materials ORDER BY subject, title').all(),
    create(actor, body) {
      const m = clean(body), now = Date.now();
      const { lastInsertRowid } = db.prepare(`INSERT INTO materials
        (subject,title,description,content,guidance,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)`)
        .run(m.subject, m.title, m.description, m.content, m.guidance, actor.name, actor.name, now, now);
      audit.record({ category: 'material', action: 'Material criado', actor, after: label(m) });
      return get(lastInsertRowid);
    },
    update(actor, id, body) {
      const old = get(id), m = clean(body);
      if (body.version !== old.version) throw new AppError(409, 'Outra pessoa editou este material. Recarregue antes de salvar.');
      db.prepare(`UPDATE materials SET subject=?,title=?,description=?,content=?,guidance=?,updated_by=?,updated_at=?,version=version+1 WHERE id=?`)
        .run(m.subject, m.title, m.description, m.content, m.guidance, actor.name, Date.now(), old.id);
      const changed = Object.keys(m).filter((k) => m[k] !== old[k]).join(', ') || 'nada';
      audit.record({ category: 'material', action: 'Material editado', actor, before: label(old), after: `${label(m)}\nCampos alterados: ${changed}` });
      return get(old.id);
    },
    remove(actor, id) {
      const old = get(id);
      db.prepare('DELETE FROM materials WHERE id=?').run(old.id);
      audit.record({ category: 'material', action: 'Material excluído', actor, before: `${label(old)}\n${old.content.slice(0, 500)}` });
    },
  };
}
