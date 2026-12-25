import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './harness.js';
import { id } from './fake-discord.js';
import { ROLES } from '../src/config/roles.js';
import { PERMISSIONS, permissionsFor } from '../src/permissions/index.js';

const tick = () => new Promise((r) => setTimeout(r, 120));
let t;
test.beforeEach(async () => { t = await start(); });
test.afterEach(() => t.stop());

const demo = (over) => ({ targetId: '100012', newRole: 'vapor', reason: 'Inatividade sem aviso', confirm: true, expectedRole: 'recrutador', requestKey: `key-${Math.random()}`, ...over });

test('21 cargos, ordem oficial e IDs únicos', () => {
  assert.equal(ROLES.length, 21);
  assert.equal(new Set(ROLES.map((r) => r.id)).size, 21);
  assert.deepEqual(ROLES.map((r) => r.name), ['Dono','00','01','02','03','Braço Direito','Braço Esquerdo','Gerente Geral','Aux Gerente','Gerente','Teste Gerente','Responsável REC','Aux REC','Recrutador','Recrutador Teste','Responsável Elite','Sub Responsável Elite','Elite','Fogueteiro','Vapor','Cria']);
});

test('matriz de permissões em todos os cargos', () => {
  const who = (p) => ROLES.filter((r) => permissionsFor([r.id]).includes(p)).map((r) => r.name);
  assert.deepEqual(who('elite.view'), ['Dono','00','01','02','03','Responsável Elite','Sub Responsável Elite','Elite']);
  assert.deepEqual(who('finance.edit'), ['Dono','00','01','02','03']);
  assert.deepEqual(who('demote'), ROLES.slice(0, 10).map((r) => r.name));
  assert.equal(who('dashboard.view').length, 21);
  assert.ok(Object.keys(PERMISSIONS).length);
});

test('login, sessão protegida e logout', async () => {
  const u = await t.login('100001');
  assert.equal(u.location, '/painel');
  assert.match(u.raw, /HttpOnly/); assert.match(u.raw, /SameSite=Lax/);
  assert.equal(u.me.user.role, 'dono');
  assert.equal((await u.req('POST', '/logout')).status, 200);
  assert.equal((await u.req('GET', '/me')).status, 401);
});

test('fora do servidor, sem cargo e state falso são negados', async () => {
  assert.equal((await t.login('999999')).location, '/?erro=fora');
  assert.equal((await t.login('100099')).location, '/?erro=sem-cargo');
  const r = await fetch(`${t.base}/auth/callback?code=x&state=forjado`, { redirect: 'manual' });
  assert.equal(r.headers.get('location'), '/?erro=estado');
});

test('sessão expirada e cargo removido derrubam o acesso', async () => {
  const u = await t.login('100001');
  t.ctx.db.prepare('UPDATE sessions SET expires_at=0').run();
  assert.equal((await u.req('GET', '/me')).status, 401);
  const v = await t.login('100021');
  t.discord.members.get('100021').roles = [];
  t.ctx.discord.invalidate('100021');
  assert.equal((await v.req('GET', '/me')).status, 401);
});

test('API bloqueia cargo sem permissão', async () => {
  const cria = await t.login('100021');
  for (const [m, p] of [['GET','/elite'],['POST','/elite'],['GET','/finance'],['POST','/finance'],['GET','/demotion/members'],['POST','/demotion'],['GET','/history/admin'],['GET','/history/demotions'],['PUT','/settings'],['POST','/announcements']])
    assert.equal((await cria.req(m, p, m === 'GET' ? undefined : {})).status, 403, `${m} ${p}`);
  assert.equal((await fetch(`${t.base}/api/hierarchy`)).status, 401);
});

test('CSRF: sem token ou com origem estranha é recusado', async () => {
  const u = await t.login('100001');
  assert.equal((await u.req('POST', '/announcements', { title: 'a', body: 'b' }, { 'x-csrf-token': 'errado' })).status, 403);
  assert.equal((await u.req('POST', '/announcements', { title: 'a', body: 'b' }, { origin: 'https://outro.example' })).status, 403);
  assert.equal((await u.req('POST', '/announcements', { title: 'Reunião', body: 'Hoje' })).status, 201);
});

test('hierarquia e contagens vêm do Discord', async () => {
  const u = await t.login('100021');
  const h = await u.req('GET', '/hierarchy');
  assert.equal(h.body.members.length, 8);
  const d = (await u.req('GET', '/dashboard')).body;
  assert.equal(d.total, 8); assert.equal(d.serverTotal, 9);
  assert.equal(d.counts.find((c) => c.key === 'gerente').count, 2);
});

test('materiais: criar, editar, conflito, excluir e logs', async () => {
  const e = await t.login('100018');
  const made = await e.req('POST', '/elite', { subject: 'Defesa', title: 'Base', content: '<img src=x onerror=alert(1)>' });
  assert.equal(made.status, 201);
  const path = `/elite/${made.body.id}`;
  assert.equal((await e.req('PUT', path, { ...made.body, title: 'Base 2' })).status, 200);
  assert.equal((await e.req('PUT', path, { ...made.body, title: 'velho' })).status, 409);
  assert.equal((await e.req('DELETE', path)).status, 200);
  await tick();
  assert.deepEqual(t.discord.logs.map((l) => l.embeds[0].title), ['Material criado', 'Material editado', 'Material excluído']);
});

