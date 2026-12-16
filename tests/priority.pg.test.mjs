// Prioridade, can_view_value e indicadores em PostgreSQL real (PGlite). Requer `npm install` (rede). NÃO foi executado no ambiente de criação.
import test from "node:test"; import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite"; import { readFileSync } from "node:fs";
import { handle } from "../lib/router.mjs";
const sql = (n) => readFileSync(new URL(`../supabase/migrations/${n}`, import.meta.url), "utf8");
const U = { admin: { id: 1, role: "admin", name: "Adm", can_share: true, can_view_value: true }, ana: { id: 2, role: "user", name: "Ana", can_share: true, can_view_value: true }, bruno: { id: 3, role: "user", name: "Bruno", can_share: true, can_view_value: false } };
async function mk(withOld = false) {
  const p = new PGlite(); await p.exec(sql("0001_init.sql"));
  await p.exec("insert into app_users(username,name,role) values('admin','Adm','admin'),('ana','Ana','user'),('bruno','Bruno','user')");
  if (withOld) await p.exec("insert into service_orders(description,quantity,value,deadline,adhesive,cut,created_by) values('Antiga 1',3,100,'2030-01-01','nenhum','sem',1),('Antiga 2',1,50.5,'2030-01-02','verniz','com',1)");
  await p.exec(sql("0004_priority.sql")); await p.exec(sql("0005_payment.sql"));
  const q = (s, a) => p.query(s, a), tx = async (f) => { await p.query("begin"); try { const r = await f(q); await p.query("commit"); return r; } catch (e) { await p.query("rollback"); throw e; } };
  return { p, c: (who, method, path, body) => handle({ method, path, body, user: U[who] ?? null, db: { q, tx } }) };
}
const NEW = { description: "Teste", quantity: 5, value: 100, deadline: "2030-01-10", adhesive: "verniz", cut: "com" };
test("migração 0004: OS antigas ficam 'media', sem perder dados, e pode rodar duas vezes", async () => {
  const { p } = await mk(true); await p.exec(sql("0004_priority.sql"));
  const r = (await p.query("select description,quantity,value::float8 v,priority from service_orders order by id")).rows;
  assert.deepEqual(r, [{ description: "Antiga 1", quantity: 3, v: 100, priority: "media" }, { description: "Antiga 2", quantity: 1, v: 50.5, priority: "media" }]);
});
test("prioridade: criar com cada nível, só admin altera, edição preserva", async () => {
  const { c } = await mk();
  for (const pr of ["urgente", "media", "baixa"]) { const id = (await c("admin", "POST", "/api/os", { ...NEW, priority: pr })).body.id; assert.equal((await c("admin", "GET", `/api/os/${id}`)).body.priority, pr); }
  assert.equal((await c("admin", "POST", "/api/os", { ...NEW, priority: "x" })).status, 400);
  const id = (await c("admin", "POST", "/api/os", NEW)).body.id; assert.equal((await c("admin", "GET", `/api/os/${id}`)).body.priority, "media");
  await c("admin", "POST", `/api/os/${id}/share`, { user_ids: [2] });
  assert.equal((await c("ana", "PUT", `/api/os/${id}`, { ...NEW, priority: "urgente" })).status, 403);   // funcionário não altera (nem pela API)
  assert.equal((await c("ana", "POST", "/api/os", { ...NEW, priority: "urgente" })).status, 403);
  assert.equal((await c("ana", "GET", `/api/os/${id}`)).body.priority, "media");
  assert.equal((await c("admin", "PUT", `/api/os/${id}`, { ...NEW, priority: "urgente", description: "Novo" })).status, 200);
  assert.equal((await c("admin", "PUT", `/api/os/${id}`, { ...NEW, description: "Outro" })).status, 200);   // sem priority no corpo
  assert.equal((await c("admin", "GET", `/api/os/${id}`)).body.priority, "urgente");
  assert.equal((await c("ana", "GET", "/api/os")).body[0].priority, "urgente");
});
test("can_view_value: o valor não sai da API sem permissão", async () => {
  const { c } = await mk(); const id = (await c("admin", "POST", "/api/os", NEW)).body.id;
  await c("admin", "POST", `/api/os/${id}/share`, { user_ids: [2, 3] });
  assert.equal((await c("ana", "GET", `/api/os/${id}`)).body.value, 100);
  assert.equal((await c("bruno", "GET", `/api/os/${id}`)).body.value, null);
  assert.equal((await c("bruno", "GET", "/api/os")).body[0].value, null);
  assert.equal((await c("admin", "GET", "/api/me")).body.can_view_value, true);
  assert.equal((await c("bruno", "GET", "/api/me")).body.can_view_value, false);
  const ind = (await c("bruno", "GET", "/api/indicators")).body; assert.equal(ind.total_value, null); assert.equal(ind.month_value, null); assert.equal(ind.month_count, 1);
});
test("indicadores: total histórico, mês atual, virada de mês/ano e limite do mês seguinte", async () => {
  const { p, c } = await mk();
  for (const v of [10, 20, 30, 40, 50]) await c("admin", "POST", "/api/os", { ...NEW, value: v, quantity: 7 });   // quantidade não multiplica
  const tz = "'America/Sao_Paulo'", ms = `(date_trunc('month', now() at time zone ${tz}) at time zone ${tz})`;
  await p.exec(`update service_orders set created_at=${ms} - interval '1 second' where value=10`);            // último segundo do mês anterior: fora
  await p.exec(`update service_orders set created_at=${ms} where value=20`);                                  // primeiro instante do mês: dentro
  await p.exec(`update service_orders set created_at=${ms} + interval '1 month' where value=30`);            // início do mês seguinte: fora
  await p.exec(`update service_orders set created_at=${ms} - interval '14 months' where value=40`);          // ano anterior: só no total
  const r = (await c("admin", "GET", "/api/indicators")).body;
  assert.equal(r.total_value, 150); assert.equal(r.total_count, 5); assert.equal(r.month_value, 70); assert.equal(r.month_count, 2);   // 20 + 50
  await c("admin", "PUT", "/api/os/5", { ...NEW, value: 80 }); assert.equal((await c("admin", "GET", "/api/indicators")).body.month_value, 100);
  await c("admin", "POST", "/api/os", { ...NEW, value: 1 }); assert.equal((await c("admin", "GET", "/api/indicators")).body.month_count, 3);
});
