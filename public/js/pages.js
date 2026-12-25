import { api, state } from './api.js';
import { h, toast, avatar, when, num, empty, fold, field, table, dialog, icon } from './ui.js';
import { prefs } from './consent.js';

export const can = (p) => state.me.permissions.includes(p);
const roleName = (k) => state.me.roles.find((r) => r.key === k)?.name ?? '';
const uuid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

const SHORT = {
  Hierarquia: ['hierarquia', 'Os 21 cargos e quem está em cada um'],
  'Estudo Elite': ['elite', 'Materiais e orientações'],
  Financeiro: ['financeiro', 'Bounty, dinheiro e histórico'],
  Geral: ['geral', 'Ferramentas de administração'],
};

export async function painel(go) {
  const d = await api('/dashboard');
  const { user, level } = state.me;
  const max = Math.max(1, ...d.counts.map((c) => c.count));
  const links = [['/hierarquia', 'Hierarquia', 'hierarchy.view'], ['/estudo-elite', 'Estudo Elite', 'elite.view'], ['/financeiro', 'Financeiro', 'finance.view'], ['/geral', 'Geral', 'members.lookup'], ['/geral', 'Geral', 'elite.edit']]
    .filter(([path, , p], i, all) => can(p) && all.findIndex(([x, , q]) => x === path && can(q)) === i);
  return [
    h('header', { class: 'ident' }, avatar(user, true), h('div', {}, h('h1', {}, user.name),
      h('p', { class: 'muted' }, `${roleName(user.role)}, nível ${level} de ${state.me.roles.length}`))),
    h('div', { class: 'stats' }, [
      ['Membros com cargo', d.total], ['Pessoas no servidor', d.serverTotal],
      ['Cargos ocupados', `${d.counts.filter((c) => c.count).length} de ${d.counts.length}`], ['Seu nível', `${level}º`],
    ].map(([label, value]) => h('div', { class: 'stat' }, h('strong', {}, String(value)), h('span', {}, label)))),
    h('nav', { class: 'shortcuts', 'aria-label': 'Atalhos' }, links.map(([href, label]) => h('a', { class: 'shortcut', href, 'data-link': true },
      h('span', { class: 'chip' }, icon(SHORT[label][0])), h('span', {}, h('strong', {}, label), h('small', {}, SHORT[label][1]))))),
    h('div', { class: 'grid', style: null },
      h('section', { class: 'panel' }, h('h2', {}, 'Comunicados'),
        d.announcements.length ? h('ul', { class: 'plain' }, d.announcements.map((a) => h('li', {}, h('h3', {}, a.title), h('p', { class: 'pre' }, a.body),
          h('div', { class: 'row between' }, h('span', { class: 'muted small' }, `${a.author_name}, ${when(a.created_at)}`),
            can('announcements.edit') && h('button', { class: 'danger', onclick: () => dialog({ title: 'Excluir comunicado?', body: h('p', {}, a.title), confirm: 'Excluir', danger: true,
              onSubmit: async () => { await api(`/announcements/${a.id}`, { method: 'DELETE' }); toast('Comunicado excluído.'); go(); } }) }, 'Excluir')))))
          : empty('Nenhum comunicado', 'Os avisos da liderança aparecem aqui.'),
        can('announcements.edit') && h('button', { class: 'primary', onclick: () => {
          const t = h('input', { required: true, maxlength: 100 }), b = h('textarea', { required: true, maxlength: 1500 });
          dialog({ title: 'Novo comunicado', body: [field('Título', t), field('Mensagem', b)], confirm: 'Publicar',
            onSubmit: async () => { await api('/announcements', { method: 'POST', body: { title: t.value, body: b.value } }); toast('Comunicado publicado.'); go(); } });
        } }, 'Publicar comunicado')),
      h('section', { class: 'panel' }, h('h2', {}, 'Atividades recentes'),
        d.activity.length ? h('ul', { class: 'plain' }, d.activity.map((a) => h('li', {}, h('strong', {}, a.action),
          h('div', { class: 'muted small' }, `${a.actor_name ?? 'Sistema'}, ${when(a.created_at)}. ${a.result}`))))
          : empty('Sem atividades', 'Nada visível para o seu cargo até agora.'))),
    h('section', { class: 'panel' }, h('div', { class: 'row between' }, h('h2', {}, 'Efetivo por cargo'),
      h('p', { class: 'muted' }, `${d.total} com cargo, ${d.serverTotal} no servidor`)),
      h('ul', { class: 'plain bars' }, d.counts.map((c) => h('li', {}, h('span', {}, roleName(c.key)),
        h('progress', { max, value: c.count, 'aria-label': roleName(c.key) }), h('span', {}, String(c.count))))),
      h('p', { class: 'muted small' }, `Atualizado em ${when(d.syncedAt)}`)),
  ];
}

