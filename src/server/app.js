import express from 'express';
import { join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { ROLES, recognized } from '../config/roles.js';
import { permissionsFor, demotionError, COMMAND } from '../permissions/index.js';
import { createSessions, cookies, token, SESSION_MS } from '../auth/session.js';
import { AppError, text } from '../services/errors.js';
import { DiscordError } from '../discord/rest.js';

const root = join(import.meta.dirname, '../..');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const n = (hits.get(req.ip) ?? 0) + 1;
    hits.set(req.ip, n);
    if (n > max) return res.status(429).json({ error: 'Muitas solicitações. Aguarde um minuto.' });
    next();
  };
}

export function createApp({ env, db, discord, audit, finance, materials, demotion }) {
  const app = express();
  const sessions = createSessions(db);
  const cookie = { httpOnly: true, secure: env.secure, sameSite: 'lax', path: '/' };
  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' https://cdn.discordapp.com data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    });
    if (env.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use(['/api', '/auth'], (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/auth', limiter(30, 60_000));
  app.use('/api', limiter(240, 60_000), express.json({ limit: '64kb' }));

  const financeViewers = () => JSON.parse(db.prepare("SELECT value FROM settings WHERE key='finance_viewers'").get()?.value ?? '[]');

  // ---------- OAuth2 ----------
  const redirectUri = `${env.baseUrl}/auth/callback`;
  app.get('/auth/login', (req, res) => {
    const state = token();
    res.cookie('td7_state', state, { ...cookie, maxAge: 600_000 });
    const q = new URLSearchParams({ client_id: env.clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'identify', state });
    res.redirect(`https://discord.com/oauth2/authorize?${q}`);
  });
  app.get('/auth/callback', async (req, res) => {
    const deny = (why) => res.redirect(`/?erro=${why}`);
    const expected = cookies(req).td7_state;
    res.clearCookie('td7_state', cookie);
    const { code, state } = req.query;
    if (!expected || typeof state !== 'string' || !same(state, expected)) return deny('estado');
    if (typeof code !== 'string') return deny('cancelado');
    try {
      const form = new URLSearchParams({ client_id: env.clientId, client_secret: env.clientSecret,
        grant_type: 'authorization_code', code, redirect_uri: redirectUri });
      const grant = await discord.call('POST', '/oauth2/token', { form });
      const me = await discord.call('GET', '/users/@me', { bearer: grant.access_token });
      // O token do usuário é descartado aqui: não é salvo nem vai para o navegador.
      const member = await discord.member(me.id, { maxAge: 0 });
      if (!member || !recognized(member.roles).length) {
        audit.record({ category: 'seguranca', action: 'Acesso negado', actor: { id: me.id, name: me.username },
          result: member ? 'Sem cargo reconhecido' : 'Fora do servidor' });
        return deny(member ? 'sem-cargo' : 'fora');
      }
      sessions.destroy(cookies(req).td7_session);
      res.cookie('td7_session', sessions.create(me.id), { ...cookie, maxAge: SESSION_MS });
      res.redirect('/painel');
    } catch (e) {
      console.error('[oauth]', e.message);
      deny('discord');
    }
  });

  // ---------- sessão, CSRF e permissão ----------
  async function auth(req, res, next) {
    const sid = cookies(req).td7_session;
    const session = sessions.get(sid);
    if (!session) throw new AppError(401, 'Sua sessão expirou. Entre novamente.');
    const member = await discord.member(session.user_id); // revalida cargos (cache de 30 s)
    if (!member || !recognized(member.roles).length) {
      sessions.destroy(sid);
      throw new AppError(401, 'Seu acesso foi removido no Discord.');
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      const origin = req.get('origin');
      if ((origin && origin !== env.baseUrl) || !same(req.get('x-csrf-token') ?? '', session.csrf))
        throw new AppError(403, 'Verificação de segurança falhou. Recarregue a página.');
    }
    req.user = member;
    req.sid = sid;
    req.csrf = session.csrf;
    req.can = new Set(permissionsFor(member.roles, financeViewers()));
    next();
  }
  const need = (p) => [auth, (req, res, next) => {
    if (req.can.has(p)) return next();
    audit.record({ category: 'seguranca', action: 'Acesso indevido bloqueado', actor: req.user, target: `${req.method} ${req.path}`, result: 'Negado' });
    throw new AppError(403, 'Seu cargo não tem acesso a esta área.');
  }];
  const publicMember = (m) => {
    const held = recognized(m.roles);
    return { id: m.id, name: m.name, username: m.username, avatar: m.avatar,
      role: held[0]?.key ?? null, roles: held.map((r) => r.key) };
  };
  const roleList = () => ROLES.map((r, i) => ({ key: r.key, name: r.name, group: r.group, level: i + 1 }));

  // ---------- APIs ----------
  app.get('/health', (req, res) => res.json({ ok: true }));
  app.get('/api/public', (req, res) => res.json({ invite: env.invite }));

  app.get('/api/me', auth, (req, res) => {
    const me = publicMember(req.user);
    res.json({ user: me, level: recognized(req.user.roles)[0].rank + 1, permissions: [...req.can], csrf: req.csrf, roles: roleList() });
  });
  app.post('/api/logout', auth, (req, res) => {
    sessions.destroy(req.sid);
    res.clearCookie('td7_session', cookie).json({ ok: true });
  });

  app.get('/api/dashboard', need('dashboard.view'), async (req, res) => {
    const { list, at } = await discord.members();
    const ranked = list.map(publicMember).filter((m) => m.role);
    const counts = ROLES.map((r) => ({ key: r.key, count: ranked.filter((m) => m.roles.includes(r.key)).length }));
    const visible = ['material', 'financeiro', 'rebaixamento', 'cargo'].filter((c) =>
      req.can.has({ material: 'elite.view', financeiro: 'finance.view', rebaixamento: 'history.demotions', cargo: 'members.lookup' }[c]));
    const activity = visible.length ? db.prepare(`SELECT action, actor_name, result, created_at FROM audit_log
      WHERE category IN (${visible.map(() => '?')}) ORDER BY id DESC LIMIT 8`).all(...visible) : [];
    res.json({ total: ranked.length, serverTotal: list.length, counts, syncedAt: at, activity,
      announcements: db.prepare('SELECT * FROM announcements ORDER BY id DESC LIMIT 10').all() });
  });

  app.get('/api/hierarchy', need('hierarchy.view'), async (req, res) => {
    const { list, at } = await discord.members({ force: req.query.atualizar === '1' && Date.now() - (app.locals.forced ?? 0) > 10_000 });
    if (req.query.atualizar === '1') app.locals.forced = Date.now();
    res.json({ syncedAt: at, members: list.map(publicMember).filter((m) => m.role) });
  });

  app.get('/api/elite', need('elite.view'), (req, res) => res.json({ materials: materials.list() }));
  app.post('/api/elite', need('elite.edit'), (req, res) => res.status(201).json(materials.create(req.user, req.body ?? {})));
  app.put('/api/elite/:id', need('elite.edit'), (req, res) => res.json(materials.update(req.user, req.params.id, req.body ?? {})));
  app.delete('/api/elite/:id', need('elite.edit'), (req, res) => { materials.remove(req.user, req.params.id); res.json({ ok: true }); });

  app.get('/api/finance', need('finance.view'), (req, res) => res.json({ current: finance.current(), history: finance.history() }));
  app.post('/api/finance', need('finance.edit'), (req, res) => res.json({ current: finance.update(req.user, req.body ?? {}) }));

  app.get('/api/demotion/members', need('demote'), async (req, res) => {
    const { list } = await discord.members();
    res.json({ members: list.filter((m) => !demotionError({ actorId: req.user.id, actorRoles: req.user.roles, targetId: m.id, targetRoles: m.roles })).map(publicMember) });
  });
  app.get('/api/demotion/members/:id', need('demote'), async (req, res) => {
    const target = /^\d{5,25}$/.test(req.params.id) && await discord.member(req.params.id, { maxAge: 0 });
    if (!target) throw new AppError(404, 'Esse membro não está no servidor.');
    const denied = demotionError({ actorId: req.user.id, actorRoles: req.user.roles, targetId: target.id, targetRoles: target.roles });
    if (denied) throw new AppError(403, denied);
    res.json({ member: publicMember(target), options: demotion.lowerRoles(recognized(target.roles)[0].rank).map((r) => ({ key: r.key, name: r.name })) });
  });
  app.post('/api/demotion', need('demote'), async (req, res) => res.json(await demotion.execute(req.user.id, req.body ?? {})));
  app.get('/api/history/demotions', need('history.demotions'), (req, res) => res.json({ items: demotion.history() }));

  app.get('/api/history/admin', need('history.admin'), (req, res) => res.json({
    items: db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 200').all() }));

  app.post('/api/announcements', need('announcements.edit'), (req, res) => {
    const title = text(req.body?.title, 'Título', { max: 100 }), body = text(req.body?.body, 'Mensagem', { max: 1500 });
    db.prepare('INSERT INTO announcements (title,body,author_name,created_at) VALUES (?,?,?,?)').run(title, body, req.user.name, Date.now());
    audit.record({ category: 'configuracao', action: 'Comunicado publicado', actor: req.user, after: title });
    res.status(201).json({ ok: true });
  });
  app.delete('/api/announcements/:id', need('announcements.edit'), (req, res) => {
    const a = db.prepare('SELECT * FROM announcements WHERE id=?').get(Number(req.params.id) || 0);
    if (!a) throw new AppError(404, 'Comunicado não encontrado.');
    db.prepare('DELETE FROM announcements WHERE id=?').run(a.id);
    audit.record({ category: 'configuracao', action: 'Comunicado excluído', actor: req.user, before: `${a.title}\n${a.body}` });
    res.json({ ok: true });
  });

  app.get('/api/settings', need('settings.edit'), (req, res) => res.json({ financeViewers: financeViewers(), alwaysView: COMMAND }));
  app.put('/api/settings', need('settings.edit'), (req, res) => {
    const list = req.body?.financeViewers;
    if (!Array.isArray(list) || list.some((k) => !ROLES.some((r) => r.key === k))) throw new AppError(400, 'Lista de cargos inválida.');
    const before = financeViewers();
    const after = ROLES.map((r) => r.key).filter((k) => list.includes(k) && !COMMAND.includes(k));
    db.prepare("INSERT INTO settings VALUES ('finance_viewers',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(after));
    const names = (l) => l.map((k) => ROLES.find((r) => r.key === k).name).join(', ') || 'somente Dono, 00, 01, 02 e 03';
    audit.record({ category: 'configuracao', action: 'Visualização do financeiro alterada', actor: req.user, before: names(before), after: names(after) });
    res.json({ financeViewers: after });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  app.use('/fonts/display', express.static(join(root, 'node_modules/@fontsource/big-shoulders-display/files')));
  app.use('/fonts/body', express.static(join(root, 'node_modules/@fontsource-variable/manrope/files')));
  app.use(express.static(join(root, 'public'), { index: false }));
  const pages = ['/', '/painel', '/hierarquia', '/estudo-elite', '/financeiro', '/rebaixamentos', '/geral', '/privacidade', '/termos', '/cookies', '/preferencias-cookies'];
  app.get(pages, (req, res) => res.sendFile(join(root, 'public/index.html')));
  app.use((req, res) => res.status(404).sendFile(join(root, 'public/index.html')));

  app.use((err, req, res, next) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
    if (err instanceof DiscordError) return res.status(502).json({ error: err.message });
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(err.status).json({ error: 'Dados enviados inválidos.' });
    console.error('[erro]', err);
    res.status(500).json({ error: 'Algo falhou no servidor. Tente novamente.' });
  });
  return app;
}
