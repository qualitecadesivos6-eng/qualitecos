// Supabase Storage via REST (chave de serviço, só no servidor). Bucket PRIVADO: nada é público; o navegador só recebe links assinados de curta duração.
import { HttpError as E } from "./domain.mjs";
const enc = (p) => p.split("/").map(encodeURIComponent).join("/");
export function storage(ctx) {
  const e = ctx.env ?? process.env, B = e.SUPABASE_BUCKET || "os-files", base = e.SUPABASE_URL + "/storage/v1", f = ctx.fetch ?? globalThis.fetch;
  const call = async (path, { method = "GET", body, type } = {}) => { const r = await f(base + path, { method, headers: { apikey: e.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + e.SUPABASE_SERVICE_ROLE_KEY, ...(type ? { "Content-Type": type } : {}) }, body }); return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }; };
  const js = (o) => ({ body: JSON.stringify(o), type: "application/json" }), must = (r, m) => { if (!r.ok) throw new E(502, m); };
  return {
    async signedUpload(p) { const r = await call(`/object/upload/sign/${B}/${enc(p)}`, { method: "POST", ...js({}) }); must(r, "Falha ao preparar o envio"); return base + r.j.url; },
    async signedDownload(p, secs = 60, dl) { const r = await call(`/object/sign/${B}/${enc(p)}`, { method: "POST", ...js({ expiresIn: secs }) }); must(r, "Falha ao gerar o link do arquivo"); return base + r.j.signedURL + (dl ? `&download=${encodeURIComponent(dl)}` : ""); },
    async info(p) { const r = await call(`/object/info/${B}/${enc(p)}`); if (r.status === 404 || r.status === 400) return null; must(r, "Falha ao consultar o arquivo"); return { size: r.j.size ?? r.j.metadata?.size ?? null }; },
    async remove(p) { const r = await call(`/object/${B}/${enc(p)}`, { method: "DELETE" }); if (!r.ok && r.status !== 404) throw new Error("remove " + r.status); },
    async put(p, buf, type) { must(await call(`/object/${B}/${enc(p)}`, { method: "POST", body: buf, type }), "Falha ao enviar o arquivo"); },
  };
}
