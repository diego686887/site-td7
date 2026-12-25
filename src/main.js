import { loadEnv } from './config/env.js';
import { createContext } from './context.js';
import { createApp } from './server/app.js';
import { startBot } from './bot/index.js';

const env = loadEnv();
const ctx = createContext(env);
createApp(ctx).listen(env.port, '0.0.0.0', () => console.log(`[site] ${env.baseUrl} (porta ${env.port})`));
setInterval(() => ctx.audit.flush().catch(() => {}), 30_000).unref();
if (env.botEnabled) startBot(ctx).catch((e) => console.error('[bot] não conectou:', e.message,
  '\nConfira o token e se o "Server Members Intent" está ligado no portal do Discord.'));
