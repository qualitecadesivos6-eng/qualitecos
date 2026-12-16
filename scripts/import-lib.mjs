// Importa o banco SQLite do Qualitec v0.3 para o PostgreSQL. SOMENTE LEITURA no SQLite; recusa-se a rodar em banco destino com dados.
import { DatabaseSync } from "node:sqlite";

const TABLES = ["app_users","service_orders","shares","notes","history","files","reminders","notifications","audit_log"];
const ts = (v, tz) => (v ? `${String(v).replace(" ", "T")}${tz}` : null);
const nul = (v) => (v === undefined || v === "" ? null : v);

/** q(sql, params) -> Promise<{rows}>. begin/commit/rollback são feitos por quem chama via q("begin") etc. */
export async function importSqlite({ sqlitePath, q, tz = "-03:00", dryRun = false, log = () => {} }) {
  const src = new DatabaseSync(sqlitePath, { readOnly: true });
  const all = (sql) => src.prepare(sql).all();
  const counts = {};
  for (const t of TABLES) {
    const n = Number((await q(`select count(*)::int n from ${t}`)).rows[0].n);
    if (n > 0) throw new Error(`Destino não está vazio (${t} tem ${n} linhas). Importação cancelada, nada foi alterado.`);
  }
  await q("begin");
  try {
    const ins = async (table, cols, rows) => {
      for (const r of rows) {
        await q(`insert into ${table}(${cols.join(",")}) overriding system value values(${cols.map((_, i) => `$${i + 1}`).join(",")})`, cols.map((c) => r[c]));
      }
      counts[table] = rows.length;
      if (cols.includes("id") && rows.length) await q(`select setval(pg_get_serial_sequence('${table}','id'), (select max(id) from ${table}))`);
    };
    await ins("app_users", ["id","username","name","role","active","can_share","must_change_password"],
      all("select * from users").map((u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, active: !!u.active, can_share: !!u.can_share, must_change_password: true })));
    await ins("service_orders", ["id","description","quantity","value","deadline","location","adhesive","cut","notes","created_by","created_at","status","assignee_id","sched_date","sched_time","done_by","done_at"],
      all("select * from os").map((o) => ({ id: o.id, description: o.description, quantity: o.quantity ?? 1, value: o.value ?? 0, deadline: o.deadline, location: o.location ?? "", adhesive: o.adhesive, cut: o.cut, notes: o.notes ?? "", created_by: o.created_by, created_at: ts(o.created_at, tz), status: o.status, assignee_id: nul(o.assignee_id), sched_date: nul(o.sched_date), sched_time: nul(o.sched_time), done_by: o.status === "concluido" ? nul(o.done_by) : null, done_at: o.status === "concluido" ? ts(o.done_at, tz) : null })));
    await ins("shares", ["os_id","user_id","shared_by","message","created_at"],
      all("select * from shares").map((s) => ({ os_id: s.os_id, user_id: s.user_id, shared_by: s.shared_by, message: s.message ?? "", created_at: ts(s.created_at, tz) })));
    await ins("notes", ["id","os_id","user_id","text","created_at"], all("select * from notes").map((n) => ({ ...n, created_at: ts(n.created_at, tz) })));
    await ins("history", ["id","os_id","user_id","action","detail","created_at"], all("select * from history").map((h) => ({ ...h, detail: h.detail ?? "", created_at: ts(h.created_at, tz) })));
    await ins("files", ["id","os_id","user_id","category","name","storage_path","size","uploaded","created_at"],
      all("select * from files").map((f) => ({ id: f.id, os_id: f.os_id, user_id: f.user_id, category: f.category, name: f.name, storage_path: `legacy/${f.path}`, size: f.size, uploaded: false, created_at: ts(f.created_at, tz) })));
    await ins("reminders", ["os_id","kind","key"], all("select * from reminders"));
    await ins("notifications", ["id","user_id","os_id","text","read","created_at"], all("select * from notifications").map((n) => ({ ...n, read: !!n.read, created_at: ts(n.created_at, tz) })));
    for (const s of all("select * from settings")) await q("insert into settings(k,v) values($1,$2) on conflict(k) do update set v=excluded.v", [s.k, String(s.v)]);
    counts.settings = all("select * from settings").length;
    log(counts);
    await q(dryRun ? "rollback" : "commit");
    return { counts, committed: !dryRun, pendingFiles: counts.files ?? 0 };
  } catch (e) { await q("rollback"); throw e; } finally { src.close(); }
}
