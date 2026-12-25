// Todo texto entra por textContent: nada vindo do banco ou do Discord vira HTML.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}
const ICONS = {
  painel: 'M3 3h8v8H3zM13 3h8v5h-8zM13 12h8v9h-8zM3 15h8v6H3z',
  hierarquia: 'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4M5 16v-4h14v4',
  elite: 'M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zM12 5v15',
  financeiro: 'M3 6h18v13H3zM3 10h18M16 15h2',
  rebaixamentos: 'M12 4v14M6 13l6 6 6-6',
  geral: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}
export function toast(message, bad = false) {
  const t = h('div', { class: `toast${bad ? ' bad' : ''}`, role: bad ? 'alert' : 'status' }, message);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), bad ? 8000 : 4500);
}
export const avatar = (m, big) => m.avatar
  ? h('img', { class: `ava${big ? ' big' : ''}`, src: m.avatar, alt: '', loading: 'lazy', width: 40, height: 40 })
  : h('span', { class: `ava${big ? ' big' : ''}`, 'aria-hidden': 'true' }, [...m.name][0].toUpperCase());
export const when = (ts) => new Date(ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const num = (n) => n == null ? 'Sem registro' : n.toLocaleString('pt-BR');
export const empty = (title, hint) => h('div', { class: 'empty' }, h('h3', {}, title), h('p', {}, hint));
export const fold = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export const field = (label, control) => h('label', {}, label, control);
export const table = (caption, heads, rows) => h('div', { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': caption },
  h('table', {}, h('caption', { class: 'sr' }, caption),
    h('thead', {}, h('tr', {}, heads.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))))));

/** Diálogo acessível. `onSubmit` que lança erro mantém o diálogo aberto. */
export function dialog({ title, body = [], confirm = 'Salvar', danger = false, onSubmit }) {
  return new Promise((resolve) => {
    const error = h('p', { class: 'alert', role: 'alert', hidden: true });
    const ok = h('button', { type: 'submit', class: danger ? 'danger' : 'primary' }, confirm);
    const d = h('dialog', { 'aria-label': title });
    const form = h('form', { onsubmit: async (e) => {
      e.preventDefault();
      ok.disabled = true; error.hidden = true;
      try { await onSubmit?.(); d.close('ok'); }
      catch (err) { error.textContent = err.message; error.hidden = false; ok.disabled = false; }
    } }, h('h2', {}, title), body, error,
      h('div', { class: 'actions' }, h('button', { type: 'button', onclick: () => d.close() }, 'Cancelar'), ok));
    d.append(form);
    d.addEventListener('close', () => { d.remove(); resolve(d.returnValue === 'ok'); });
    document.body.append(d);
    d.showModal();
  });
}
