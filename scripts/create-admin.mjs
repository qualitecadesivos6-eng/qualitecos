#!/usr/bin/env node
// Cria (ou vincula) o administrador inicial. Uso: DATABASE_URL=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... ADMIN_INITIAL_PASSWORD=... node scripts/create-admin.mjs
import pg from "pg"; import { sslConfig } from "../lib/ssl.mjs"; import { adminApi } from "../lib/auth.mjs";
const un = (process.env.ADMIN_INITIAL_USERNAME || "admin").toLowerCase(), pw = process.env.ADMIN_INITIAL_PASSWORD || "";
if (!process.env.DATABASE_URL || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || pw.length < 12) { console.error("Defina DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e ADMIN_INITIAL_PASSWORD (mín. 12 caracteres)."); process.exit(1); }
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: sslConfig() }); await c.connect();
try {
  const u = (await c.query("select id,auth_id from app_users where username=$1", [un])).rows[0];
  if (u?.auth_id) { console.log("Administrador já possui conta de login. Nada foi feito."); }
  else {
    const a = adminApi({ fetch: globalThis.fetch, env: process.env }), aid = await a.createUser(un, pw);
    try {
      if (u) await c.query("update app_users set auth_id=$1,must_change_password=true where id=$2", [aid, u.id]);
      else await c.query("insert into app_users(auth_id,username,name,role,must_change_password) values($1,$2,'Administrador','admin',true)", [aid, un]);
    } catch (e) { await a.deleteUser(aid); throw e; }
    console.log(`Administrador "${un}" pronto. Será pedida a troca da senha no primeiro login.`);
  }
} catch (e) { console.error("ERRO:", e.message); process.exitCode = 1; } finally { await c.end(); }
