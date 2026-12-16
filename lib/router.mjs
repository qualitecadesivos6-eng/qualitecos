import { randomUUID } from "node:crypto";
import { HttpError as E, urgency, validateOrder, period, isDate, isTime, ALLOWED, CATS, MAX_FILE } from "./domain.mjs";
// Colunas com casts explícitos: independe do driver (datas/horas como texto, ids como número).
const OS = `o.id::int id,o.description,o.quantity,o.value::float8 value,o.deadline::text deadline,o.location,o.adhesive,o.cut,o.notes,o.priority,o.created_by::int created_by,o.created_at,o.status,o.assignee_id::int assignee_id,o.sched_date::text sched_date,to_char(o.sched_time,'HH24:MI') sched_time,o.done_by::int done_by,o.done_at,o.paid,o.paid_at,o.paid_by::int paid_by`;
const ok = (body, status = 200) => ({ status, body });
const hist = (q, os, uid, a, d = "") => q("insert into history(os_id,user_id,action,detail) values($1,$2,$3,$4)", [os, uid, a, d]);
const notify = async (q, ids, os, text) => { if (ids.length) await q("insert into notifications(user_id,os_id,text) select unnest($1::bigint[]),$2::bigint,$3", [ids, os, text]); };
const recipients = async (q, id, except) => (await q("select user_id::int u from shares where os_id=$1 union select assignee_id::int from service_orders where id=$2 and assignee_id is not null union select id::int from app_users where role='admin' and active", [id, id])).rows.map((x) => x.u).filter((x) => x !== except);
async function access(q, u, id) { // sem acesso = 404 (não revela que a OS existe)
  const o = (await q(`select ${OS} from service_orders o where o.id=$1`, [id])).rows[0];
  if (!o) throw new E(404, "OS não encontrada");
  if (u.role !== "admin" && o.assignee_id !== u.id && !(await q("select 1 from shares where os_id=$1 and user_id=$2", [id, u.id])).rows.length) throw new E(404, "OS não encontrada");
  return o;
}
export async function handle({ method, path, body = {}, user, db, auth, storage }) {
  try {
    if (!user) throw new E(401, "Faça login para continuar");
    if (user.must_change_password && path !== "/api/me" && path !== "/api/password") throw new E(403, "Troque sua senha para continuar", { must_change_password: 1 });
    const { q, tx } = db, adm = user.role === "admin", need = () => { if (!adm) throw new E(403, "Apenas o administrador pode fazer isso"); };
    // can_view_value: sem a permissão, o valor NUNCA sai do servidor (não basta esconder no navegador).
    const canVal = adm || !!user.can_view_value;
    // Pagamento (paid, paid_at, paid_by) é do administrador: para os demais, os campos são removidos aqui, no servidor.
    const mask = (o) => { let x = o; if (!adm) { const { paid, paid_at, paid_by, ...rest } = o; x = rest; } return canVal ? x : { ...x, value: null }; };
    let r; const is = (m, re) => method === m && (r = re.exec(path));
    const cfg = async () => Object.fromEntries((await q("select k,v from settings")).rows.map((x) => [x.k, +x.v]));
    const today = async () => (await q("select (now() at time zone 'America/Sao_Paulo')::date::text d")).rows[0].d;
    if (is("GET", /^\/api\/me$/)) return ok({ id: user.id, username: user.username, name: user.name, role: user.role, can_share: user.can_share, can_view_value: canVal, must_change_password: !!user.must_change_password });
    if (is("POST", /^\/api\/password$/)) {
      const cur = String(body.current ?? ""), nw = String(body.new ?? "");
      if (nw.length < 10) throw new E(400, "A nova senha precisa ter ao menos 10 caracteres");
      if (nw === cur) throw new E(400, "A nova senha deve ser diferente da atual");
      const k = "pw:" + user.username;
      if ((await q("select count(*)::int n from login_attempts where username=$1 and at>now()-interval '15 minutes'", [k])).rows[0].n >= 5) throw new E(429, "Muitas tentativas. Aguarde 15 minutos.");
      if (!(await auth.verifyPassword(user.username, cur))) { await q("insert into login_attempts(username,ip) values($1,'')", [k]); throw new E(400, "Senha atual incorreta"); }
      await q("delete from login_attempts where username=$1", [k]);
      await auth.setPassword(user.auth_id, nw); await q("update app_users set must_change_password=false where id=$1", [user.id]); return ok({ ok: 1 });
    }
    if (is("POST", /^\/api\/users$/)) {
      need(); const un = String(body.username ?? "").toLowerCase(), nm = String(body.name || un).trim(), role = body.role === "admin" ? "admin" : "user", pw = String(body.password ?? "");
      if (!/^[a-z0-9._-]{3,30}$/.test(un)) throw new E(400, "Usuário: 3 a 30 caracteres (letras minúsculas, números, ponto, hífen ou _)");
      if (pw.length < 10) throw new E(400, "A senha precisa ter ao menos 10 caracteres");
      if ((await q("select 1 from app_users where username=$1", [un])).rows.length) throw new E(409, "Usuário já existe");
      const aid = await auth.createUser(un, pw);
      try { await tx(async (t) => { await t("insert into app_users(auth_id,username,name,role) values($1,$2,$3,$4)", [aid, un, nm, role]); await t("insert into audit_log(actor_id,action,detail) values($1,'user_created',$2)", [user.id, un]); }); }
      catch (e) { await auth.deleteUser(aid).catch(() => {}); throw e; } // não deixa conta órfã no serviço de login
      return ok({ ok: 1 });
    }
    if (is("PUT", /^\/api\/users\/(\d+)$/)) {
      need(); const uid = +r[1], t0 = (await q("select id::int id,auth_id,username,role,active from app_users where id=$1", [uid])).rows[0];
      if (!t0) throw new E(404, "Funcionário não encontrado");
      const pw = body.password === undefined ? null : String(body.password);
      if (pw !== null && pw.length < 10) throw new E(400, "A senha precisa ter ao menos 10 caracteres");
      if ("active" in body && !body.active) {
        if (uid === user.id) throw new E(400, "Você não pode desativar a própria conta");
        if (t0.role === "admin" && !(await q("select 1 from app_users where role='admin' and active and id<>$1", [uid])).rows.length) throw new E(400, "É preciso manter ao menos um administrador ativo");
      }
      const aud = (t, a, d) => t("insert into audit_log(actor_id,action,detail) values($1,$2,$3)", [user.id, a, d]);
      await tx(async (t) => {
        if ("active" in body) { await t("update app_users set active=$1 where id=$2", [!!body.active, uid]); if (t0.auth_id) await auth.setBan(t0.auth_id, !body.active); await aud(t, body.active ? "user_activated" : "user_deactivated", t0.username); }
        if ("can_share" in body) { await t("update app_users set can_share=$1 where id=$2", [!!body.can_share, uid]); await aud(t, "user_permissions", `${t0.username} can_share=${!!body.can_share}`); }
        if ("can_view_value" in body) { await t("update app_users set can_view_value=$1 where id=$2", [!!body.can_view_value, uid]); await aud(t, "user_permissions", `${t0.username} can_view_value=${!!body.can_view_value}`); }
        if (pw !== null) { let aid = t0.auth_id; if (aid) await auth.setPassword(aid, pw); else { aid = await auth.createUser(t0.username, pw); await t("update app_users set auth_id=$1 where id=$2", [aid, uid]); } await t("update app_users set must_change_password=true where id=$1", [uid]); await aud(t, "password_reset", t0.username); }
      });
      return ok({ ok: 1 });
    }
    if (is("GET", /^\/api\/users$/)) return ok((await q(adm ? "select id::int id,username,name,role,active,can_share,can_view_value from app_users order by id" : "select id::int id,name from app_users where active order by name")).rows);
    if (is("GET", /^\/api\/settings$/)) return ok({ ...(await cfg()) });
    if (is("PUT", /^\/api\/settings$/)) {
      need(); const v = {}; for (const k of ["red", "orange", "yellow", "lead"]) { v[k] = Number(body[k]); if (!Number.isInteger(v[k])) throw new E(400, "Valores inválidos"); }
      if (!(0 <= v.red && v.red <= v.orange && v.orange <= v.yellow) || v.lead < 0) throw new E(400, "Use vermelho ≤ laranja ≤ amarelo e antecedência ≥ 0");
      await tx(async (t) => { for (const k in v) await t("insert into settings(k,v) values($1,$2) on conflict(k) do update set v=excluded.v", [k, String(v[k])]); await t("insert into audit_log(actor_id,action,detail) values($1,'settings',$2)", [user.id, JSON.stringify(v)]); });
      return ok({ ok: 1 });
    }
    if (is("GET", /^\/api\/notifications$/)) return ok((await q("select id::int id,os_id::int os_id,text,read::int read,created_at from notifications where user_id=$1 order by id desc limit 50", [user.id])).rows);
    if (is("POST", /^\/api\/notifications$/)) { await q("update notifications set read=true where user_id=$1", [user.id]); return ok({ ok: 1 }); }
    if (is("GET", /^\/api\/stats$/)) {
      need(); const [rows, c, t] = [(await q(`select ${OS} from service_orders o`)).rows, await cfg(), await today()];
      return ok({ total: rows.length, pendente: rows.filter((o) => o.status === "pendente").length, andamento: rows.filter((o) => o.status === "andamento").length, concluido: rows.filter((o) => o.status === "concluido").length, hoje: rows.filter((o) => o.sched_date === t && o.status !== "concluido").length, atrasados: rows.filter((o) => o.status !== "concluido" && o.deadline < t).length, urgentes: rows.filter((o) => ["orange", "red"].includes(urgency(o, c, t))).length });
    }
    if (is("GET", /^\/api\/users\/(\d+)\/activity$/)) { need(); return ok((await q("select os_id::int os_id,action,detail,created_at from history where user_id=$1 order by id desc limit 50", [+r[1]])).rows); }
    if (is("GET", /^\/api\/os$/)) {
      const [c, t] = [await cfg(), await today()];
      const rows = (await q(`select ${OS},(select count(*)::int from shares s where s.os_id=o.id and s.user_id=$1) shared from service_orders o` + (adm ? "" : " where o.assignee_id=$1 or exists(select 1 from shares s where s.os_id=o.id and s.user_id=$1)") + " order by o.deadline,o.id", [user.id])).rows;
      return ok(rows.map((o) => mask({ ...o, urgency: urgency(o, c, t) })));
    }
    if (is("GET", /^\/api\/indicators$/)) { // agregação no banco (não carrega as OS no navegador); mês no fuso de São Paulo: [dia 1 do mês, dia 1 do mês seguinte)
      const scope = adm ? "" : " where o.assignee_id=$1 or exists(select 1 from shares s where s.os_id=o.id and s.user_id=$1)";
      const x = (await q("select coalesce(sum(o.value),0)::float8 total_value,count(*)::int total_count,coalesce(sum(o.value) filter (where o.created_at>=m.s and o.created_at<m.e),0)::float8 month_value,(count(*) filter (where o.created_at>=m.s and o.created_at<m.e))::int month_count,to_char(m.s at time zone 'America/Sao_Paulo','YYYY-MM') as month_label from service_orders o cross join (select date_trunc('month',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' s,(date_trunc('month',now() at time zone 'America/Sao_Paulo') + interval '1 month') at time zone 'America/Sao_Paulo' e) m" + scope + " group by m.s,m.e", adm ? [] : [user.id])).rows[0];
      return ok({ month: x.month_label, month_count: x.month_count, total_count: x.total_count, total_value: canVal ? x.total_value : null, month_value: canVal ? x.month_value : null });
    }
    if (is("POST", /^\/api\/os$/)) {
      need(); const v = validateOrder(body);
      const id = await tx(async (t) => { const x = (await t("insert into service_orders(description,quantity,value,deadline,location,adhesive,cut,notes,priority,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id::int id", [v.description, v.quantity, v.value, v.deadline, v.location, v.adhesive, v.cut, v.notes, v.priority, user.id])).rows[0].id; await hist(t, x, user.id, "criada"); return x; });
      return ok({ id });
    }
    if (is("POST", /^\/api\/os\/(\d+)\/files\/init$/)) {
      const id = +r[1]; await access(q, user, id);
      const name = String(body.name ?? "").replace(/[\\/\x00-\x1f]/g, "_").trim().slice(0, 120), ext = (name.split(".").pop() || "").toLowerCase(), size = Number(body.size);
      if (!name.includes(".") || !ALLOWED[ext]) throw new E(400, "Tipo de arquivo não permitido");
      if (!CATS.includes(body.category)) throw new E(400, "Categoria inválida");
      if (!Number.isInteger(size) || size < 1 || size > MAX_FILE) throw new E(400, "Arquivo vazio ou acima de 15 MB");
      if ((await q("select count(*)::int n from files where os_id=$1 and uploaded", [id])).rows[0].n >= 100) throw new E(400, "Limite de 100 arquivos por OS");
      const path = `os-${id}/${randomUUID()}.${ext}`, url = await storage.signedUpload(path);
      const fid = (await q("insert into files(os_id,user_id,category,name,storage_path,size,uploaded) values($1,$2,$3,$4,$5,$6,false) returning id::int id", [id, user.id, body.category, name, path, size])).rows[0].id;
      return ok({ id: fid, upload_url: url, content_type: ALLOWED[ext] });
    }
    if (is("POST", /^\/api\/files\/(\d+)\/complete$/)) {
      const f = (await q("select id::int id,os_id::int os_id,name,storage_path,size::int size from files where id=$1 and user_id=$2 and not uploaded", [+r[1], user.id])).rows[0];
      if (!f) throw new E(404, "Arquivo não encontrado");
      await access(q, user, f.os_id);
      const info = await storage.info(f.storage_path);
      if (!info) throw new E(409, "O arquivo não chegou ao armazenamento. Envie novamente.");
      if (info.size != null && info.size !== f.size) { await storage.remove(f.storage_path).catch(() => {}); await q("delete from files where id=$1", [f.id]); throw new E(409, "Tamanho do arquivo não confere. Envie novamente."); }
      await tx(async (t) => { await t("update files set uploaded=true where id=$1", [f.id]); await hist(t, f.os_id, user.id, "arquivo anexado", f.name); await notify(t, await recipients(t, f.os_id, user.id), f.os_id, `${user.name} anexou um arquivo na OS #${f.os_id}`); });
      return ok({ ok: 1 });
    }
    if (is("GET", /^\/api\/files\/(\d+)$/) || is("DELETE", /^\/api\/files\/(\d+)$/)) {
      const f = (await q("select id::int id,os_id::int os_id,user_id::int user_id,name,storage_path from files where id=$1 and uploaded", [+r[1]])).rows[0];
      if (!f) throw new E(404, "Arquivo não encontrado");
      await access(q, user, f.os_id);
      if (method === "DELETE") {
        if (!adm && f.user_id !== user.id) throw new E(403, "Só o administrador ou quem enviou pode remover");
        await tx(async (t) => { await t("delete from files where id=$1", [f.id]); await hist(t, f.os_id, user.id, "arquivo removido", f.name); });
        await storage.remove(f.storage_path).catch((e) => console.error("objeto órfão no storage:", f.storage_path, e.message));
        return ok({ ok: 1 });
      }
      return { status: 302, body: {}, redirect: await storage.signedDownload(f.storage_path, 60, /\.(jpe?g|png|gif|webp|pdf)$/i.test(f.name) ? null : f.name) };
    }
    const m = /^\/api\/os\/(\d+)(?:\/(notes|share|status|schedule|payment)(?:\/(\d+))?)?$/.exec(path);
    if (!m) throw new E(404, "Rota inexistente");
    const id = +m[1], act = m[2], sub = m[3], o = await access(q, user, id);
    if (!act && method === "GET") {
      const [c, t, cr, asg, nl, hi, sh, fl] = [await cfg(), await today(),
        (await q("select name from app_users where id=$1", [o.created_by])).rows[0], o.assignee_id ? (await q("select name from app_users where id=$1", [o.assignee_id])).rows[0] : null,
        (await q("select n.text,n.created_at,u.name from notes n join app_users u on u.id=n.user_id where n.os_id=$1 order by n.id", [id])).rows,
        (await q("select h.action,h.detail,h.created_at,u.name from history h join app_users u on u.id=h.user_id where h.os_id=$1 order by h.id desc", [id])).rows,
        adm ? (await q("select s.user_id::int user_id,u.name,s.message,s.created_at,b.name by_name from shares s join app_users u on u.id=s.user_id join app_users b on b.id=s.shared_by where s.os_id=$1", [id])).rows : [],
        (await q("select f.id::int id,f.category,f.name,f.size::int size,f.created_at,f.user_id::int user_id,u.name uname from files f join app_users u on u.id=f.user_id where f.os_id=$1 and f.uploaded order by f.id", [id])).rows];
      await q("update notifications set read=true where user_id=$1 and os_id=$2", [user.id, id]);
      return ok({ ...mask(o), urgency: urgency(o, c, t), creator: cr.name, assignee: asg?.name ?? null, notes_list: nl, history: hi, shares: sh, files: fl });
    }
    if (!act && method === "PUT") {
      need(); const v = validateOrder(body, o.priority), ch =
 Object.keys(v).filter((k) => String(o[k]) !== String(v[k])).map((k) => `${k}: ${o[k]} → ${v[k]}`);
      await tx(async (t) => {
        await t("update service_orders set description=$1,quantity=$2,value=$3,deadline=$4,location=$5,adhesive=$6,cut=$7,notes=$8,priority=$9 where id=$10", [v.description, v.quantity, v.value, v.deadline, v.location, v.adhesive, v.cut, v.notes, v.priority, id]);
        if (ch.length) { await hist(t, id, user.id, "editada", ch.join("; ")); await notify(t, await recipients(t, id, user.id), id, `OS #${id} foi alterada`); }
      });
      return ok({ ok: 1 });
    }
    if (act === "notes" && method === "POST") {
      const text = String(body.text ?? "").trim(); if (!text) throw new E(400, "Escreva a observação");
      if (text.length > 2000) throw new E(400, "Observação longa demais (máx. 2000 caracteres)");
      await tx(async (t) => { await t("insert into notes(os_id,user_id,text) values($1,$2,$3)", [id, user.id, text]); await hist(t, id, user.id, "observação adicionada"); await notify(t, await recipients(t, id, user.id), id, `Nova observação na OS #${id} por ${user.name}`); });
      return ok({ ok: 1 });
    }
    if (act === "share" && method === "DELETE") { need(); await tx(async (t) => { await t("delete from shares where os_id=$1 and user_id=$2", [id, +sub]); await hist(t, id, user.id, "acesso removido", `usuário ${sub}`); }); return ok({ ok: 1 }); }
    if (act === "share" && method === "POST") {
      if (!adm && !user.can_share) throw new E(403, "Você não tem permissão para compartilhar");
      const ids = [...new Set((Array.isArray(body.user_ids) ? body.user_ids : []).map(Number).filter(Number.isInteger))];
      await tx(async (t) => { for (const uid of ids) { const x = await t("insert into shares(os_id,user_id,shared_by,message) select $1,id,$2,$3 from app_users where id=$4 and active and id<>$2 on conflict(os_id,user_id) do update set shared_by=excluded.shared_by,message=excluded.message,created_at=now() returning user_id", [id, user.id, String(body.message ?? "").slice(0, 500), uid]); if (x.rows.length) { await hist(t, id, user.id, "compartilhada", `com usuário ${uid}`); await notify(t, [uid], id, `${user.name} compartilhou a OS #${id} com você`); } } });
      return ok({ ok: 1 });
    }
    if (act === "status" && method === "POST") {
      if (!adm && o.assignee_id !== user.id) throw new E(403, "Apenas o responsável ou o administrador altera a situação");
      const st = body.status; if (!["pendente", "andamento", "concluido"].includes(st)) throw new E(400, "Situação inválida");
      await tx(async (t) => {
        await t(st === "concluido" ? "update service_orders set status=$1,done_by=$3,done_at=now() where id=$2" : "update service_orders set status=$1,done_by=null,done_at=null where id=$2", st === "concluido" ? [st, id, user.id] : [st, id]);
        await hist(t, id, user.id, "situação alterada", `${o.status} → ${st}`);
        if (st === "concluido") await notify(t, (await t("select id::int id from app_users where role='admin' and active and id<>$1", [user.id])).rows.map((x) => x.id), id, `OS #${id} concluída por ${user.name}`);
      });
      return ok({ ok: 1 });
    }
    if (act === "schedule" && method === "POST") {
      need(); const aid = Number(body.assignee_id);
      if (!isDate(body.date) || !isTime(body.time) || !Number.isInteger(aid)) throw new E(400, "Informe data, horário e responsável");
      if (!(await q("select 1 from app_users where id=$1 and active", [aid])).rows.length) throw new E(400, "Responsável inválido");
      const cf = (await q("select id::int id,to_char(sched_time,'HH24:MI') t from service_orders where assignee_id=$1 and sched_date=$2 and id<>$3 and status<>'concluido'", [aid, body.date, id])).rows.find((x) => period(x.t) === period(body.time));
      if (cf && !body.force) throw new E(409, `Conflito: responsável já tem a OS #${cf.id} neste período`, { conflict: 1 });
      await tx(async (t) => { await t("update service_orders set sched_date=$1,sched_time=$2,assignee_id=$3 where id=$4", [body.date, body.time, aid, id]); await hist(t, id, user.id, "agendada", `${body.date} ${body.time}, responsável ${aid}`); await notify(t, [aid], id, `OS #${id} agendada para ${body.date} às ${body.time}`); });
      return ok({ ok: 1 });
    }
    if (act === "payment" && method === "POST") { // só admin; NÃO grava em history/notifications (funcionários leem os dois) — fica só no audit_log
      need(); if (typeof body.paid !== "boolean") throw new E(400, "Informe se a OS foi paga");
      await tx(async (t) => {
        await t(body.paid ? "update service_orders set paid=true,paid_at=now(),paid_by=$2 where id=$1" : "update service_orders set paid=false,paid_at=null,paid_by=null where id=$1", body.paid ? [id, user.id] : [id]);
        await t("insert into audit_log(actor_id,action,detail) values($1,$2,$3)", [user.id, body.paid ? "os_paid" : "os_unpaid", `OS #${id}`]);
      });
      return ok({ ok: 1 });
    }
    if (!act && method === "DELETE") { // só admin; apaga a OS e, em cascata, observações, histórico, compartilhamentos, notificações e registros de arquivos
      need();
      const paths = (await q("select storage_path from files where os_id=$1", [id])).rows.map((x) => x.storage_path);
      await tx(async (t) => { await t("delete from service_orders where id=$1", [id]); await t("insert into audit_log(actor_id,action,detail) values($1,'os_deleted',$2)", [user.id, `OS #${id}: ${o.description}`.slice(0, 300)]); });
      for (const p of paths) await storage.remove(p).catch((e) => console.error("objeto órfão no storage:", p, e.message));
      return ok({ ok: 1 });
    }
    throw new E(405, "Método não permitido");
  } catch (e) {
    if (e instanceof E) return { status: e.status, body: { error: e.message, ...e.extra } };
    console.error("ERRO", e); return { status: 500, body: { error: "Erro interno" } };
  }
}