test('financeiro: histórico, justificativa, conflito e imutabilidade', async () => {
  const boss = await t.login('100001');
  assert.equal((await boss.req('POST', '/finance', { bounty: 10, money: 20, reason: '', revision: 0 })).status, 400);
  assert.equal((await boss.req('POST', '/finance', { bounty: -1, money: 20, reason: 'ajuste inicial', revision: 0 })).status, 400);
  assert.equal((await boss.req('POST', '/finance', { bounty: 10, money: 20, reason: 'ajuste inicial', revision: 0 })).status, 200);
  assert.equal((await boss.req('POST', '/finance', { bounty: 50, money: 20, reason: 'ajuste repetido', revision: 0 })).status, 409);
  const h = (await boss.req('GET', '/finance')).body.history[0];
  assert.deepEqual([h.old_bounty, h.new_bounty, h.user_name, h.reason], [0, 10, 'Chefe', 'ajuste inicial']);
  assert.throws(() => t.ctx.db.exec('DELETE FROM finance_history'), /imutavel/);
  assert.throws(() => t.ctx.db.exec('UPDATE finance_history SET new_money=1'), /imutavel/);
  const rec = await t.login('100012');
  assert.equal((await rec.req('GET', '/finance')).status, 403);
  await boss.req('PUT', '/settings', { financeViewers: ['recrutador'] });
  assert.equal((await rec.req('GET', '/finance')).status, 200);
  assert.equal((await rec.req('POST', '/finance', {})).status, 403);
});

test('rebaixamento: regras de hierarquia', async () => {
  const g = await t.login('100010');
  const code = async (b) => (await g.req('POST', '/demotion', demo(b))).status;
  assert.equal(await code({ targetId: '100001', expectedRole: 'dono' }), 403, 'acima');
  assert.equal(await code({ targetId: '100011', expectedRole: 'gerente' }), 403, 'mesmo nível');
  assert.equal(await code({ targetId: '100010', expectedRole: 'gerente' }), 403, 'a si mesmo');
  assert.equal(await code({ newRole: 'gerente' }), 403, 'cargo superior');
  assert.equal(await code({ newRole: 'recrutador' }), 403, 'cargo igual');
  assert.equal(await code({ reason: '' }), 400);
  assert.equal(await code({ confirm: false }), 400);
  assert.equal(await code({ expectedRole: 'aux_rec' }), 409);
  assert.deepEqual(t.discord.members.get('100012').roles, [id('recrutador')]);
});

test('rebaixamento: sucesso, preserva cargos inferiores e externos, sem duplicar', async () => {
  const boss = await t.login('100001');
  t.discord.members.get('100011').roles.push('555');
  const body = demo({ targetId: '100011', expectedRole: 'gerente', newRole: 'recrutador' });
  assert.equal((await boss.req('POST', '/demotion', body)).status, 200);
  assert.deepEqual(t.discord.members.get('100011').roles.sort(), [id('elite'), '555', id('recrutador')].sort());
  assert.equal((await boss.req('POST', '/demotion', body)).status, 409);
  await tick();
  const log = t.discord.logs.at(-1).embeds[0];
  assert.equal(log.title, 'Rebaixamento');
  const fields = Object.fromEntries(log.fields.map((f) => [f.name, f.value]));
  assert.deepEqual([fields.Antes, fields.Depois, fields.Resultado], ['Gerente', 'Recrutador', 'Concluído']);
});

for (const [label, setup] of [['recusa 403', (s) => { s.patchStatus = 403; }], ['resposta OK sem aplicar', (s) => { s.patchIgnored = true; }]]) {
  test(`rebaixamento: falha do Discord (${label}) não vira sucesso`, async () => {
    const boss = await t.login('100001');
    setup(t.discord);
    assert.equal((await boss.req('POST', '/demotion', demo())).status, 502);
    assert.equal((await boss.req('GET', '/history/demotions')).body.items[0].status, 'falhou');
    assert.equal((await boss.req('GET', '/hierarchy')).body.members.find((m) => m.id === '100012').role, 'recrutador');
  });
}

test('log não enviado fica pendente e é reenviado', async () => {
  const boss = await t.login('100001');
  t.discord.logStatus = 500;
  await boss.req('POST', '/announcements', { title: 'Aviso', body: 'x' });
  await tick();
  assert.equal(t.ctx.db.prepare('SELECT COUNT(*) n FROM audit_log WHERE delivered=0').get().n, 1);
  t.discord.logStatus = 200;
  await t.ctx.audit.flush();
  assert.equal(t.discord.logs.length, 1);
  assert.ok(!JSON.stringify(t.discord.logs).includes('token'));
});

