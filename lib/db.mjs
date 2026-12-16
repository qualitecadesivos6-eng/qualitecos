import pg from "pg"; import { sslConfig } from "./ssl.mjs";
let pool;
/** {q, tx}: q(sql, params) -> {rows}; tx(fn) roda fn(q) numa transação. */
export function db(){
  pool??=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:sslConfig(),max:3}); // TODO (RC): validar certificado
  return{q:(s,a)=>pool.query(s,a),tx:async fn=>{const c=await pool.connect();try{await c.query("begin");const r=await fn((s,a)=>c.query(s,a));await c.query("commit");return r}catch(e){await c.query("rollback");throw e}finally{c.release()}}};
}
