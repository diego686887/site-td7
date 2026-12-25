const clip = (v, n = 900) => { const s = String(v ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };

export function createAudit(db, discord, env) {
  let flushing = null;
  async function send(row) {
    const fields = [
      ['Responsável', row.actor_id ? `${row.actor_name} (<@${row.actor_id}>)` : row.actor_name || 'Sistema'],
      ['Afetado', row.target], ['Antes', row.before], ['Depois', row.after],
      ['Justificativa', row.reason], ['Resultado', row.result],
    ].filter(([, v]) => v).map(([name, v]) => ({ name, value: clip(v), inline: false }));
    await discord.call('POST', `/channels/${env.logChannelId}/messages`, { body: {
      embeds: [{ title: clip(row.action, 250), color: 0x8b3dff, fields,
        timestamp: new Date(row.created_at).toISOString(), footer: { text: `TD7, registro #${row.id}` } }],
      allowed_mentions: { parse: [] },
    } });
  }
  function flush() {
    return (flushing ??= (async () => {
      const rows = db.prepare('SELECT * FROM audit_log WHERE delivered=0 AND attempts<20 ORDER BY id LIMIT 20').all();
      for (const row of rows) {
        try { await send(row); db.prepare('UPDATE audit_log SET delivered=1 WHERE id=?').run(row.id); }
        catch (e) {
          db.prepare('UPDATE audit_log SET attempts=attempts+1 WHERE id=?').run(row.id);
          console.error(`[log] registro #${row.id} não enviado ao Discord: ${e.message}`);
          break;
        }
      }
    })().finally(() => { flushing = null; }));
  }
  return {
    flush,
    /** Grava no banco primeiro; o envio ao canal é repetido até dar certo. */
    record({ category, action, actor, target, before, after, reason, result = 'Concluído' }) {
      const j = (v) => v == null ? null : typeof v === 'string' ? v : JSON.stringify(v);
      db.prepare(`INSERT INTO audit_log (category,action,actor_id,actor_name,target,before,after,reason,result,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).run(category, action, actor?.id ?? null, actor?.name ?? null,
        target ?? null, j(before), j(after), reason ?? null, result, Date.now());
      flush().catch(() => {});
    },
  };
}