export async function hierarquia() {
  let data = await api('/hierarchy');
  const open = new Set(prefs.get().open ?? []);
  const search = h('input', { type: 'search', placeholder: 'Pesquisar membro', 'aria-label': 'Pesquisar membro' });
  const group = h('select', { 'aria-label': 'Filtrar por categoria' }, h('option', { value: '' }, 'Todas as categorias'),
    [...new Set(state.me.roles.map((r) => r.group))].map((g) => h('option', {}, g)));
  const onlyFilled = h('input', { type: 'checkbox' });
  const list = h('div'), stamp = h('p', { class: 'muted small', role: 'status' });
  function render() {
    const q = fold(search.value.trim());
    let lastGroup = null;
    const out = [];
    let ladder;
    for (const r of state.me.roles) {
      if (group.value && r.group !== group.value) continue;
      const all = data.members.filter((m) => m.roles.includes(r.key));
      const members = q ? all.filter((m) => fold(`${m.name} ${m.username}`).includes(q)) : all;
      if ((q && !members.length) || (onlyFilled.checked && !all.length)) continue;
      if (r.group !== lastGroup) { lastGroup = r.group; out.push(h('h2', { class: 'group' }, r.group), ladder = h('ol', { class: 'ladder' })); }
      const expanded = !!q || open.has(r.key);
      const panel = h('ul', { class: 'people', id: `p-${r.key}`, hidden: !expanded },
        members.length ? members.map((m) => h('li', {}, avatar(m), h('span', {}, h('strong', {}, m.name), h('br'), h('span', { class: 'muted small' }, `@${m.username}, ${r.name}`))))
          : h('li', { class: 'muted' }, 'Ninguém neste cargo.'));
      const btn = h('button', { type: 'button', 'aria-expanded': String(expanded), 'aria-controls': `p-${r.key}`, onclick: () => {
        const now = panel.hidden; panel.hidden = !now; btn.setAttribute('aria-expanded', String(now));
        now ? open.add(r.key) : open.delete(r.key); prefs.set({ open: [...open] });
      } }, h('span', { class: 'lv' }, String(r.level)), h('span', { class: 'nm' }, r.name),
        h('span', { class: 'muted small' }, `${all.length} ${all.length === 1 ? 'membro' : 'membros'}`), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'));
      ladder.append(h('li', { class: 'rung', value: r.level }, btn, panel));
    }
    list.replaceChildren(...(out.length ? out : [empty('Nada encontrado', 'Tente outro nome ou limpe os filtros.')]));
    stamp.textContent = `Dados do Discord de ${when(data.syncedAt)}`;
  }
  for (const el of [search, group, onlyFilled]) el.addEventListener('input', render);
  const refresh = h('button', { onclick: async () => {
    refresh.disabled = true;
    try { data = await api('/hierarchy?atualizar=1'); render(); toast('Hierarquia atualizada.'); } catch (e) { toast(e.message, true); }
    refresh.disabled = false;
  } }, 'Atualizar dados');
  render();
  return [h('h1', {}, 'Hierarquia'), h('div', { class: 'tools' }, search, group, h('label', { class: 'check' }, onlyFilled, 'Só cargos ocupados'), refresh), stamp, list];
}

function materialForm(m, done) {
  const f = {
    subject: h('input', { required: true, maxlength: 60, value: m?.subject ?? '' }),
    title: h('input', { required: true, maxlength: 120, value: m?.title ?? '' }),
    description: h('input', { maxlength: 400, value: m?.description ?? '' }),
    content: h('textarea', { required: true, maxlength: 20000, rows: 8, value: m?.content ?? '' }),
    guidance: h('textarea', { maxlength: 5000, value: m?.guidance ?? '' }),
  };
  for (const k of ['content', 'guidance']) f[k].value = m?.[k] ?? '';
  return dialog({ title: m ? 'Editar material' : 'Novo material', confirm: 'Salvar material',
    body: [field('Assunto', f.subject), field('Título', f.title), field('Descrição', f.description), field('Conteúdo', f.content), field('Orientações', f.guidance)],
    onSubmit: async () => {
      const body = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
      await api(m ? `/elite/${m.id}` : '/elite', { method: m ? 'PUT' : 'POST', body: m ? { ...body, version: m.version } : body });
      toast('Material salvo.'); done();
    } });
}

/** "- item" vira lista, linha solta vira subtítulo. Tudo entra como texto. */
function rich(text) {
  const out = [];
  let list = null;
  for (const line of text.split('\n').map((l) => l.trim())) {
    const item = line.match(/^[-*•]\s+(.*)/);
    if (item) { if (!list) out.push(list = h('ul', {})); list.append(h('li', {}, item[1])); continue; }
    list = null;
    if (line) out.push(line.length <= 30 && !/[.!?]$/.test(line) ? h('h3', {}, line) : h('p', {}, line));
  }
  return h('div', { class: 'rich' }, out);
}

export async function elite(go) {
  const { materials } = await api('/elite');
  const subjects = [...new Set(materials.map((m) => m.subject))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  let current = subjects[0] ?? '';
  const search = h('input', { type: 'search', placeholder: 'Pesquisar em todas as categorias', 'aria-label': 'Pesquisar materiais' });
  const cats = h('div', { class: 'cats', role: 'group', 'aria-label': 'Categorias' });
  const list = h('div');
  function render() {
    const q = fold(search.value.trim());
    cats.replaceChildren(...subjects.map((s) => h('button', { type: 'button', 'aria-pressed': String(!q && s === current),
      onclick: () => { current = s; search.value = ''; render(); cats.querySelector('[aria-pressed=true]').focus(); } }, s)));
    const found = materials.filter((m) => q ? fold(`${m.subject} ${m.title} ${m.description} ${m.content} ${m.guidance}`).includes(q) : m.subject === current);
    list.replaceChildren(...(found.length ? found.map((m) => h('article', { class: 'panel study' },
      h('header', {}, h('p', { class: 'small' }, m.subject), h('h2', {}, m.title), h('p', {}, m.description)),
      rich(m.content), m.guidance && h('aside', {}, rich(m.guidance)),
      h('div', { class: 'row between' }, h('span', { class: 'muted small' }, `Atualizado por ${m.updated_by}, ${when(m.updated_at)}`),
        can('elite.edit') && h('span', { class: 'row' }, h('button', { onclick: () => materialForm(m, go) }, 'Editar'),
          h('button', { class: 'danger', onclick: () => dialog({ title: 'Excluir material?', body: h('p', {}, `"${m.title}" será removido. A exclusão fica registrada nos logs.`), confirm: 'Excluir', danger: true,
            onSubmit: async () => { await api(`/elite/${m.id}`, { method: 'DELETE' }); toast('Material excluído.'); go(); } }) }, 'Excluir')))))
      : [empty(materials.length ? 'Nada encontrado' : 'Nenhum material ainda', materials.length ? 'Tente outra palavra.' : 'Crie o primeiro material de estudo da Elite.')]));
  }
  search.addEventListener('input', render); render();
  return [h('header', { class: 'ident' }, h('div', {}, h('h1', {}, 'Tropa do 7: Elite'), h('p', {}, 'Material de estudo, Rio RP Roblox'))),
    h('div', { class: 'tools' }, search, can('elite.edit') && h('button', { class: 'primary', onclick: () => materialForm(null, go) }, 'Novo material')), cats, list];
}

const financeSummary = (c) => [
  h('div', { class: 'grid' }, h('section', { class: 'panel' }, h('h2', {}, 'Bounty da facção'), h('p', { class: 'figure' }, num(c.bounty))),
    h('section', { class: 'panel' }, h('h2', {}, 'Dinheiro da facção'), h('p', { class: 'figure' }, num(c.money)))),
  h('p', { class: 'muted' }, c.updatedAt ? `Última atualização em ${when(c.updatedAt)} por ${c.updatedBy}.` : 'Nenhum valor foi registrado ainda.'),
];
const financeTable = (items) => items.length ? table('Histórico financeiro', ['Data e hora', 'Responsável', 'Bounty', 'Dinheiro', 'Justificativa'],
  items.map((x) => [when(x.created_at), x.user_name, `${num(x.old_bounty)} para ${num(x.new_bounty)}`, `${num(x.old_money)} para ${num(x.new_money)}`, x.reason]))
  : empty('Sem histórico', 'As alterações de valores aparecem aqui.');

export async function financeiro() {
  const d = await api('/finance');
  return [h('h1', {}, 'Financeiro'), financeSummary(d.current),
    can('finance.edit') && h('p', {}, h('a', { class: 'btn', href: '/geral?aba=financeiro', 'data-link': true }, 'Editar valores na página Geral')),
    h('section', { class: 'panel' }, h('h2', {}, 'Histórico'), financeTable(d.history))];
}

export async function rebaixamentos() {
  const { items } = await api('/history/demotions');
  const label = { concluido: 'Concluído', falhou: 'Falhou', pendente: 'Pendente', nao_confirmado: 'Não confirmado' };
  const search = h('input', { type: 'search', placeholder: 'Pesquisar por membro ou responsável', 'aria-label': 'Pesquisar rebaixamentos' });
  const status = h('select', { 'aria-label': 'Filtrar por resultado' }, h('option', { value: '' }, 'Todos os resultados'), Object.entries(label).map(([k, v]) => h('option', { value: k }, v)));
  const list = h('div');
  function render() {
    const q = fold(search.value.trim());
    const found = items.filter((x) => (!status.value || x.status === status.value) && fold(`${x.target_name} ${x.actor_name}`).includes(q));
    list.replaceChildren(...(found.length ? found.map((x) => h('article', { class: `panel log ${x.status}` },
      h('div', { class: 'row between' }, h('h2', {}, x.target_name), h('span', { class: 'badge' }, label[x.status])),
      h('p', {}, h('strong', {}, x.from_role), ' para ', h('strong', {}, x.to_role)),
      h('p', { class: 'pre' }, x.reason), x.error && h('p', { class: 'alert' }, x.error),
      h('p', { class: 'muted small' }, `Por ${x.actor_name}, ${when(x.created_at)}`)))
      : [empty(items.length ? 'Nada encontrado' : 'Nenhum rebaixamento', items.length ? 'Mude a pesquisa ou o filtro.' : 'Os rebaixamentos feitos pelo site aparecem aqui.')]));
  }
  search.addEventListener('input', render); status.addEventListener('input', render); render();
  return [h('h1', {}, 'Logs de rebaixamento'), h('div', { class: 'tools' }, search, status), list];
}

// ---------- GERAL: cada aba exige a própria permissão ----------
const TABS = [
  ['membros', 'Membros', 'members.lookup'], ['rebaixar', 'Rebaixamento', 'demote'], ['materiais', 'Materiais', 'elite.edit'],
  ['financeiro', 'Financeiro', 'finance.edit'], ['historicos', 'Históricos', 'history.demotions'], ['config', 'Configurações', 'settings.edit'],
];
export const hasGeral = () => TABS.some(([, , p]) => can(p));

export async function geral(go) {
  const tabs = TABS.filter(([, , p]) => can(p));
  const wanted = new URLSearchParams(location.search).get('aba');
  const [id] = tabs.find(([k]) => k === wanted) ?? tabs[0];
  const bar = h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, label]) => h('button', { role: 'tab', 'aria-selected': String(k === id),
    onclick: () => { history.replaceState(null, '', `/geral?aba=${k}`); go(); } }, label)));
  return [h('h1', {}, 'Geral'), bar, h('div', { role: 'tabpanel' }, await VIEWS[id](go))];
}

