// Teste de integração das rotas em PostgreSQL real (PGlite). Requer `npm install` (rede). NÃO foi executado no ambiente de criação.
import test from "node:test"; import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite"; import { readFileSync } from "node:fs";
import { handle } from "../lib/router.mjs";
const SQL = ["0001_init", "0004_priority", "0005_payment"].map((n) => readFileSync(new URL(`../supabase/migrations/${n}.sql`, import.meta.url), "utf8")).join("\n");
const U = { admin: { id: 1, role: "admin", name: "Adm", can_share: true }, ana: { id: 2, role: "user", name: "Ana", can_share: true }, bruno: { id: 3, role: "user", name: "Bruno", can_share: false } };
async function mk() {
  const p = new PGlite(); await p.exec(SQL); await p.exec("insert into app_users(username,name,role) values('admin','Adm','admin'),('ana','Ana','user'),('bruno','Bruno','user')");
  const q = (s, a) => p.query(s, a), tx = async (f) => { await p.query("begin"); try { const r = await f(q); await p.query("commit"); return r; } catch (e) { await p.query("rollback"); throw e; } };
  const db = { q, tx }; return (who, method, path, body) => handle({ method, path, body, user: U[who] ?? null, db });
}
const NEW = { description: "Teste", quantity: 2, value: 10, deadline: "2030-01-10", adhesive: "verniz", cut: "com" };
test("permissões e fluxo completo de uma OS", async () => {
  const c = await mk();
  assert.equal((await c(null, "GET", "/api/os")).status, 401);
  assert.equal((await c("ana", "POST", "/api/os", NEW)).status, 403);
  assert.equal((await c("admin", "POST", "/api/os", { ...NEW, adhesive: "x" })).status, 400);
  const id = (await c("admin", "POST", "/api/os", NEW)).body.id; assert.equal(id, 1);
  assert.equal((await c("ana", "GET", `/api/os/${id}`)).status, 404);                       // sem acesso
  assert.deepEqual((await c("ana", "GET", "/api/os")).body, []);
  assert.equal((await c("ana", "PUT", `/api/os/${id}`, NEW)).status, 404);
  assert.equal((await c("admin", "POST", `/api/os/${id}/share`, { user_ids: [2] })).status, 200);
  assert.equal((await c("ana", "GET", `/api/os/${id}`)).status, 200);
  assert.equal((await c("ana", "POST", `/api/os/${id}/notes`, { text: "ok" })).status, 200);
  assert.equal((await c("ana", "POST", `/api/os/${id}/status`, { status: "concluido" })).status, 403); // não é responsável
  assert.equal((await c("admin", "POST", `/api/os/${id}/schedule`, { date: "2030-01-05", time: "09:00", assignee_id: 2 })).status, 200);
  assert.equal((await c("ana", "POST", `/api/os/${id}/status`, { status: "concluido" })).status, 200);
  const d = (await c("admin", "GET", `/api/os/${id}`)).body; assert.equal(d.status, "concluido"); assert.equal(d.done_by, 2); assert.equal(d.urgency, null);
  assert.ok((await c("admin", "GET", "/api/notifications")).body.some((n) => /concluída/.test(n.text)));
  assert.equal((await c("bruno", "POST", `/api/os/${id}/share`, { user_ids: [3] })).status, 404); // sem acesso nem à OS
  assert.equal((await c("ana", "GET", "/api/stats")).status, 403);
});
test("conflito de agenda e compartilhamento sem permissão", async () => {
  const c = await mk(); await c("admin", "POST", "/api/os", NEW); await c("admin", "POST", "/api/os", NEW);
  await c("admin", "POST", "/api/os/1/schedule", { date: "2030-01-05", time: "09:00", assignee_id: 2 });
  const r = await c("admin", "POST", "/api/os/2/schedule", { date: "2030-01-05", time: "10:30", assignee_id: 2 }); assert.equal(r.status, 409);
  assert.equal((await c("admin", "POST", "/api/os/2/schedule", { date: "2030-01-05", time: "14:00", assignee_id: 2 })).status, 200);
  await c("admin", "POST", "/api/os/1/share", { user_ids: [3] }); assert.equal((await c("bruno", "POST", "/api/os/1/share", { user_ids: [2] })).status, 403);
});
