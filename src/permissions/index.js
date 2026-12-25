import { ROLES, recognized } from '../config/roles.js';

const top = (n) => ROLES.slice(0, n).map((r) => r.key);
export const COMMAND = top(5);                 // Dono, 00, 01, 02, 03
export const DEMOTERS = top(10);               // Dono … Gerente
export const ELITE_STUDY = [...COMMAND, 'resp_elite', 'sub_resp_elite', 'elite'];
const EVERYONE = ROLES.map((r) => r.key);

/** Quem pode o quê. Um cargo da lista basta (um membro pode ter vários). */
export const PERMISSIONS = Object.freeze({
  'dashboard.view': EVERYONE,
  'hierarchy.view': EVERYONE,
  'elite.view': ELITE_STUDY,
  'elite.edit': ELITE_STUDY,
  'finance.view': COMMAND,          // ampliável em Configurações
  'finance.edit': COMMAND,
  'demote': DEMOTERS,
  'members.lookup': DEMOTERS,
  'history.demotions': DEMOTERS,
  'history.admin': COMMAND,
  'announcements.edit': COMMAND,
  'settings.edit': COMMAND,
});

export function permissionsFor(roleIds, financeViewers = []) {
  const held = recognized(roleIds).map((r) => r.key);
  const out = Object.entries(PERMISSIONS)
    .filter(([, keys]) => held.some((k) => keys.includes(k))).map(([p]) => p);
  if (!out.includes('finance.view') && held.some((k) => financeViewers.includes(k))) out.push('finance.view');
  return out;
}

/** Regras de rebaixamento. Devolve uma mensagem de erro ou null. */
export function demotionError({ actorId, actorRoles, targetId, targetRoles, newKey }) {
  const actor = recognized(actorRoles);
  const target = recognized(targetRoles);
  if (!actor.some((r) => DEMOTERS.includes(r.key))) return 'Seu cargo não permite rebaixar membros.';
  if (actorId === targetId) return 'Você não pode rebaixar a si mesmo.';
  if (!target.length) return 'Este membro não tem nenhum cargo da hierarquia.';
  if (target[0].rank < actor[0].rank) return 'Este membro está acima de você na hierarquia.';
  if (target[0].rank === actor[0].rank) return 'Este membro está no mesmo nível que você.';
  if (newKey !== undefined) {
    const next = ROLES.findIndex((r) => r.key === newKey);
    if (next < 0) return 'Cargo de destino desconhecido.';
    if (next <= target[0].rank) return 'O novo cargo precisa ser inferior ao cargo atual do membro.';
  }
  return null;
}
