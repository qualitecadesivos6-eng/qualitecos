// Migra anexos da v0.3 (pasta uploads/) para o Storage. Idempotente: só pega files.uploaded=false. Confere o tamanho antes e depois.
import { randomUUID } from "node:crypto"; import { ALLOWED } from "./domain.mjs";
export async function migrateFiles({ q, storage, read, dryRun = false }) {
  const rows = (await q("select id::int id,os_id::int os_id,storage_path,size::int size from files where not uploaded order by id")).rows;
  const rep = { total: rows.length, migrated: 0, missing: [], mismatch: [] };
  for (const f of rows) {
    const src = f.storage_path.split("/").pop(), ext = src.split(".").pop().toLowerCase(); let buf;
    try { buf = await read(src); } catch { rep.missing.push(f.id); continue; }
    if (buf.length !== f.size || !ALLOWED[ext]) { rep.mismatch.push(f.id); continue; }
    if (!dryRun) {
      const path = `os-${f.os_id}/${randomUUID()}.${ext}`;
      await storage.put(path, buf, ALLOWED[ext]);
      const info = await storage.info(path);
      if (!info || (info.size != null && info.size !== f.size)) { await storage.remove(path).catch(() => {}); rep.mismatch.push(f.id); continue; }
      await q("update files set storage_path=$1,uploaded=true where id=$2 and not uploaded", [path, f.id]);
    }
    rep.migrated++;
  }
  return rep;
}
