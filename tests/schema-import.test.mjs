import { tmpdir } from "node:os";
import { join } from "node:path";

import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { importSqlite } from "../scripts/import-lib.mjs";

const SQL = ["0001_init", "0002_auth"].map((n) => readFileSync(new URL(`../supabase/migrations/${n}.sql`, import.meta.url), "utf8")).join("\n");
const fresh = async () => { const db = new PGlite(); await db.exec(SQL); return db; };
const mkLegacy = () => {
  const p = join(tmpdir(), `legacy_${process.pid}_${Math.random().toString(36).slice(2)}.db`).replaceAll("\\", "/");
  execFileSync("python3", ["-c", `import os;os.environ['DB']='${p}';import sys;sys.path.insert(0,'legacy');import server;server.seed()`]);
  return p;
};
const rejects = (db, sql) => assert.rejects(() => db.query(sql));

test("importa o banco v0.3 preservando ids e relações", async () => {
  const db = await fresh(), p = mkLegacy();
  const r = await importSqlite({ sqlitePath: p, q: (s, a) => db.query(s, a) });
  assert.equal(r.committed, true);
  const n = async (t) => (await db.query(`select count(*)::int n from ${t}`)).rows[0].n;
  assert.equal(await n("app_users"), 3); assert.equal(await n("service_orders"), 5);
  assert.equal(await n("shares"), 5); assert.equal(await n("files"), 3);
  assert.deepEqual((await db.query("select id from service_orders order by id")).rows.map((x) => x.id), [1, 2, 3, 4, 5]);
  const o = (await db.query("select * from service_orders where id=1")).rows[0];
  assert.equal(o.adhesive, "laminado"); assert.equal(o.status, "pendente");
  assert.equal((await db.query("select count(*)::int n from files where uploaded=false")).rows[0].n, 3);
  assert.ok((await db.query("select bool_and(must_change_password) b from app_users")).rows[0].b, "contas importadas exigem nova senha");
  // próxima OS continua a numeração (sequência ajustada)
  const nx = await db.query("insert into service_orders(description,deadline,adhesive,cut,created_by) values('nova','2030-01-01','nenhum','sem',1) returning id");
  assert.equal(Number(nx.rows[0].id), 6);
});

test("dry-run não grava nada", async () => {
  const db = await fresh(), p = mkLegacy();
  const r = await importSqlite({ sqlitePath: p, q: (s, a) => db.query(s, a), dryRun: true });
  assert.equal(r.committed, false);
  assert.equal((await db.query("select count(*)::int n from service_orders")).rows[0].n, 0);
});

test("recusa importar em destino com dados (não destrutivo)", async () => {
  const db = await fresh(), p = mkLegacy();
  await importSqlite({ sqlitePath: p, q: (s, a) => db.query(s, a) });
  await assert.rejects(() => importSqlite({ sqlitePath: p, q: (s, a) => db.query(s, a) }), /Destino não está vazio/);
  assert.equal((await db.query("select count(*)::int n from service_orders")).rows[0].n, 5);
});

test("restrições do esquema barram dados inválidos", async () => {
  const db = await fresh();
  await db.exec("insert into app_users(username,name,role) values('admin','Adm','admin')");
  const base = "insert into service_orders(description,deadline,adhesive,cut,created_by";
  await rejects(db, `${base}) values('x','2030-01-01','tinta','sem',1)`);            // adesivo inválido
  await rejects(db, `${base}) values('x','2030-01-01','nenhum','talvez',1)`);        // recorte inválido
  await rejects(db, `${base}) values('  ','2030-01-01','nenhum','sem',1)`);          // descrição vazia
  await rejects(db, `${base},sched_date) values('x','2030-01-01','nenhum','sem',1,'2030-01-02')`); // data sem hora
  await rejects(db, `${base},done_at) values('x','2030-01-01','nenhum','sem',1,now())`);           // conclusão sem estar concluída
  await rejects(db, "insert into app_users(username,name) values('Maiuscula','x')");  // username precisa ser minúsculo
  await db.exec(`${base}) values('ok','2030-01-01','nenhum','sem',1)`);
});

test("RLS ligado em todas as tabelas", async () => {
  const db = await fresh();
  const r = await db.query("select relname from pg_class where relkind='r' and relnamespace='public'::regnamespace and not relrowsecurity");
  assert.deepEqual(r.rows, []);
});
