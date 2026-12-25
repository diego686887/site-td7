import { openDb } from './db/index.js';
import { createDiscord } from './discord/rest.js';
import { createAudit } from './services/audit.js';
import { createFinance } from './services/finance.js';
import { createMaterials } from './services/materials.js';
import { createDemotion } from './services/demotion.js';

export function createContext(env) {
  const db = openDb(env.dbPath, env.seedDbPath);
  const discord = createDiscord(env);
  const audit = createAudit(db, discord, env);
  return { env, db, discord, audit, finance: createFinance(db, audit),
    materials: createMaterials(db, audit), demotion: createDemotion(db, discord, audit) };
}
