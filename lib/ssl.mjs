// Conexão com o banco: valida o certificado. Cole em DATABASE_CA o certificado do Supabase (Settings > Database > SSL).
export function sslConfig(env = process.env) {
  if (env.DATABASE_CA) return { ca: env.DATABASE_CA.replace(/\\n/g, "\n"), rejectUnauthorized: true };
  if (env.DATABASE_SSL_INSECURE === "1") { console.warn("AVISO: conexão com o banco SEM validar o certificado (só para testes)."); return { rejectUnauthorized: false }; }
  return { rejectUnauthorized: true };
}
