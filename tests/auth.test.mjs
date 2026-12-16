// Testa lib/auth.mjs e as regras de contas contra uma SIMULAÇÃO do Supabase Auth e do banco (não é o serviço real).
import test from "node:test"; import assert from "node:assert/strict";
import { login, session, logout } from "../lib/auth.mjs"; import { handle } from "../lib/router.mjs";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "svc" };
function fake() {
  const st = { users: [{ id: 1, auth_id: "u1", username: "ana", name: "Ana", role: "user", can_share: true, must_change_password: false, active: true }], att: [] };
  const q = async (sql, a) => {
    if (/count\(\*\) from login_attempts/.test(sql)) return { rows: [{ u: st.att.filter((x) => x.u === a[0]).length, i: st.att.filter((x) => x.i === a[1]).length }] };
    if (/insert into login_attempts/.test(sql)) { st.att.push({ u: a[0], i: a[1] }); return { rows: [] }; }
    if (/delete from login_attempts/.test(sql)) { st.att = st.att.filter((x) => x.u !== a[0]); return { rows: [] }; }
    if (/from app_users where username=\$1 and active/.test(sql)) return { rows: st.users.filter((x) => x.username === a[0] && x.active) };
    if (/from app_users where auth_id=\$1 and active/.test(sql)) return { rows: st.users.filter((x) => x.auth_id === a[0] && x.active) };
    throw new Error("SQL não previsto: " + sql);
  };
  const S = { pw: { "ana@qualitec.internal": { id: "u1", pw: "senha-correta-1" } }, good: new Set(["AT_u1"]), rt: new Set(["RT_u1"]), logouts: 0 };
  const res = (s, j) => ({ ok: s < 300, status: s, json: async () => j });
  const f = async (url, o = {}) => {
    const p = url.replace(ENV.SUPABASE_URL, ""), b = o.body ? JSON.parse(o.body) : {};
    if (p.startsWith("/auth/v1/token?grant_type=password")) { const u = S.pw[b.email]; return u && u.pw === b.password ? res(200, { access_token: "AT_" + u.id, refresh_token: "RT_" + u.id, expires_in: 3600, user: { id: u.id } }) : res(400, {}); }
    if (p.startsWith("/auth/v1/token?grant_type=refresh_token")) { if (!S.rt.has(b.refresh_token)) return res(400, {}); S.good.add("AT2_u1"); return res(200, { access_token: "AT2_u1", refresh_token: "RT2_u1", expires_in: 3600, user: { id: "u1" } }); }
    if (p === "/auth/v1/user") { const t = o.headers.Authorization.slice(7); return S.good.has(t) ? res(200, { id: t.split("_")[1] }) : res(401, {}); }
    if (p === "/auth/v1/logout") { S.logouts++; return res(204, {}); }
    return res(404, {});
  };
  return { st, S, ctx: { q, fetch: f, env: ENV } };
}
const req = (cookie) => ({ headers: { cookie } });
test("login correto: cookies HttpOnly/Secure/Strict e tokens fora do corpo", async () => {
  const { ctx } = fake(), r = await login({ username: "Ana", password: "senha-correta-1" }, ctx, "1.1.1.1");
  assert.equal(r.status, 200); assert.ok(!JSON.stringify(r.body).includes("AT_"));
  assert.equal(r.cookies.length, 2); for (const c of r.cookies) assert.match(c, /HttpOnly; Secure; SameSite=Strict/);
});
test("senha errada, usuário inexistente e conta inativa: mesma resposta", async () => {
  const { ctx, st } = fake(); st.users.push({ ...st.users[0], id: 2, username: "off", auth_id: "u2", active: false });
  const rs = [await login({ username: "ana", password: "x" }, ctx), await login({ username: "ninguem", password: "x" }, ctx), await login({ username: "off", password: "senha-correta-1" }, ctx)];
  for (const r of rs) { assert.equal(r.status, 401); assert.equal(r.body.error, "Usuário ou senha incorretos"); assert.equal(r.cookies, undefined); }
});
test("bloqueia após 5 falhas, mesmo com a senha certa", async () => {
  const { ctx } = fake(); for (let i = 0; i < 5; i++) await login({ username: "ana", password: "errada" }, ctx);
  assert.equal((await login({ username: "ana", password: "senha-correta-1" }, ctx)).status, 429);
});
test("sessão: válida, renovada, inválida, adulterada e conta desativada", async () => {
  const { ctx, st } = fake();
  let s = await session(req("sid=AT_u1; rt=RT_u1"), ctx); assert.equal(s.user.username, "ana"); assert.equal(s.cookies, undefined);
  s = await session(req("sid=AT_FALSO; rt=RT_u1"), ctx); assert.equal(s.user.username, "ana"); assert.ok(s.cookies.some((c) => c.startsWith("sid=AT2_u1")));
  s = await session(req("sid=AT_FALSO; rt=RT_ruim"), ctx); assert.equal(s.user, null); assert.ok(s.cookies.every((c) => /Max-Age=0/.test(c)));
  assert.equal((await session(req(""), ctx)).user, null);
  st.users[0].active = false; assert.equal((await session(req("sid=AT_u1"), ctx)).user, null);
});
test("logout revoga no serviço e limpa os cookies", async () => {
  const { ctx, S } = fake(), r = await logout(req("sid=AT_u1"), ctx); assert.equal(S.logouts, 1); assert.ok(r.cookies.every((c) => /Max-Age=0/.test(c)));
});
const boom = { q: async () => { throw new Error("não deveria tocar no banco"); }, tx: async () => { throw new Error("tx"); } };
test("troca de senha obrigatória bloqueia o resto; funcionário não cria contas", async () => {
  const u = { id: 1, role: "user", name: "A", must_change_password: true };
  const r = await handle({ method: "GET", path: "/api/os", user: u, db: boom }); assert.equal(r.status, 403); assert.equal(r.body.must_change_password, 1);
  const r2 = await handle({ method: "POST", path: "/api/users", body: { username: "x", password: "senha-longa-123" }, user: { ...u, must_change_password: false }, db: boom }); assert.equal(r2.status, 403);
});
test("criação de conta: sucesso e compensação quando o banco falha", async () => {
  const log = [], auth = { createUser: async (u) => { log.push("create:" + u); return "aid-1"; }, deleteUser: async (id) => { log.push("delete:" + id); } };
  const adm = { id: 1, role: "admin", name: "Adm" }, body = { username: "bia", name: "Bia", password: "senha-longa-123" }, q = async () => ({ rows: [] });
  let r = await handle({ method: "POST", path: "/api/users", body, user: adm, db: { q, tx: async (f) => f(async () => ({ rows: [] })) }, auth }); assert.equal(r.status, 200);
  r = await handle({ method: "POST", path: "/api/users", body, user: adm, db: { q, tx: async () => { throw new Error("falha"); } }, auth }); assert.equal(r.status, 500);
  assert.deepEqual(log, ["create:bia", "create:bia", "delete:aid-1"]);
  assert.equal((await handle({ method: "POST", path: "/api/users", body: { ...body, password: "curta" }, user: adm, db: { q }, auth })).status, 400);
});
test("não desativa a si mesmo nem o último administrador", async () => {
  const adm = { id: 1, role: "admin", name: "Adm" }, auth = {};
  const mk = (row, others) => ({ q: async (s) => ({ rows: /select 1 from app_users/.test(s) ? others : [row] }), tx: async (f) => f(async () => ({ rows: [] })) });
  let r = await handle({ method: "PUT", path: "/api/users/1", body: { active: false }, user: adm, db: mk({ id: 1, role: "admin", active: true, username: "admin" }, []), auth }); assert.equal(r.status, 400);
  r = await handle({ method: "PUT", path: "/api/users/2", body: { active: false }, user: adm, db: mk({ id: 2, role: "admin", active: true, username: "b" }, []), auth }); assert.equal(r.status, 400);
});
