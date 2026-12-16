#!/usr/bin/env node
// Uso: DATABASE_URL=postgres://... node scripts/import-sqlite.mjs caminho/qualitec.db [--dry-run] [--tz=-03:00]
import pg from "pg"; import { sslConfig } from "../lib/ssl.mjs";
import { importSqlite } from "./import-lib.mjs";
const [file, ...flags] = process.argv.slice(2);
if (!file || !process.env.DATABASE_URL) { console.error("Uso: DATABASE_URL=... node scripts/import-sqlite.mjs <qualitec.db> [--dry-run] [--tz=-03:00]"); process.exit(1); }
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: sslConfig() });
await client.connect();
const tz = (flags.find((f) => f.startsWith("--tz=")) || "--tz=-03:00").slice(5);
try {
  const r = await importSqlite({ sqlitePath: file, q: (s, p) => client.query(s, p), tz, dryRun: flags.includes("--dry-run"), log: console.log });
  console.log(r.committed ? "Importação concluída." : "Simulação (dry-run): nada foi gravado.");
  if (r.pendingFiles) console.log(`${r.pendingFiles} arquivo(s) de uploads/ ainda precisam ser enviados ao Storage (script próprio, etapa seguinte).`);
} catch (e) { console.error("ERRO:", e.message); process.exitCode = 1; } finally { await client.end(); }
