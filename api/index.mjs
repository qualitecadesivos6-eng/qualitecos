import { handle } from "../lib/router.mjs"; import { db } from "../lib/db.mjs"; import { session, login, logout, adminApi } from "../lib/auth.mjs"; import { storage } from "../lib/storage.mjs";
export default async function (req, res) {
  let out;
  try {
    const d = db(), ctx = { ...d, fetch: globalThis.fetch, env: process.env }, path = new URL(req.url, "http://x").pathname, body = req.body && typeof req.body === "object" ? req.body : {};
    if (req.method !== "GET" && !/application\/json/i.test(req.headers["content-type"] || "")) out = { status: 415, body: { error: "Content-Type inválido" } }; // barra formulários de outros sites (CSRF)
    else if (req.method === "POST" && path === "/api/login") out = await login(body, ctx, String(req.headers["x-forwarded-for"] || "").split(",")[0].trim());
    else if (req.method === "POST" && path === "/api/logout") out = await logout(req, ctx);
    else { const s = await session(req, ctx); out = { ...(await handle({ method: req.method, path, body, user: s.user, db: d, auth: adminApi(ctx), storage: storage(ctx) })), cookies: s.cookies }; }
  } catch (e) { console.error("ERRO", e); out = { status: 503, body: { error: "Serviço indisponível. Tente novamente." } }; }
  if (out.cookies) res.setHeader("Set-Cookie", out.cookies);
  if (out.redirect) res.setHeader("Location", out.redirect);
  res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Content-Type-Options", "nosniff"); res.status(out.status).json(out.body);
}
