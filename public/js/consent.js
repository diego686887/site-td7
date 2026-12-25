import { h, dialog, toast } from './ui.js';
const KEY = 'td7_consent';
export function consent() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function saveConsent(preferences) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ preferences, at: Date.now() }));
    if (!preferences) localStorage.removeItem('td7_ui');
  } catch { /* navegador sem armazenamento: a escolha vale só nesta visita */ }
  document.querySelector('.consent')?.remove();
}
/** Lembretes de interface, guardados apenas com consentimento. */
export const prefs = {
  get() { try { return consent()?.preferences ? JSON.parse(localStorage.getItem('td7_ui')) ?? {} : {}; } catch { return {}; } },
  set(patch) { try { if (consent()?.preferences) localStorage.setItem('td7_ui', JSON.stringify({ ...this.get(), ...patch })); } catch {} },
};
export function customize() {
  const box = h('input', { type: 'checkbox', checked: !!consent()?.preferences });
  dialog({ title: 'Preferências de cookies', confirm: 'Salvar preferências', body: [
    h('p', {}, 'Essenciais: cookie de sessão e de segurança do login. Sempre ativos.'),
    h('label', { class: 'check' }, box, 'Lembrar minhas escolhas de interface (cargos abertos na hierarquia)'),
    h('p', { class: 'muted small' }, 'Este site não usa cookies de publicidade nem de análise.'),
  ], onSubmit: () => { saveConsent(box.checked); toast('Preferências salvas.'); } });
}
export function banner() {
  if (consent() || document.querySelector('.consent')) return;
  document.body.append(h('section', { class: 'consent', 'aria-label': 'Consentimento de cookies' },
    h('p', {}, 'Usamos cookies essenciais para o login. Com sua permissão, também lembramos escolhas de interface. ',
      h('a', { href: '/cookies', 'data-link': true }, 'Política de Cookies')),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: () => saveConsent(true) }, 'Aceitar todos'),
      h('button', { onclick: () => saveConsent(false) }, 'Rejeitar não essenciais'),
      h('button', { onclick: customize }, 'Personalizar'))));
}
