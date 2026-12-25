// Discord simulado para testes: cobre só as rotas que o sistema usa.
import http from 'node:http';
import { ROLES } from '../src/config/roles.js';
export const id = (key) => ROLES.find((r) => r.key === key).id;
export async function fakeDiscord() {
  const state = { members: new Map(), logs: [], patchStatus: 200, patchIgnored: false, logStatus: 200, codes: new Map() };
  state.add = (uid, name, keys) => state.members.set(uid, { user: { id: uid, username: name.toLowerCase().replace(/\W/g, ''), global_name: name, avatar: null }, roles: keys.map(id) });
  const server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    const url = new URL(req.url, 'http://x');
    let m;
    if (url.pathname === '/oauth2/token') {
      const code = new URLSearchParams(raw).get('code');
      return state.codes.has(code) ? send(200, { access_token: code }) : send(400, {});
    }
    if (url.pathname === '/users/@me') { const uid = state.codes.get(req.headers.authorization.slice(7)); return send(200, { id: uid, username: `u${uid}` }); }
    if ((m = url.pathname.match(/\/members\/(\d+)$/))) {
      const member = state.members.get(m[1]);
      if (!member) return send(404, {});
      if (req.method === 'PATCH') {
        if (state.patchStatus !== 200) return send(state.patchStatus, {});
        if (!state.patchIgnored) member.roles = JSON.parse(raw).roles;
      }
      return send(200, member);
    }
    if (url.pathname.endsWith('/members')) return send(200, url.searchParams.get('after') === '0' ? [...state.members.values()] : []);
    if (url.pathname.endsWith('/messages')) { if (state.logStatus !== 200) return send(state.logStatus, {}); state.logs.push(JSON.parse(raw)); return send(200, {}); }
    send(404, {});
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { state, url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
export function seed(s) {
  s.add('100001', 'Chefe', ['dono']);
  s.add('100002', 'Sub', ['00']);
  s.add('100006', 'Direito', ['braco_direito']);
  s.add('100010', 'Gerente A', ['gerente']);
  s.add('100011', 'Gerente B', ['gerente', 'elite']);
  s.add('100012', 'Recruta', ['recrutador']);
  s.add('100018', 'Atirador', ['elite']);
  s.add('100021', 'Novato', ['cria']);
  s.add('100099', 'Visitante', []);
}
