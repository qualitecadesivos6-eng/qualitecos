// Cliente das rotas /api/* do back-end existente (cookies HttpOnly: nenhum token passa pelo JavaScript).
export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data; }
}
let onAuthLost = () => {};
export const setAuthLost = (fn) => { onAuthLost = fn; };

export async function api(path, method = 'GET', body) {
  let r;
  try {
    // O back-end exige Content-Type JSON em qualquer método diferente de GET.
    r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError('Sem conexão com o servidor. Verifique sua internet.', 0); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') onAuthLost();
  if (!r.ok) throw new ApiError(j.error || `Erro inesperado (${r.status})`, r.status, j);
  return j;
}
