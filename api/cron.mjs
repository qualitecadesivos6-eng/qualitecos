import { timingSafeEqual } from "node:crypto"; import { runReminders, cleanup } from "../lib/reminders.mjs"; import { db } from "../lib/db.mjs"; import { storage } from "../lib/storage.mjs";
export default async function (req, res) {
  const s = process.env.CRON_SECRET || "", got = String(req.headers.authorization || ""), want = "Bearer " + s;
  if (!s || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return res.status(401).json({ error: "não autorizado" });
  try { const d = db(); res.status(200).json({ ...(await runReminders(d)), ...(await cleanup({ q: d.q, storage: storage({}) })) }); }
  catch (e) { console.error("cron", e); res.status(500).json({ error: "falha" }); }
}
