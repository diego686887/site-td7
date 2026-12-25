import { fakeDiscord, seed } from './fake-discord.js';
import { loadEnv } from '../src/config/env.js';
import { createContext } from '../src/context.js';
import { createApp } from '../src/server/app.js';

export async function start(port = 0) {
  const discord = await fakeDiscord(); seed(discord.state);
  const probe = port || 20000 + Math.floor(Math.random() * 20000);
  const base = `http://127.0.0.1:${probe}`;
  const env = loadEnv({ NODE_ENV: 'test', DISCORD_CLIENT_ID: 'cid', DISCORD_CLIENT_SECRET: 'segredo', DISCORD_BOT_TOKEN: 'token', BASE_URL: base, DATABASE_PATH: ':memory:', DISCORD_API_BASE: discord.url });
  const ctx = createContext(env);
  const server = createApp(ctx).listen(probe, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));

  async function login(uid) {
    const step = await fetch(`${base}/auth/login`, { redirect: 'manual' });
    const state = new URL(step.headers.get('location')).searchParams.get('state');
    discord.state.codes.set(`code-${uid}`, uid);
    const back = await fetch(`${base}/auth/callback?code=code-${uid}&state=${state}`, { redirect: 'manual', headers: { cookie: step.headers.getSetCookie()[0].split(';')[0] } });
    const session = back.headers.getSetCookie().find((c) => c.startsWith('td7_session='));
    const location = back.headers.get('location');
    if (!session) return { location };
    const cookie = session.split(';')[0];
    const me = await (await fetch(`${base}/api/me`, { headers: { cookie } })).json();
    const req = async (method, path, body, extra = {}) => {
      const r = await fetch(`${base}/api${path}`, { method, body: body && JSON.stringify(body), headers: { cookie, 'content-type': 'application/json', 'x-csrf-token': me.csrf, ...extra } });
      return { status: r.status, body: await r.json() };
    };
    return { location, cookie, raw: session, me, req };
  }
  const stop = () => { server.close(); server.closeAllConnections(); discord.close(); };
  return { base, ctx, discord: discord.state, login, stop };
}
