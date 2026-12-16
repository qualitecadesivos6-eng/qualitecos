// Utilitários e ícones (SVG embutido: o CSP do projeto só permite recursos do próprio domínio).
const S = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
const I = {
  money: '<path d="M11.8 10.9c-2.3-.6-3-1.2-3-2.1 0-1.1 1-1.8 2.7-1.8 1.8 0 2.4.9 2.5 2.1h2.2c-.1-1.7-1.1-3.2-3-3.7V3h-3v2.3c-1.9.4-3.5 1.6-3.5 3.5 0 2.3 1.9 3.4 4.7 4.1 2.5.6 3 1.5 3 2.4 0 .7-.5 1.7-2.7 1.7-2 0-2.8-.9-2.9-2.1H6.6c.1 2.2 1.7 3.4 3.7 3.9V21h3v-2.3c2-.4 3.5-1.6 3.5-3.6 0-2.8-2.4-3.7-4.7-4.2z"/>',
  download: '<path d="M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z"/>',
  shield: '<path fill-rule="evenodd" d="M12 1L3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5l-9-4zm0 6.2l1.4 3 3.3.3-2.5 2.2.8 3.2-3-1.8-3 1.8.8-3.2-2.5-2.2 3.3-.3z"/>',
  dots: '<circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/>',
  search: '<path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/>',
  users: '<path d="M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 2 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z"/>',
  lock: '<path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zM9 6a3 3 0 0 1 6 0v2H9V6z"/>',
  sync: '<path d="M17.65 6.35A8 8 0 1 0 19.7 14h-2.1a6 6 0 1 1-1.4-6.2L13 11h7V4l-2.35 2.35z"/>',
  home: '<path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8-1.4 1.4zM15.6 17l1.4-1.4 2.8 2.8-1.4 1.4zM5.6 19.8l-1.4-1.4L7 15.6l1.4 1.4zM17 8.4l-1.4-1.4 2.8-2.8 1.4 1.4z"/>',
  moon: '<path d="M12.1 2.5A9.5 9.5 0 1 0 21.5 14 7.5 7.5 0 0 1 12.1 2.5z"/>',
  pin: '<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/>',
  clock: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v6l4.6 2.7 1-1.7-3.6-2.1V7z"/>',
  ok: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.3 14.4L6.6 12.3l1.5-1.5 2.6 2.6 5.2-5.2 1.5 1.5-6.7 6.7z"/>',
  plus: `<path d="M12 5v14M5 12h14" ${S}/>`,
  left: `<path d="M15 5l-7 7 7 7" ${S}/>`,
  right: `<path d="M9 5l7 7-7 7" ${S}/>`,
  menu: '<path d="M3 5.5h18v2.6H3zM3 10.7h18v2.6H3zM3 15.9h18v2.6H3z"/>',
  bell: '<path d="M12 22a2.4 2.4 0 0 0 2.4-2.4H9.6A2.4 2.4 0 0 0 12 22zm7-6v-5c0-3.1-1.6-5.6-4.5-6.3V4a2.5 2.5 0 0 0-5 0v.7C6.6 5.4 5 7.9 5 11v5l-2 2v1h18v-1z"/>',
  user: '<path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2.2c-3 0-9 1.5-9 4.5V21h18v-2.3c0-3-6-4.5-9-4.5z"/>',
  chev: `<path d="M5 9l7 7 7-7" ${S}/>`,
  gear: '<path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54A.48.48 0 0 0 13.9 2h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.47c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/>',
  cal: '<path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"/><path d="M7 12h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2zM7 16h2v2H7zm4 0h2v2h-2z"/>',
  doc: '<path d="M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6H6zm7 1.5L18.5 9H13V3.5zM8 10h3v1.8H8zm0 3h8v1.8H8zm0 3h8v1.8H8z"/>',
  bars: '<path d="M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z"/>',
  warn: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 2L1 21h22L12 2zm-1 7h2v6h-2V9zm0 8h2v2h-2v-2z"/>',
  flag: '<path d="M4.5 2h2.2v20H4.5zM8 3h12l-3.2 5 3.2 5H8z"/>',
  close: `<path d="M6 6l12 12M18 6L6 18" ${S}/>`,
  box: '<rect x="3" y="3" width="18" height="18" rx="3.5" fill="#fff"/><path d="M7.2 12.4l3.2 3.3 6.4-6.8" fill="none" stroke="#e8141c" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  hist: '<path d="M13 3a9 9 0 0 0-9 9H1l3.9 3.9L9 12H6a7 7 0 1 1 2.05 4.95l-1.42 1.42A9 9 0 1 0 13 3zm-1 5v5l4.3 2.5.8-1.3-3.6-2.1V8z"/>',
  out: '<path d="M16 17v-3H9v-4h7V7l5 5-5 5zM14 2a2 2 0 0 1 2 2v2h-2V4H5v16h9v-2h2v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9z"/>',
};
export const icon = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtDate = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
export const fmtDT = (s) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };

// Janela modal compartilhada: m.querySelector('.mb') é o conteúdo; m.close() fecha; m.onclose roda ao fechar.
export function modal(inner) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="box" role="dialog" aria-modal="true"><button class="xb" aria-label="Fechar">${icon('close')}</button><div class="mb">${inner}</div></div>`;
  document.body.append(m);
  const onKey = (e) => { if (e.key === 'Escape') m.close(); };
  m.close = () => { if (m.closing) return; m.closing = true; m.classList.add('out'); document.removeEventListener('keydown', onKey); setTimeout(() => { m.remove(); if (m.onclose) m.onclose(); }, 170); };
  document.addEventListener('keydown', onKey);
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('.xb')) m.close(); });
  return m;
}

// Prioridade (campo "priority" da OS): urgente / media / baixa.
export const PRIO = { urgente: 'Urgente', media: 'Média', baixa: 'Baixa' };
export const pri = (p) => `<span class="pri ${PRIO[p] ? p : 'media'}">${icon(p === 'urgente' ? 'warn' : 'flag')}${PRIO[p] || 'Média'}</span>`;
export const money = (v) => (v == null ? '' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v));
export const dlBtn = (id) => `<button class="bt dl" data-pdf="${id}">${icon('download')}Baixar OS</button>`;
export function toast(text, bad = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = text;
  document.body.append(t); setTimeout(() => t.classList.add('out'), bad ? 6000 : 3500); setTimeout(() => t.remove(), bad ? 6300 : 3800);
}