const VIEWS = {
  async membros() {
    const { members } = await api('/hierarchy');
    const search = h('input', { type: 'search', placeholder: 'Nome ou usuário', 'aria-label': 'Pesquisar membro' });
    const role = h('select', { 'aria-label': 'Filtrar por cargo' }, h('option', { value: '' }, 'Todos os cargos'), state.me.roles.map((r) => h('option', { value: r.key }, r.name)));
    const out = h('div');
    const render = () => {
      const found = members.filter((m) => (!role.value || m.roles.includes(role.value)) && fold(`${m.name} ${m.username}`).includes(fold(search.value)));
      out.replaceChildren(h('p', { class: 'muted', role: 'status' }, `${found.length} de ${members.length} membros com cargo`),
        found.length ? table('Membros', ['Nome', 'Usuário', 'Cargo principal', 'Outros cargos'], found.map((m) => [m.name, `@${m.username}`, roleName(m.role), m.roles.slice(1).map(roleName).join(', ')]))
          : empty('Ninguém encontrado', 'Ajuste a pesquisa ou o filtro.'));
    };
    search.addEventListener('input', render); role.addEventListener('input', render); render();
    return [h('div', { class: 'tools' }, search, role), out];
  },

  async rebaixar(go) {
    const { members } = await api('/demotion/members');
    if (!members.length) return empty('Ninguém para rebaixar', 'Não há membros abaixo do seu nível.');
    members.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const who = h('select', { required: true }, h('option', { value: '' }, 'Selecione o membro'), members.map((m) => h('option', { value: m.id }, `${m.name} (@${m.username}), ${roleName(m.role)}`)));
    const find = h('input', { type: 'search', placeholder: 'Digite para filtrar a lista' });
    find.addEventListener('input', () => { for (const o of who.options) o.hidden = !!o.value && !fold(o.text).includes(fold(find.value)); });
    const current = h('p', { role: 'status' }), next = h('select', { required: true, disabled: true }), reason = h('textarea', { required: true, minlength: 10, maxlength: 500 });
    const submit = h('button', { class: 'primary', type: 'submit', disabled: true }, 'Revisar rebaixamento');
    let target = null;
    who.addEventListener('change', async () => {
      const chosen = who.value;
      target = null; next.disabled = submit.disabled = true; next.replaceChildren(); current.textContent = chosen ? 'Consultando cargo no Discord' : '';
      if (!chosen) return;
      try {
        const d = await api(`/demotion/members/${chosen}`);
        if (who.value !== chosen) return;
        target = d.member;
        current.textContent = `Cargo atual: ${roleName(target.role)}`;
        next.replaceChildren(h('option', { value: '' }, 'Selecione o novo cargo'), ...d.options.map((o) => h('option', { value: o.key }, o.name)));
        next.disabled = submit.disabled = !d.options.length;
        if (!d.options.length) current.textContent += '. Não existe cargo abaixo deste.';
      } catch (e) { current.textContent = e.message; }
    });
    const form = h('form', { class: 'panel', onsubmit: (e) => {
      e.preventDefault();
      const level = (k) => state.me.roles.find((r) => r.key === k).level;
      const removed = target.roles.filter((k) => level(k) < level(next.value)).map(roleName);
      const agree = h('input', { type: 'checkbox', required: true });
      const requestKey = uuid();
      dialog({ title: `Rebaixar ${target.name}?`, confirm: 'Rebaixar', danger: true, body: [
        h('p', {}, `De ${roleName(target.role)} para ${roleName(next.value)}.`),
        h('p', {}, `Cargos que serão removidos: ${removed.join(', ')}.`), h('p', { class: 'pre' }, `Justificativa: ${reason.value}`),
        h('label', { class: 'check' }, agree, 'Conferi os dados e quero alterar os cargos no Discord'),
      ], onSubmit: async () => {
        const r = await api('/demotion', { method: 'POST', body: { targetId: target.id, newRole: next.value, reason: reason.value, confirm: agree.checked, expectedRole: target.role, requestKey } });
        toast(`${r.target} agora é ${r.to}.`); go();
      } });
    } }, field('Filtrar membros', find), field('Membro', who), current, field('Novo cargo', next), field('Justificativa (mínimo de 10 caracteres)', reason), submit);
    return form;
  },

  async materiais(go) {
    const { materials } = await api('/elite');
    return [h('div', { class: 'tools' }, h('button', { class: 'primary', onclick: () => materialForm(null, go) }, 'Novo material'), h('a', { class: 'btn', href: '/estudo-elite', 'data-link': true }, 'Abrir Estudo Elite')),
      materials.length ? table('Materiais', ['Assunto', 'Título', 'Atualizado', 'Ação'], materials.map((m) => [m.subject, m.title, `${m.updated_by}, ${when(m.updated_at)}`, h('button', { onclick: () => materialForm(m, go) }, 'Editar')]))
        : empty('Nenhum material', 'Crie o primeiro material.')];
  },

  async financeiro(go) {
    const { current: c, history: items } = await api('/finance');
    const input = (v) => h('input', { type: 'number', min: 0, step: 1, required: true, inputmode: 'numeric', value: v ?? '' });
    const bounty = input(c.bounty), money = input(c.money), reason = h('textarea', { required: true, minlength: 5, maxlength: 500 });
    return [financeSummary(c), h('form', { class: 'panel', onsubmit: (e) => {
      e.preventDefault();
      dialog({ title: 'Confirmar novos valores', confirm: 'Salvar valores', body: [
        h('p', {}, `Bounty: ${num(c.bounty)} para ${num(Number(bounty.value))}`), h('p', {}, `Dinheiro: ${num(c.money)} para ${num(Number(money.value))}`), h('p', { class: 'pre' }, reason.value)],
        onSubmit: async () => { await api('/finance', { method: 'POST', body: { bounty: Number(bounty.value), money: Number(money.value), reason: reason.value, revision: c.revision } }); toast('Valores atualizados.'); go(); } });
    } }, h('h2', {}, 'Editar valores'), field('Bounty', bounty), field('Dinheiro', money), field('Justificativa', reason), h('button', { class: 'primary' }, 'Revisar alteração')),
      h('section', { class: 'panel' }, h('h2', {}, 'Histórico financeiro'), financeTable(items))];
  },

  async historicos() {
    const out = [];
    const d = await api('/history/demotions');
    const label = { concluido: 'Concluído', falhou: 'Falhou', pendente: 'Pendente', nao_confirmado: 'Não confirmado' };
    out.push(h('section', { class: 'panel' }, h('h2', {}, 'Rebaixamentos'), d.items.length ? table('Rebaixamentos', ['Data e hora', 'Responsável', 'Membro', 'Mudança', 'Justificativa', 'Resultado'],
      d.items.map((x) => [when(x.created_at), x.actor_name, x.target_name, `${x.from_role} para ${x.to_role}`, x.reason, x.error ? `${label[x.status]}: ${x.error}` : label[x.status]]))
      : empty('Nenhum rebaixamento', 'As operações aparecem aqui.')));
    if (can('finance.view')) out.push(h('section', { class: 'panel' }, h('h2', {}, 'Financeiro'), financeTable((await api('/finance')).history)));
    if (can('history.admin')) {
      const a = await api('/history/admin');
      out.push(h('section', { class: 'panel' }, h('h2', {}, 'Administrativo'), a.items.length ? table('Histórico administrativo', ['Data e hora', 'Ação', 'Responsável', 'Afetado', 'Resultado', 'Canal de logs'],
        a.items.map((x) => [when(x.created_at), x.action, x.actor_name ?? 'Sistema', (x.target ?? '').replace(/ \(<@\d+>\)/, ''), x.result, x.delivered ? 'Enviado' : 'Pendente']))
        : empty('Sem registros', 'Nada registrado ainda.')));
    }
    return out;
  },

  async config() {
    const s = await api('/settings');
    const boxes = state.me.roles.filter((r) => !s.alwaysView.includes(r.key)).map((r) => [r.key, h('input', { type: 'checkbox', checked: s.financeViewers.includes(r.key) }), r.name]);
    return h('form', { class: 'panel', onsubmit: (e) => {
      e.preventDefault();
      dialog({ title: 'Salvar quem vê o Financeiro?', body: h('p', {}, 'Os cargos marcados poderão ver valores e histórico, sem editar.'), confirm: 'Salvar',
        onSubmit: async () => { await api('/settings', { method: 'PUT', body: { financeViewers: boxes.filter(([, b]) => b.checked).map(([k]) => k) } }); toast('Configuração salva.'); } });
    } }, h('h2', {}, 'Quem pode ver o Financeiro'), h('p', { class: 'muted' }, 'Dono, 00, 01, 02 e 03 sempre veem e editam.'),
      h('fieldset', {}, h('legend', {}, 'Cargos com acesso somente de leitura'), boxes.map(([, b, name]) => h('label', { class: 'check' }, b, name))), h('button', { class: 'primary' }, 'Salvar configuração'));
  },
};
