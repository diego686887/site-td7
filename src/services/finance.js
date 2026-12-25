import { transaction } from '../db/index.js';
import { AppError, text, amount } from './errors.js';

export function createFinance(db, audit) {
  const latest = () => db.prepare('SELECT * FROM finance_history ORDER BY id DESC LIMIT 1').get();
  return {
    current() {
      const l = latest();
      return l ? { bounty: l.new_bounty, money: l.new_money, updatedAt: l.created_at, updatedBy: l.user_name, revision: l.id }
        : { bounty: null, money: null, updatedAt: null, updatedBy: null, revision: 0 };
    },
    history: (limit = 100) => db.prepare('SELECT * FROM finance_history ORDER BY id DESC LIMIT ?').all(limit),
    update(actor, body) {
      const bounty = amount(body.bounty, 'Bounty');
      const money = amount(body.money, 'Dinheiro');
      const reason = text(body.reason, 'Justificativa', { min: 5, max: 500 });
      const prev = transaction(db, () => {
        const l = latest();
        if ((l?.id ?? 0) !== body.revision) throw new AppError(409, 'Os valores mudaram desde que você abriu o formulário. Recarregue e confira.');
        const p = { bounty: l?.new_bounty ?? 0, money: l?.new_money ?? 0 };
        if (l && p.bounty === bounty && p.money === money) throw new AppError(400, 'Nenhum valor foi alterado.');
        db.prepare(`INSERT INTO finance_history (old_bounty,new_bounty,old_money,new_money,user_id,user_name,reason,created_at)
          VALUES (?,?,?,?,?,?,?,?)`).run(p.bounty, bounty, p.money, money, actor.id, actor.name, reason, Date.now());
        return p;
      });
      audit.record({ category: 'financeiro', action: 'Alteração financeira', actor, reason,
        before: `Bounty: ${prev.bounty}\nDinheiro: ${prev.money}`, after: `Bounty: ${bounty}\nDinheiro: ${money}` });
      return this.current();
    },
  };
}
