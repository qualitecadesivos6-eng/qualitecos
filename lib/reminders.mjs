// Rotina agendada (Vercel Cron): avisos de horário próximo e atraso (sem repetir) + limpeza de pendências.
export async function runReminders({ q, tx }) {
  const lead = Number((await q("select v from settings where k='lead'")).rows[0]?.v ?? 60);
  const soon = (await q("select id::int id,assignee_id::int assignee_id,sched_date::text d,to_char(sched_time,'HH24:MI') t from service_orders where status<>'concluido' and sched_date is not null and ((sched_date+sched_time) at time zone 'America/Sao_Paulo') between now() and now()+make_interval(mins => $1::int)", [lead])).rows;
  const late = (await q("select id::int id,assignee_id::int assignee_id,deadline::text deadline from service_orders where status<>'concluido' and deadline<(now() at time zone 'America/Sao_Paulo')::date")).rows;
  const adm = (await q("select id::int id from app_users where role='admin' and active")).rows.map((x) => x.id); let created = 0;
  const once = (o, kind, key, text) => tx(async (t) => {
    if (!(await t("insert into reminders(os_id,kind,key) values($1,$2,$3) on conflict do nothing returning os_id", [o.id, kind, key])).rows.length) return;
    await t("insert into notifications(user_id,os_id,text) select unnest($1::bigint[]),$2::bigint,$3", [[...new Set([...adm, ...(o.assignee_id ? [o.assignee_id] : [])])], o.id, text]); created++;
  });
  for (const o of soon) await once(o, "soon", o.d + o.t, `OS #${o.id} está agendada para às ${o.t}`);
  for (const o of late) await once(o, "late", o.deadline, `OS #${o.id} está atrasada (prazo ${o.deadline})`);
  return { created };
}
export async function cleanup({ q, storage }) {
  const rows = (await q("select id::int id,storage_path from files where not uploaded and storage_path not like 'legacy/%' and created_at<now()-interval '1 day'")).rows; let removed = 0;
  for (const f of rows) { try { await storage.remove(f.storage_path); await q("delete from files where id=$1 and not uploaded", [f.id]); removed++; } catch (e) { console.error("limpeza falhou", f.id, e.message); } }
  await q("delete from login_attempts where at<now()-interval '1 day'");
  return { removed };
}
