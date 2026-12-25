export function loadEnv(source = process.env) {
  const test = source.NODE_ENV === 'test';
  const need = ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_BOT_TOKEN'];
  const missing = need.filter((k) => !source[k]);
  // Na Cloady, o endereço público vem em CLOADY_PRIMARY_URL; BASE_URL só é
  // necessário fora dela (ou para usar um domínio próprio).
  const rawBaseUrl = source.BASE_URL || source.CLOADY_PRIMARY_URL;
  if (!rawBaseUrl) missing.push('BASE_URL');
  if (missing.length) throw new Error(`Variáveis de ambiente ausentes: ${missing.join(', ')}. Veja .env.example.`);
  const baseUrl = rawBaseUrl.replace(/\/+$/, '');
  if (source.NODE_ENV === 'production' && !baseUrl.startsWith('https://'))
    throw new Error('Em produção, BASE_URL precisa começar com https://');
  return {
    clientId: source.DISCORD_CLIENT_ID,
    clientSecret: source.DISCORD_CLIENT_SECRET,
    botToken: source.DISCORD_BOT_TOKEN,
    baseUrl,
    secure: baseUrl.startsWith('https://'),
    port: Number(source.PORT || 3000),
    dbPath: source.DATABASE_PATH || './data/td7.sqlite',
    seedDbPath: source.SEED_DATABASE_PATH || null,
    botEnabled: source.BOT_ENABLED !== 'false',
    trustProxy: source.TRUST_PROXY === 'true',
    guildId: '1473453455841431552',
    logChannelId: '1585786315440394421',
    invite: 'https://discord.gg/gZxD4yhhzd',
    // Sobrescrever a API só é permitido nos testes automatizados.
    apiBase: (test && source.DISCORD_API_BASE) || 'https://discord.com/api/v10',
  };
}
