import { Client, GatewayIntentBits, Events, Partials } from 'discord.js';
import { recognized } from '../config/roles.js';

export async function startBot({ env, discord, audit, demotion }) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers], partials: [Partials.GuildMember] });
  client.once(Events.ClientReady, async () => {
    try {
      const guild = await client.guilds.fetch(env.guildId);
      await guild.commands.set([]); // sem comandos: remove os registrados antes
      await guild.members.fetch(); // cache para comparar cargos antes e depois
      console.log(`[bot] conectado como ${client.user.tag}, sem comandos de barra`);
    } catch (e) { console.error('[bot] falha na inicialização:', e.message); }
  });
  // Registra no canal de logs as mudanças de cargo feitas direto no Discord.
  client.on(Events.GuildMemberUpdate, (before, after) => {
    if (after.guild.id !== env.guildId) return;
    discord.invalidate(after.id);
    if (before.partial || demotion.wasRecent(after.id)) return;
    const a = recognized([...before.roles.cache.keys()]).map((r) => r.name).join(', ');
    const b = recognized([...after.roles.cache.keys()]).map((r) => r.name).join(', ');
    if (a !== b) audit.record({ category: 'cargo', action: 'Alteração de cargos no Discord',
      actor: { name: 'Discord (autor no registro de auditoria do servidor)' },
      target: `${after.displayName} (<@${after.id}>)`, before: a || 'nenhum', after: b || 'nenhum' });
  });
  client.on(Events.GuildMemberRemove, () => discord.invalidate());
  client.on(Events.Error, (e) => console.error('[bot]', e.message));
  await client.login(env.botToken);
  return client;
}
