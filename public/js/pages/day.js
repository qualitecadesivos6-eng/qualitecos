// ABA 2 — Serviços do Dia. Usa: GET /os, GET /os/:id, POST /os/:id/status, POST /os/:id/files/init, POST /files/:id/complete, GET /files/:id.
import { api } from '../api.js';
import { icon, esc, pri, dlBtn } from '../ui.js';

const MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const pad = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const per = (t) => (t < '12:00' ? 'manha' : 'tarde'); // mesma regra do back-end (antes das 12h = manhã)
// Só existem 3 situações no back-end; "Não Concluído" e "Cancelado" da imagem não têm suporte e não foram criados.
const PILL = { concluido: ['Concluído', 'ok', 'ok'], pendente: ['Pendente', 'clock', 'warn'], andamento: ['Em Produção', 'clock', 'prod'] };
const IMG = /\.(jpe?g|png|gif|webp)$/i;

let me, view, onPoll = () => {}, list = [], month, sel, period = 'manha', cache = new Map(), open = new Set(), err = { id: 0, msg: '' };
const day = () => list.filter((o) => o.sched_date === sel && per(o.sched_time) === period).sort((a, b) => a.sched_time.localeCompare(b.sched_time));
const pickPeriod = () => { const a = list.filter((o) => o.sched_date === sel); period = a.length && !a.some((o) => per(o.sched_time) === 'manha') ? 'tarde' : 'manha'; };

function calendar() {
  const y = month.getFullYear(), m = month.getMonth(), f = new Date(y, m, 1), n = new Date(y, m + 1, 0).getDate(), rows = Math.ceil((f.getDay() + n) / 7);
  const has = new Set(list.map((o) => o.sched_date)), today = iso(new Date());
  let c = SEM.map((d) => `<span class="cw">${d}</span>`).join('');
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(y, m, 1 - f.getDay() + i), k = iso(d);
    c += `<button class="cd${d.getMonth() !== m ? ' ot' : ''}${k === sel ? ' sel' : ''}${k === today ? ' td' : ''}" data-d="${k}" aria-label="${d.getDate()} de ${MES[d.getMonth()]}${has.has(k) ? ', com serviço' : ''}">${has.has(k) ? icon('flag') : ''}<span>${d.getDate()}</span></button>`;
  }
  return `<section class="cardd"><div class="ch">${icon('cal')}Calendário de Serviços</div>
<div class="mn"><button data-m="-1" aria-label="Mês anterior">${icon('left')}</button><b>${MES[m]} ${y}</b><button data-m="1" aria-label="Próximo mês">${icon('right')}</button></div>
<div class="cg">${c}</div><div class="lg"><span>${icon('flag')} Com serviço</span><span><i class="dot"></i> Sem serviço</span></div></section>`;
}

function panel(o, d) {
  if (!d) return '<div class="pn"><p class="mu">Carregando…</p></div>';
  const can = me.role === 'admin' || o.assignee_id === me.id, imgs = d.files.filter((f) => IMG.test(f.name));
  return `<div class="pn"><div class="pl"><p><b>Responsável:</b> ${esc(d.assignee) || '—'}</p>
<p><b>Descrição:</b> ${esc(d.description)}${d.notes ? `<br><span class="mu">${esc(d.notes)}</span>` : ''}</p>
<p><b>Prioridade:</b> ${pri(d.priority)}</p>
<p><b>Fotos do serviço:</b></p><div class="fh">${imgs.map((f) => `<a href="/api/files/${f.id}" target="_blank" rel="noopener"><img src="/api/files/${f.id}" alt="${esc(f.name)}" loading="lazy"></a>`).join('')}
<label aria-label="Adicionar foto" title="Adicionar foto">${icon('plus')}<input type="file" hidden multiple accept="image/jpeg,image/png,image/gif,image/webp" data-up="${o.id}"></label></div>
<p class="err" role="alert">${err.id === o.id ? esc(err.msg) : ''}</p></div>
<div class="pr"><b>Atualizar Status:</b>${can ? [['concluido', 'ok', 'Concluído', 'ok'], ['pendente', 'clock', 'Pendente', 'warn'], ['andamento', 'clock', 'Em Produção', 'prod']].map(([k, ic, l, c]) => `<button class="b-${c}${o.status === k ? ' on' : ''}" data-s="${k}" data-id="${o.id}">${icon(ic)}${l}</button>`).join('') : '<p class="mu">Apenas o responsável ou o administrador altera a situação.</p>'}${dlBtn(o.id)}</div></div>`;
}

