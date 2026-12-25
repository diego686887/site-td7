import { api, state } from './api.js';
import { h, icon, avatar, empty, toast } from './ui.js';
import { banner, customize } from './consent.js';
import { LEGAL } from './legal.js';
import * as P from './pages.js';

const PAGES = {
  '/painel': ['Dashboard', 'painel', P.painel, () => P.can('dashboard.view')],
  '/hierarquia': ['Hierarquia', 'hierarquia', P.hierarquia, () => P.can('hierarchy.view')],
  '/estudo-elite': ['Estudo Elite', 'elite', P.elite, () => P.can('elite.view')],
  '/financeiro': ['Financeiro', 'financeiro', P.financeiro, () => P.can('finance.view')],
  '/rebaixamentos': ['Rebaixamentos', 'rebaixamentos', P.rebaixamentos, () => P.can('history.demotions')],
  '/geral': ['Geral', 'geral', P.geral, () => P.hasGeral()],
};
const ERRORS = {
  fora: 'Sua conta não está no servidor da TROPA DO 7. Entre pelo convite oficial e tente de novo.',
  'sem-cargo': 'Você está no servidor, mas ainda não tem um cargo da hierarquia. Fale com a liderança.',
  estado: 'O pedido de login expirou ou não é válido. Clique em entrar novamente.',
  cancelado: 'A autorização no Discord foi cancelada.',
  discord: 'Não foi possível falar com o Discord. Tente novamente em instantes.',
  expirada: 'Sua sessão terminou. Entre novamente.',
};
const app = document.getElementById('app');

function footer() {
  return h('footer', {}, h('strong', {}, 'TROPA DO 7 (TD7)'),
    h('nav', { 'aria-label': 'Rodapé' },
      [['/privacidade', 'Política de Privacidade'], ['/termos', 'Termos de Uso'], ['/cookies', 'Política de Cookies']].map(([href, t]) => h('a', { href, 'data-link': true }, t)),
      h('a', { href: '/preferencias-cookies', onclick: (e) => { e.preventDefault(); customize(); } }, 'Preferências de Cookies'),
      h('a', { href: state.invite, rel: 'noreferrer', target: '_blank' }, 'Convite oficial do Discord')),
    h('p', {}, `© ${new Date().getFullYear()} TROPA DO 7. Comunidade de jogadores do Rio 2, sem vínculo oficial com Roblox ou Discord. Área interna restrita a membros.`));
}

function gate() {
  const code = new URLSearchParams(location.search).get('erro');
  const ns = 'http://www.w3.org/2000/svg';
  const seven = document.createElementNS(ns, 'svg');
  seven.setAttribute('viewBox', '0 0 100 120'); seven.setAttribute('class', 'seven'); seven.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path'); path.setAttribute('d', 'M2 0h98L55 120H22L64 24H2z'); seven.append(path);
  return [h('main', { id: 'main', class: 'gate', tabindex: '-1' }, seven, h('h1', {}, 'Tropa do 7'),
    ERRORS[code] && h('p', { class: 'alert', role: 'alert' }, ERRORS[code]),
    h('p', {}, 'Área dos membros. O acesso segue seu cargo no servidor oficial.'),
    h('a', { class: 'btn primary', href: '/auth/login' }, 'Entrar com Discord')), footer()];
}

function shell(path, main) {
  const links = state.me ? Object.entries(PAGES).filter(([, p]) => p[3]()) : [];
  const side = h('nav', { class: 'side', id: 'side', 'aria-label': 'Principal' },
    h('div', { class: 'brand' }, h('img', { src: '/logo.png', alt: '' }), 'TD7'),
    links.map(([href, [label, ic]]) => h('a', { class: 'nav', href, 'data-link': true, 'aria-current': href === path && 'page' }, icon(ic), label)),
    h('div', { class: 'who' }, avatar(state.me.user), h('div', {}, h('strong', {}, state.me.user.name),
      h('span', { class: 'muted small' }, state.me.roles.find((r) => r.key === state.me.user.role).name))),
    h('button', { onclick: async () => {
      try { await api('/logout', { method: 'POST' }); state.me = null; location.assign('/'); } catch (e) { toast(e.message, true); }
    } }, 'Sair'));
  const menu = h('button', { 'aria-expanded': 'false', 'aria-controls': 'side', onclick: () => {
    const open = side.classList.toggle('open'); menu.setAttribute('aria-expanded', String(open));
    if (open) side.querySelector('a,button').focus();
  } }, 'Menu');
  side.addEventListener('keydown', (e) => { if (e.key === 'Escape') { side.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.focus(); } });
  return h('div', { class: 'shell' }, side, h('div', { class: 'col' },
    h('header', { class: 'top' }, h('div', { class: 'brand' }, h('img', { src: '/logo.png', alt: '' }), 'TD7'), menu), main, footer()));
}

let turn = 0;
let lastPath = null;
/** Anima só quando a página muda, não a cada salvamento. */
function animateIn(main) {
  main.classList.add('enter');
  [...main.children].forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
  main.querySelectorAll('.rung').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 20)));
  countUp(main);
  setTimeout(() => main.classList.remove('enter'), 1600);
}
function countUp(main) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  main.querySelectorAll('.figure').forEach((el) => {
    const final = el.textContent, target = Number(final.replace(/\./g, ''));
    if (!Number.isFinite(target) || !target) return;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / 900));
      el.textContent = t === 1 ? final : Math.round(target * (1 - (1 - t) ** 3)).toLocaleString('pt-BR');
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
async function go({ focus = false } = {}) {
  const mine = ++turn, path = location.pathname;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  const legal = LEGAL[path];
  const page = PAGES[path];
  const title = legal ? '' : page?.[0];
  document.title = title ? `${title} | TD7` : 'TROPA DO 7';
  if (!state.me) {
    if (legal) app.replaceChildren(h('main', { id: 'main', tabindex: '-1' }, h('p', {}, h('a', { href: '/', 'data-link': true }, 'Voltar ao início')), legal()), footer());
    else app.replaceChildren(...gate());
  } else {
    const main = h('main', { id: 'main', tabindex: '-1' }, h('p', { class: 'loading', role: 'status' }, 'Carregando'));
    app.replaceChildren(shell(path, main));
    let content;
    if (legal) content = legal();
    else if (!page) content = empty('Página não encontrada', 'Use o menu para continuar.');
    else if (!page[3]()) content = [h('h1', {}, 'Acesso restrito'), h('p', {}, 'Seu cargo não tem acesso a esta página.')];
    else {
      try { content = await page[2](go); }
      catch (e) { content = [h('h1', {}, page[0]), h('p', { class: 'alert', role: 'alert' }, e.message), h('button', { onclick: () => go() }, 'Tentar de novo')]; }
    }
    if (mine !== turn) return;
    main.replaceChildren(...[content].flat(Infinity).filter(Boolean));
    if (path !== lastPath) animateIn(main);
    lastPath = path;
    if (focus) main.focus();
  }
  banner();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.metaKey || e.ctrlKey || e.button) return;
  e.preventDefault();
  history.pushState(null, '', a.getAttribute('href'));
  scrollTo(0, 0);
  go({ focus: true });
});
addEventListener('popstate', () => go({ focus: true }));

try {
  const d = await api('/me');
  state.me = d; state.csrf = d.csrf;
  if (location.pathname === '/') history.replaceState(null, '', '/painel');
} catch (e) {
  if (e.status !== 401) toast(e.message, true);
  if (!LEGAL[location.pathname] && location.pathname !== '/') history.replaceState(null, '', '/');
}
go();
