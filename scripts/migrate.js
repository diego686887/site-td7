import { openDb } from "../src/db/index.js"; openDb(process.env.DATABASE_PATH || "./data/td7.sqlite"); console.log("Migrações aplicadas.");
