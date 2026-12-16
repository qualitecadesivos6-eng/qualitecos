// Pagamento (só admin) e exclusão de OS (só admin) em PostgreSQL real (PGlite). Requer `npm install` (rede). NÃO foi executado no ambiente de criação.
import test from "node:test"; import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite"; import { readFileSync } from "node:fs";
import { handle } from "../lib/router.mjs";
const sql = (n) => readFileSync(new URL(`../supabase/migrations/${n}`, import.meta.url), "utf8");
const U = { admin: { id: 1, role: "admin", name: "Adm", can_share: true, can_view_value: true }, ana: { id: 2, role: "user", name: "Ana", can_share: true, can_view_value: true } };
async function mk() {
  const p = new PGlite(); for (const f of ["0001_init.sql", "0004_priority.sql", "0005_payment.sql"]) await p.exec(sql(f));
  await p.exec("insert into app_users(username,name,role) values('admin','Adm','admin'),('ana','Ana','user')");
  const q = (s, a) => p.query(s, a), tx = async (f) => { await p.query("begin"); try { const r = await f(q); await p.query("commit"); return r; } catch (e) { await p.query("rollback"); throw e; } };
  const removed = [], storage = { remove: async (x) => { removed.push(x); } };
  return { p, removed, c: (who, method, path, body) => handle({ method, path, body, user: U[who] ?? null, db: { q, tx }, storage }) };
}
const NEW = { description: "Teste", quantity: 1, value: 100, deadline: "2030-01-10", adhesive: "nenhum", cut: "sem" };
const hasPay = (o) => ["paid", "paid_at", "paid_by"].some((k) => k in o);
test("pagamento: só o admin marca e enxerga; funcionário nunca recebe os campos", async () => {
  const { c } = await mk(); const id = (await c("admin", "POST", "/api/os", NEW)).body.id;
  await c("admin", "POST", `/api/os/${id}/share`, { user_ids: [2] });
  assert.equal((await c("ana", "POST", `/api/os/${id}/payment`, { paid: true })).status, 403);
  assert.equal((await c("admin", "POST", `/api/os/${id}/payment`, { paid: "sim" })).status, 400);
  assert.equal((await c("admin", "GET", `/api/os/${id}`)).body.paid, false);
  assert.equal((await c("admin", "POST", `/api/os/${id}/payment`, { paid: true })).status, 200);
  const a = (await c("admin", "GET", `/api/os/${id}`)).body; assert.equal(a.paid, true); assert.ok(a.paid_at);
  assert.equal((await c("admin", "GET", "/api/os")).body[0].paid, true);
  assert.equal(hasPay((await c("ana", "GET", `/api/os/${id}`)).body), false);
  assert.equal(hasPay((await c("ana", "GET", "/api/os")).body[0]), false);
  // nada de pagamento em histórico nem notificações (funcionário lê os dois)
  const f = (await c("ana", "GET", `/api/os/${id}`)).body; assert.ok(!JSON.stringify(f.history).match(/pag/i));
  assert.ok(!JSON.stringify((await c("ana", "GET", "/api/notifications")).body).match(/pag/i));
  assert.equal((await c("admin", "POST", `/api/os/${id}/payment`, { paid: false })).status, 200);
  assert.equal((await c("admin", "GET", `/api/os/${id}`)).body.paid, false);
});
test("exclusão: só o admin; apaga em cascata, remove arquivos do storage e registra na auditoria", async () => {
  const { c, p, removed } = await mk(); const id = (await c("admin", "POST", "/api/os", NEW)).body.id;
  await c("admin", "POST", `/api/os/${id}/share`, { user_ids: [2] }); await c("ana", "POST", `/api/os/${id}/notes`, { text: "ok" });
  await p.query("insert into files(os_id,user_id,category,name,storage_path,size) values($1,1,'outros','a.pdf','os-1/x.pdf',10)", [id]);
  assert.equal((await c("ana", "DELETE", `/api/os/${id}`)).status, 403);
  assert.equal((await c(null, "DELETE", `/api/os/${id}`)).status, 401);
  assert.equal((await c("admin", "DELETE", "/api/os/999")).status, 404);
  assert.equal((await c("admin", "DELETE", `/api/os/${id}`)).status, 200);
  assert.equal((await c("admin", "GET", `/api/os/${id}`)).status, 404);
  for (const t of ["shares", "notes", "history", "files"]) assert.equal((await p.query(`select count(*)::int n from ${t} where os_id=$1`, [id])).rows[0].n, 0);
  assert.deepEqual(removed, ["os-1/x.pdf"]);
  assert.equal((await p.query("select count(*)::int n from audit_log where action='os_deleted'")).rows[0].n, 1);
});
test("migração 0005: OS antigas ficam não pagas e pode rodar duas vezes", async () => {
  const { p } = await mk(); await p.exec("insert into service_orders(description,deadline,adhesive,cut,created_by) values('Antiga','2030-01-01','nenhum','sem',1)");
  await p.exec(sql("0005_payment.sql"));
  assert.deepEqual((await p.query("select paid,paid_at from service_orders")).rows, [{ paid: false, paid_at: null }]);
});
