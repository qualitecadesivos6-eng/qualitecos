#!/usr/bin/env node
// Uso: DATABASE_URL=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrate-files.mjs <pasta-uploads-da-v0.3> [--dry-run]
import pg from "pg"; import { sslConfig } from "../lib/ssl.mjs"; import { readFile } from "node:fs/promises"; import { join, basename } from "node:path";
import { storage } from "../lib/storage.mjs"; import { migrateFiles } from "../lib/migrate-files.mjs";
const [dir, ...flags] = process.argv.slice(2);
if (!dir || !process.env.DATABASE_URL || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) { console.error("Uso: ver comentário no topo do script."); process.exit(1); }
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: sslConfig() }); await c.connect();
try {
  const r = await migrateFiles({ q: (s, a) => c.query(s, a), storage: storage({}), read: (n) => readFile(join(dir, basename(n))), dryRun: flags.includes("--dry-run") });
  console.log(flags.includes("--dry-run") ? "SIMULAÇÃO (nada enviado):" : "Concluído:", r);
  if (r.missing.length || r.mismatch.length) { console.error("Atenção: há arquivos ausentes ou com tamanho/tipo divergente (ids acima). Nada foi apagado."); process.exitCode = 2; }
} catch (e) { console.error("ERRO:", e.message); process.exitCode = 1; } finally { await c.end(); }
