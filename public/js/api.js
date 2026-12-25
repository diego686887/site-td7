export const state = { me: null, csrf: null, invite: 'https://discord.gg/gZxD4yhhzd' };
export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, { method, body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(method !== 'GET' && { 'x-csrf-token': state.csrf }) } });
  } catch { throw new Error('Sem conexão com o servidor.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && state.me) location.assign('/?erro=expirada');
    throw Object.assign(new Error(data.error || 'Falha na solicitação.'), { status: res.status });
  }
  return data;
}
