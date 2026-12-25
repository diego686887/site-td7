import { ROLES, roleByKey, recognized } from '../config/roles.js';
import { demotionError } from '../permissions/index.js';
import { AppError, text } from './errors.js';

export function createDemotion(db, discord, audit) {
  const busy = new Set();   // um rebaixamento por membro de cada vez
  const recent = new Map(); // para o bot não duplicar o log de alteração de cargo
  const history = (limit = 100) => db.prepare('SELECT * FROM demotions ORDER BY id DESC LIMIT ?').all(limit);

  async function execute(actorId, { targetId, newRole, reason, confirm, expectedRole, requestKey }) {
    const why = text(reason, 'Justificativa', { min: 10, max: 500 });
    if (confirm !== true) throw new AppError(400, 'Confirme a operação para continuar.');
    if (!/^\d{5,25}$/.test(targetId ?? '')) throw new AppError(400, 'Selecione um membro.');
    const key = text(requestKey, 'Identificador da operação', { min: 8, max: 80 });
    if (!roleByKey.has(newRole)) throw new AppError(400, 'Selecione o novo cargo.');
    if (db.prepare('SELECT 1 FROM demotions WHERE request_key=?').get(key)) throw new AppError(409, 'Esta operação já foi enviada.');
    if (busy.has(targetId)) throw new AppError(409, 'Já existe um rebaixamento em andamento para este membro.');
    busy.add(targetId);
    try {
      // Sempre lê os cargos direto do Discord, sem cache.
      const [actor, target] = await Promise.all([discord.member(actorId, { maxAge: 0 }), discord.member(targetId, { maxAge: 0 })]);
      if (!actor) throw new AppError(403, 'Você não está mais no servidor.');
      if (!target) throw new AppError(404, 'Esse membro não está no servidor.');
      const denied = demotionError({ actorId, actorRoles: actor.roles, targetId, targetRoles: target.roles, newKey: newRole });
      if (denied) {
        audit.record({ category: 'seguranca', action: 'Rebaixamento bloqueado', actor, target: target.name, reason: why, result: denied });
        throw new AppError(403, denied);
      }
      const held = recognized(target.roles), next = roleByKey.get(newRole), from = held[0];
      if (expectedRole !== from.key) throw new AppError(409, `O cargo do membro mudou para ${from.name}. Revise antes de confirmar.`);
      const removed = held.filter((r) => r.rank < next.rank);
      const gone = new Set(removed.map((r) => r.id));
      const roles = [...new Set([...target.roles.filter((id) => !gone.has(id)), next.id])];

      const { lastInsertRowid: id } = db.prepare(`INSERT INTO demotions
        (request_key,actor_id,actor_name,target_id,target_name,from_role,to_role,removed_roles,reason,status,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,'pendente',?)`).run(key, actor.id, actor.name, target.id, target.name,
        from.name, next.name, removed.map((r) => r.name).join(', '), why, Date.now());

      recent.set(targetId, Date.now());
      let failure = null;
      try { await discord.setRoles(targetId, roles, `TD7: ${actor.name}: ${why}`); }
      catch (e) { failure = e; }

      // Só vale o que o Discord mostrar depois.
      discord.invalidate(targetId);
      let after;
      try { after = await discord.member(targetId, { maxAge: 0 }); } catch { after = undefined; }
      const applied = after && after.roles.includes(next.id) && !after.roles.some((r) => gone.has(r));
      const status = applied ? 'concluido' : after === undefined && (!failure || failure.status === 0) ? 'nao_confirmado' : 'falhou';
      const error = applied ? null : failure?.message ?? (status === 'falhou' ? 'O Discord não aplicou a alteração.' : 'Não foi possível ler os cargos depois da alteração.');
      db.prepare('UPDATE demotions SET status=?, error=? WHERE id=?').run(status, error, id);
      audit.record({ category: 'rebaixamento', action: 'Rebaixamento', actor, target: `${target.name} (<@${target.id}>)`,
        before: from.name, after: applied ? next.name : `${next.name} (pretendido)`, reason: why,
        result: applied ? 'Concluído' : status === 'falhou' ? `Falhou: ${error}` : `NÃO CONFIRMADO, confira no Discord: ${error}` });
      if (!applied) throw new AppError(502, status === 'falhou'
        ? `Rebaixamento não realizado. ${error}`
        : `O Discord não confirmou o resultado. Confira os cargos do membro no Discord antes de tentar de novo.`);
      return { target: target.name, from: from.name, to: next.name };
    } finally { busy.delete(targetId); }
  }
  return {
    execute, history,
    wasRecent: (id) => Date.now() - (recent.get(id) ?? 0) < 30_000,
    lowerRoles: (rank) => ROLES.slice(rank + 1),
  };
}
