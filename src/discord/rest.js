export class DiscordError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

export function createDiscord(env, { cacheMs = 60_000 } = {}) {
  let cache = null, inflight = null;
  const fresh = new Map(); // userId -> {at, member}

  async function call(method, path, { body, reason, form, bearer } = {}) {
    const headers = { 'User-Agent': 'TD7-Site (1.0)' };
    if (!form) headers.Authorization = bearer ? `Bearer ${bearer}` : `Bot ${env.botToken}`;
    if (body) headers['Content-Type'] = 'application/json';
    if (reason) headers['X-Audit-Log-Reason'] = encodeURIComponent(reason).slice(0, 500);
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await fetch(env.apiBase + path, {
          method, headers, body: form ?? (body && JSON.stringify(body)), signal: AbortSignal.timeout(10_000),
        });
      } catch { throw new DiscordError('O Discord não respondeu.', 0); }
      if (res.status === 429 && attempt < 2) {
        const wait = Number((await res.json().catch(() => ({}))).retry_after ?? 1);
        if (wait <= 5) { await new Promise((r) => setTimeout(r, wait * 1000)); continue; }
      }
      const data = res.status === 204 ? null : await res.json().catch(() => null);
      if (!res.ok) throw new DiscordError(
        res.status === 403 ? 'O bot não tem permissão no Discord para essa ação (confira a posição do cargo do bot).'
          : res.status === 429 ? 'Limite do Discord atingido. Tente em instantes.'
          : `O Discord recusou a solicitação (HTTP ${res.status}).`, res.status, data?.code);
      return data;
    }
  }

  const shape = (m) => ({
    id: m.user.id,
    name: m.nick || m.user.global_name || m.user.username,
    username: m.user.username,
    avatar: m.user.avatar
      ? `https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png?size=96` : null,
    bot: !!m.user.bot,
    roles: m.roles,
  });

  const api = {
    call,
    /** null = não está no servidor. */
    async member(id, { maxAge = 30_000 } = {}) {
      const hit = fresh.get(id);
      if (hit && Date.now() - hit.at < maxAge) return hit.member;
      let member = null;
      try { member = shape(await call('GET', `/guilds/${env.guildId}/members/${id}`)); }
      catch (e) { if (!(e.status === 404)) throw e; }
      fresh.set(id, { at: Date.now(), member });
      return member;
    },
    async members({ force = false } = {}) {
      if (!force && cache && Date.now() - cache.at < cacheMs) return cache;
      inflight ??= (async () => {
        const all = [];
        let after = '0';
        for (;;) {
          const page = await call('GET', `/guilds/${env.guildId}/members?limit=1000&after=${after}`);
          all.push(...page);
          if (page.length < 1000) break;
          after = page.at(-1).user.id;
        }
        return (cache = { at: Date.now(), list: all.map(shape).filter((m) => !m.bot) });
      })().finally(() => { inflight = null; });
      return inflight;
    },
    invalidate(id) { cache = null; if (id) fresh.delete(id); else fresh.clear(); },
    /** Um único PATCH: a troca de cargos acontece inteira ou não acontece. */
    setRoles: (id, roles, reason) =>
      call('PATCH', `/guilds/${env.guildId}/members/${id}`, { body: { roles }, reason }),
  };
  return api;
}
