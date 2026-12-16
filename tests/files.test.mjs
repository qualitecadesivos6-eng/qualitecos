// Arquivos: rotas do router e script de migração contra SIMULAÇÕES de banco e Storage (não é o Supabase real).
import test from "node:test"; import assert from "node:assert/strict";
import { handle } from "../lib/router.mjs"; import { migrateFiles } from "../lib/migrate-files.mjs";
const U = (id, role = "user") => ({ id, role, name: "U" + id, can_share: true });
function mk({ shared = true, file } = {}) {
  const log = [], q = async (sql, a) => {
    if (/from service_orders o where o.id=\$1/.test(sql)) return { rows: [{ id: 1, assignee_id: 9, created_by: 1 }] };
    if (/select 1 from shares/.test(sql)) return { rows: shared ? [{}] : [] };
    if (/count\(\*\)::int n from files/.test(sql)) return { rows: [{ n: 0 }] };
    if (/insert into files/.test(sql)) { log.push(["ins", a[4]]); return { rows: [{ id: 7 }] }; }
    if (/from files where id=\$1 and uploaded/.test(sql)) return { rows: file ? [file] : [] };
    if (/delete from files/.test(sql)) { log.push(["del"]); return { rows: [] }; }
    if (/insert into history|insert into notifications|select user_id::int u/.test(sql)) return { rows: [] };
    throw new Error("SQL não previsto: " + sql);
  };
  const storage = { signedUpload: async (p) => "https://x/up/" + p, signedDownload: async (p, s, dl) => "https://x/dl/" + p + (dl ? "?download=" + dl : ""), remove: async (p) => log.push(["rm", p]) };
  return { db: { q, tx: async (f) => f(q) }, storage, log };
}
const call = (c, user, method, path, body) => handle({ method, path, body, user, ...c });
test("envio: sem acesso à OS = 404; validações; sucesso", async () => {
  assert.equal((await call(mk({ shared: false }), U(3), "POST", "/api/os/1/files/init", { name: "a.png", category: "local", size: 10 })).status, 404);
  const c = mk(), init = (b) => call(c, U(3), "POST", "/api/os/1/files/init", b);
  assert.equal((await init({ name: "virus.exe", category: "local", size: 10 })).status, 400);
  assert.equal((await init({ name: "semextensao", category: "local", size: 10 })).status, 400);
  assert.equal((await init({ name: "a.png", category: "xyz", size: 10 })).status, 400);
  assert.equal((await init({ name: "a.png", category: "local", size: 15 * 1024 * 1024 + 1 })).status, 400);
  assert.equal((await init({ name: "a.png", category: "local", size: 0 })).status, 400);
  const r = await init({ name: "../../foto.PNG", category: "local", size: 100 });
  assert.equal(r.status, 200); assert.equal(r.body.content_type, "image/png"); assert.match(r.body.upload_url, /^https:\/\/x\/up\/os-1\/[0-9a-f-]{36}\.png$/);
  assert.match(c.log[0][1], /^os-1\/[0-9a-f-]{36}\.png$/);   // nome original nunca vira caminho
});
test("visualizar: não confirmado = 404; imagem inline; documento como download", async () => {
  assert.equal((await call(mk(), U(3), "GET", "/api/files/7")).status, 404);
  let r = await call(mk({ file: { id: 7, os_id: 1, user_id: 2, name: "a.png", storage_path: "os-1/x.png" } }), U(3), "GET", "/api/files/7"); assert.equal(r.status, 302); assert.equal(r.redirect, "https://x/dl/os-1/x.png");
  r = await call(mk({ file: { id: 7, os_id: 1, user_id: 2, name: "p.docx", storage_path: "os-1/y.docx" } }), U(3), "GET", "/api/files/7"); assert.match(r.redirect, /download=p\.docx$/);
  assert.equal((await call(mk({ shared: false, file: { id: 7, os_id: 1, user_id: 2, name: "a.png", storage_path: "os-1/x.png" } }), U(3), "GET", "/api/files/7")).status, 404);
});
test("remover: só administrador ou quem enviou", async () => {
  const f = { id: 7, os_id: 1, user_id: 2, name: "a.png", storage_path: "os-1/x.png" };
  assert.equal((await call(mk({ file: f }), U(3), "DELETE", "/api/files/7")).status, 403);
  const c = mk({ file: f }); assert.equal((await call(c, U(2), "DELETE", "/api/files/7")).status, 200); assert.deepEqual(c.log.map((x) => x[0]), ["del", "rm"]);
  assert.equal((await call(mk({ file: f }), U(1, "admin"), "DELETE", "/api/files/7")).status, 200);
});
test("migração: envia, reporta ausentes/divergentes, simula e é idempotente", async () => {
  const st = { rows: [{ id: 1, os_id: 1, storage_path: "legacy/a.png", size: 3, uploaded: false }, { id: 2, os_id: 1, storage_path: "legacy/sumiu.png", size: 3, uploaded: false }, { id: 3, os_id: 2, storage_path: "legacy/c.png", size: 99, uploaded: false }, { id: 4, os_id: 2, storage_path: "legacy/d.exe", size: 3, uploaded: false }] };
  const q = async (sql, a) => /select/.test(sql) ? { rows: st.rows.filter((x) => !x.uploaded) } : (st.rows.find((x) => x.id === a[1]).uploaded = true, st.rows.find((x) => x.id === a[1]).storage_path = a[0], { rows: [] });
  const sent = [], storage = { put: async (p, b, t) => sent.push([p, t]), info: async () => ({ size: 3 }), remove: async () => {} };
  const files = { "a.png": Buffer.from("abc"), "c.png": Buffer.from("abc"), "d.exe": Buffer.from("abc") }, read = async (n) => { if (!files[n]) throw new Error("ENOENT"); return files[n]; };
  let r = await migrateFiles({ q, storage, read, dryRun: true }); assert.equal(r.migrated, 1); assert.equal(sent.length, 0); assert.equal(st.rows[0].uploaded, false);
  r = await migrateFiles({ q, storage, read }); assert.deepEqual([r.migrated, r.missing, r.mismatch], [1, [2], [3, 4]]);
  assert.equal(sent.length, 1); assert.equal(sent[0][1], "image/png"); assert.match(st.rows[0].storage_path, /^os-1\/[0-9a-f-]{36}\.png$/);
  r = await migrateFiles({ q, storage, read }); assert.equal(r.migrated, 0); assert.equal(sent.length, 1);
});
