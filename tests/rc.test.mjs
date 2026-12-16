import test from "node:test"; import assert from "node:assert/strict";
import { sslConfig } from "../lib/ssl.mjs"; import { runReminders, cleanup } from "../lib/reminders.mjs"; import { validateOrder, HttpError } from "../lib/domain.mjs"; import { handle } from "../lib/router.mjs";
test("TLS do banco: valida por padrão; inseguro só por opt-in explícito", () => {
  assert.equal(sslConfig({}).rejectUnauthorized, true);
  assert.deepEqual(sslConfig({ DATABASE_CA: "-----BEGIN-----\\nabc" }), { ca: "-----BEGIN-----\nabc", rejectUnauthorized: true });
  const w = console.warn; console.warn = () => {}; assert.equal(sslConfig({ DATABASE_SSL_INSECURE: "1" }).rejectUnauthorized, false); console.warn = w;
});
function fq() {
  const st = { rem: new Set(), notif: [], del: [], files: [{ id: 5, storage_path: "os-1/a.png" }] };
  const q = async (sql, a) => {
    if (/select v from settings/.test(sql)) return { rows: [{ v: "60" }] };
    if (/sched_date is not null/.test(sql)) return { rows: [{ id: 1, assignee_id: 2, d: "2026-12-15", t: "14:00" }] };
    if (/deadline<\(now\(\)/.test(sql)) return { rows: [{ id: 3, assignee_id: null, deadline: "2026-12-10" }] };
    if (/role='admin' and active/.test(sql)) return { rows: [{ id: 1 }] };
    if (/insert into reminders/.test(sql)) { const k = a.join("|"); if (st.rem.has(k)) return { rows: [] }; st.rem.add(k); return { rows: [{ os_id: a[0] }] }; }
    if (/insert into notifications/.test(sql)) { st.notif.push([a[0], a[2]]); return { rows: [] }; }
    if (/from files where not uploaded/.test(sql)) return { rows: st.files };
    if (/delete from files/.test(sql)) { st.del.push(a[0]); return { rows: [] }; }
    if (/delete from login_attempts/.test(sql)) return { rows: [] };
    throw new Error("SQL não previsto: " + sql);
  };
  return { st, q, tx: async (f) => f(q) };
}
test("lembretes: avisa horário próximo e atraso, sem repetir", async () => {
  const d = fq(); assert.deepEqual(await runReminders(d), { created: 2 });
  assert.deepEqual(d.st.notif, [[[1, 2], "OS #1 está agendada para às 14:00"], [[1], "OS #3 está atrasada (prazo 2026-12-10)"]]);
  assert.deepEqual(await runReminders(d), { created: 0 }); assert.equal(d.st.notif.length, 2);
});
test("limpeza: remove envios nunca confirmados do Storage e do banco", async () => {
  const d = fq(), rm = []; assert.deepEqual(await cleanup({ q: d.q, storage: { remove: async (p) => rm.push(p) } }), { removed: 1 }); assert.deepEqual([rm, d.st.del], [["os-1/a.png"], [5]]);
});
test("limites de tamanho de texto", () => {
  const ok = { description: "x", deadline: "2030-01-01", adhesive: "nenhum", cut: "sem" };
  assert.ok(validateOrder({ ...ok, description: "x".repeat(200) })); for (const bad of [{ description: "x".repeat(201) }, { location: "x".repeat(201) }, { notes: "x".repeat(2001) }]) assert.throws(() => validateOrder({ ...ok, ...bad }), HttpError);
});
test("troca de senha: bloqueia após 5 tentativas erradas", async () => {
  let n = 0; const q = async (sql) => /count\(\*\)::int n/.test(sql) ? { rows: [{ n }] } : (/insert into login_attempts/.test(sql) && n++, { rows: [] });
  const u = { id: 1, role: "user", username: "ana", auth_id: "u1", must_change_password: false }, auth = { verifyPassword: async () => false };
  const go = () => handle({ method: "POST", path: "/api/password", body: { current: "errada", new: "senha-nova-123" }, user: u, db: { q }, auth });
  for (let i = 0; i < 5; i++) assert.equal((await go()).status, 400); assert.equal((await go()).status, 429);
});