function row(o) {
  const d = cache.get(o.id), [l, ic, c] = PILL[o.status] || [o.status, 'clock', 'warn'], op = open.has(o.id), img = d && d.files.find((f) => IMG.test(f.name));
  return `<article class="sv${op ? ' open' : ''}" data-id="${o.id}"><div class="sr"><div class="th">${img ? `<img src="/api/files/${img.id}" alt="" loading="lazy">` : icon('cal')}</div>
<div class="si"><h3>${esc(o.description)}</h3><p>${icon('pin')}${esc(o.location) || 'Local não informado'}</p><p>${icon('clock')}${o.sched_time}${pri(o.priority)}</p></div>
<span class="st ${c}">${icon(ic)}${l}</span><button class="cv" data-a="t" aria-expanded="${op}" aria-label="Detalhes da OS ${o.id}">${icon('chev')}</button></div>${op ? panel(o, d) : ''}</article>`;
}

function render() {
  const d = new Date(sel + 'T12:00:00'), items = day(), other = list.some((o) => o.sched_date === sel && per(o.sched_time) !== period);
  view.innerHTML = `<div class="dayw">${calendar()}<div><div class="dh">${icon('cal')}<div><b>${d.getDate()} de ${MES[d.getMonth()]} de ${d.getFullYear()}</b><span>${DIA[d.getDay()]}</span></div></div>
<div class="per"><button data-p="manha"${period === 'manha' ? ' class="on"' : ''}>${icon('sun')}<span><b>Manhã</b><small>(08:00 – 12:00)</small></span></button><button data-p="tarde"${period === 'tarde' ? ' class="on"' : ''}>${icon('moon')}<span><b>Tarde</b><small>(13:00 – 17:00)</small></span></button></div>
${items.map(row).join('') || `<p class="mu empty">Nenhum serviço neste período.${other ? ' Há serviços no outro período deste dia.' : ''}</p>`}</div></div>`;
}

// Detalhes (fotos, responsável…) vêm de GET /os/:id; busca só o que ainda não está em cache.
async function ensure(ids) {
  const miss = ids.filter((i) => !cache.has(i));
  if (!miss.length) return false;
  await Promise.allSettled(miss.map(async (i) => { cache.set(i, await api('/os/' + i)); }));
  onPoll(); return true;
}
async function refresh() { if (await ensure(day().map((o) => o.id))) render(); }

async function upload(id, files) {
  err = { id, msg: '' };
  try {
    for (const f of files) {
      const i = await api(`/os/${id}/files/init`, 'POST', { name: f.name, category: 'execucao', size: f.size });
      const r = await fetch(i.upload_url, { method: 'PUT', headers: { 'Content-Type': i.content_type, 'x-upsert': 'false' }, body: f });
      if (!r.ok) throw new Error('Falha no envio do arquivo');
      await api(`/files/${i.id}/complete`, 'POST');
    }
    cache.delete(id); await ensure([id]);
  } catch (e) { err = { id, msg: e.message }; }
  render();
}

async function load() {
  view.innerHTML = '<p class="mu empty">Carregando serviços…</p>';
  try { list = (await api('/os')).filter((o) => o.sched_date); cache.clear(); render(); refresh(); }
  catch (e) { view.innerHTML = `<div class="empty"><p class="err">${esc(e.message)}</p><button class="go" data-r>Tentar novamente</button></div>`; }
}
export const reload = () => { if (view && view.isConnected) load(); };

export function mount(el, user, poll) {
  me = user; view = el; onPoll = poll || onPoll;
  const t = new Date(); month = new Date(t.getFullYear(), t.getMonth(), 1); sel = iso(t); pickPeriod(); open = new Set();
  el.onclick = async (e) => {
    const g = (s) => e.target.closest(s);
    if (g('[data-r]')) return load();
    if (g('[data-d]')) { sel = g('[data-d]').dataset.d; const d = new Date(sel + 'T12:00:00'); month = new Date(d.getFullYear(), d.getMonth(), 1); pickPeriod(); render(); return refresh(); }
    if (g('[data-m]')) { month = new Date(month.getFullYear(), month.getMonth() + +g('[data-m]').dataset.m, 1); return render(); }
    if (g('[data-p]')) { period = g('[data-p]').dataset.p; render(); return refresh(); }
    if (g('[data-a=t]')) { const id = +g('.sv').dataset.id; open.has(id) ? open.delete(id) : open.add(id); render(); return refresh(); }
    const b = g('[data-s]');
    if (b) {
      const id = +b.dataset.id; err = { id, msg: '' }; b.disabled = true;
      try { await api(`/os/${id}/status`, 'POST', { status: b.dataset.s }); list = (await api('/os')).filter((o) => o.sched_date); cache.delete(id); await ensure([id]); onPoll(); }
      catch (x) { err = { id, msg: x.message }; }
      render();
    }
  };
  el.onchange = (e) => { const i = e.target.closest('[data-up]'); if (i && i.files.length) upload(+i.dataset.up, [...i.files]); };
  load();
}
