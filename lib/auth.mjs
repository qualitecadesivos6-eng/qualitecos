// Supabase Auth via API REST (sem dependências). Sessão = cookies HttpOnly; tokens nunca vão no corpo das respostas.
import { HttpError as E } from "./domain.mjs";
export const emailOf = (u) => `${u}@qualitec.internal`; // login por usuário; o e-mail é só um identificador interno
const parseCookies = (h) => Object.fromEntries(String(h || "").split(";").map((s) => s.trim().split(/=(.*)/s)).filter((x) => x[0] && x[1] !== undefined).map(([k, v]) => [k, decodeURIComponent(v)]));
const cookie = (n, v, age) => `${n}=${encodeURIComponent(v)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;
const setSession = (t) => [cookie("sid", t.access_token, t.expires_in || 3600), cookie("rt", t.refresh_token, 1209600)];
const clearSession = () => [cookie("sid", "", 0), cookie("rt", "", 0)];
const env = (c) => c.env ?? process.env;
async function gt(ctx, path, { method = "POST", key, token, body } = {}) {
  const r = await (ctx.fetch ?? globalThis.fetch)(env(ctx).SUPABASE_URL + path, { method, headers: { apikey: key, Authorization: "Bearer " + (token || key), "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) };
}
const grant = (ctx, un, pw) => gt(ctx, "/auth/v1/token?grant_type=password", { key: env(ctx).SUPABASE_ANON_KEY, body: { email: emailOf(un), password: pw } });
export async function login(body, ctx, ip = "") {
  const { q } = ctx, un = String(body.username ?? "").toLowerCase().slice(0, 60), pw = String(body.password ?? "").slice(0, 200);
  const f = (await q("select (select count(*) from login_attempts where username=$1 and at>now()-interval '15 minutes')::int u,(select count(*) from login_attempts where ip=$2 and at>now()-interval '15 minutes')::int i", [un, ip])).rows[0];
  if (f.u >= 5 || f.i >= 30) return { status: 429, body: { error: "Muitas tentativas. Aguarde 15 minutos." } };
  const fail = async () => { await q("insert into login_attempts(username,ip) values($1,$2)", [un, ip]); return { status: 401, body: { error: "Usuário ou senha incorretos" } }; };
  const u = (await q("select id::int id,auth_id,must_change_password from app_users where username=$1 and active", [un])).rows[0];
  if (!u || !u.auth_id || !pw) return fail();
  const r = await grant(ctx, un, pw);
  if (!r.ok || r.j.user?.id !== u.auth_id) return fail();
  await q("delete from login_attempts where username=$1 or at<now()-interval '1 day'", [un]);
  return { status: 200, body: { ok: 1, must_change_password: u.must_change_password }, cookies: setSession(r.j) };
}
export async function session(req, ctx) {
  const ck = parseCookies(req.headers.cookie); let id, cookies;
  if (ck.sid) { const r = await gt(ctx, "/auth/v1/user", { method: "GET", key: env(ctx).SUPABASE_ANON_KEY, token: ck.sid }); if (r.ok) id = r.j.id; }
  if (!id && ck.rt) { const r = await gt(ctx, "/auth/v1/token?grant_type=refresh_token", { key: env(ctx).SUPABASE_ANON_KEY, body: { refresh_token: ck.rt } }); if (r.ok && r.j.user?.id) { id = r.j.user.id; cookies = setSession(r.j); } else cookies = clearSession(); }
  if (!id) return { user: null, cookies };
  // a conta é conferida no banco a cada requisição: desativar um funcionário bloqueia na hora
  const u = (await ctx.q("select id::int id,auth_id,username,name,role,can_share,can_view_value,must_change_password from app_users where auth_id=$1 and active", [id])).rows[0];
  return { user: u || null, cookies };
}
export async function logout(req, ctx) {
  const ck = parseCookies(req.headers.cookie);
  if (ck.sid) await gt(ctx, "/auth/v1/logout", { key: env(ctx).SUPABASE_ANON_KEY, token: ck.sid }).catch(() => {});
  return { status: 200, body: { ok: 1 }, cookies: clearSession() };
}
export function adminApi(ctx) { // usa a chave de serviço: só no servidor
  const A = (path, method, body) => gt(ctx, path, { method, key: env(ctx).SUPABASE_SERVICE_ROLE_KEY, body });
  const must = (r, msg) => { if (!r.ok) throw new E(502, msg); };
  return {
    async createUser(un, pw) { const r = await A("/auth/v1/admin/users", "POST", { email: emailOf(un), password: pw, email_confirm: true }); if (r.j.error_code === "email_exists") throw new E(409, "Usuário já existe"); must(r, "Falha ao criar a conta no serviço de autenticação"); return r.j.id; },
    async deleteUser(id) { await A(`/auth/v1/admin/users/${id}`, "DELETE"); },
    async setPassword(id, pw) { must(await A(`/auth/v1/admin/users/${id}`, "PUT", { password: pw }), "Falha ao trocar a senha"); },
    async setBan(id, banned) { must(await A(`/auth/v1/admin/users/${id}`, "PUT", { ban_duration: banned ? "876000h" : "none" }), "Falha ao atualizar a conta"); },
    async verifyPassword(un, pw) { return (await grant(ctx, un, pw)).ok; },
  };
}
