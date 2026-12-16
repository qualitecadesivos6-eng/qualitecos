// ABA 1 — Ordem de Serviço (Minhas OS / Histórico de OS). Usa: GET /os, GET /os/:id, POST /os/:id/status, /notes, /share, /files.
import { api } from '../api.js';
import { icon, esc, fmtDate, fmtDT, modal, pri, money, dlBtn, PRIO } from '../ui.js';

// O back-end só tem 3 situações (pendente, andamento, concluido); os rótulos abaixo são a tradução visual delas.
export const ST = { pendente: ['Pendente', 'blue'], andamento: ['Em Produção', 'orange'], concluido: ['Concluído', 'green'] };
const AD = { laminado: 'Laminado', verniz: 'Verniz', nenhum: 'Nenhum' }, CU = { com: 'Com recorte', sem: 'Sem recorte' };

let me, view, grid, tab = 'mine', fq = '', fp = '', list = [], onPoll = () => {};
const mine = (o) => o.assignee_id === me.id || o.created_by === me.id || o.shared > 0;
const rows = () => {
  const s = fq.trim().toLowerCase().replace(/^#/, '');
  const m = list.filter((o) => mine(o) && (!fp || o.priority === fp) && (!s || String(o.id).includes(s) || o.description.toLowerCase().includes(s) || (o.location || '').toLowerCase().includes(s)));
  return tab === 'mine' ? m.sort((a, b) => b.id - a.id) : m.filter((o) => o.status === 'concluido').sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
};

function card(o) {
  const [s, c] = ST[o.status] || [o.status, 'blue'], p = PRIO[o.priority] ? o.priority : 'media';
  return `<article class="os s-${o.status}" data-id="${o.id}">
<span class="tag ${p}">${icon(p === 'urgente' ? 'warn' : 'flag')}${PRIO[p]}</span>
<h3>OS #${o.id}</h3><span class="pill ${c}"><i></i>${s}</span>
<p class="desc">${esc(o.description)}</p>
<div class="foot"><span class="date">${icon('cal')}${fmtDate(o.deadline)}</span>
<button class="sq" data-a="x" aria-expanded="false" aria-label="Ver detalhes da OS ${o.id}">${icon('chev')}</button>
<button class="sq" data-a="g" aria-label="Gerenciar OS ${o.id}">${icon('gear')}</button></div>
<div class="more" hidden></div></article>`;
}

const detail = (o) => `<dl class="dl"><dt>Prioridade</dt><dd>${pri(o.priority)}</dd><dt>Local</dt><dd>${esc(o.location) || '—'}</dd><dt>Adesivo</dt><dd>${AD[o.adhesive] || '—'}</dd><dt>Recorte</dt><dd>${CU[o.cut] || '—'}</dd><dt>Quantidade</dt><dd>${o.quantity}</dd>${o.value == null ? '' : `<dt>Valor</dt><dd>${money(o.value)}</dd>`}<dt>Responsável</dt><dd>${esc(o.assignee) || '—'}</dd><dt>Agendamento</dt><dd>${o.sched_date ? `${fmtDate(o.sched_date)} às ${o.sched_time}` : 'Não agendada'}</dd><dt>Notas do pedido</dt><dd>${esc(o.notes) || '—'}</dd></dl>`;

async function toggle(el) {
  const more = el.querySelector('.more'), btn = el.querySelector('[data-a=x]'), open = more.hidden;
  more.hidden = !open; el.classList.toggle('open', open); btn.setAttribute('aria-expanded', open);
  if (open && !more.dataset.ok) {
    more.innerHTML = '<p class="mu">Carregando…</p>';
    try { more.innerHTML = detail(await api('/os/' + el.dataset.id)) + dlBtn(el.dataset.id); more.dataset.ok = 1; onPoll(); }
    catch (e) { more.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
}

const CT = { local: 'Fotos do local', referencia: 'Fotos de referência', execucao: 'Fotos durante a execução', concluido: 'Fotos depois da conclusão', outros: 'Outros documentos' };
const IMG = /\.(jpe?g|png|gif|webp)$/i;

// Envio direto ao Storage por link assinado (init → PUT → complete), como o back-end exige.
async function upload(id, category, files) {
  if (!files.length) throw new Error('Escolha ao menos um arquivo.');
  for (const f of files) {
    const i = await api(`/os/${id}/files/init`, 'POST', { name: f.name, category, size: f.size });
    const r = await fetch(i.upload_url, { method: 'PUT', headers: { 'Content-Type': i.content_type, 'x-upsert': 'false' }, body: f });
    if (!r.ok) throw new Error('Falha no envio do arquivo');
    await api(`/files/${i.id}/complete`, 'POST');
  }
}

// Janela "Gerenciar OS": situação, observações, arquivos, compartilhamento e download do PDF. Também é aberta pelas notificações e pelo painel admin.
export function openOs(id, done = () => {}) {
  let changed = false;
  const m = modal('<p class="mu">Carregando…</p>'), body = m.querySelector('.mb');
  m.onclose = () => done(changed);
  const paint = async () => {
    let o, us = [];
    try { o = await api('/os/' + id); if (me.role === 'admin' || me.can_share) us = await api('/users'); }
    catch (e) { body.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const adm = me.role === 'admin', can = adm || o.assignee_id === me.id, [sl, sc] = ST[o.status] || [o.status, 'blue'];
    const files = Object.entries(CT).map(([k, l]) => { const x = o.files.filter((f) => f.category === k); return x.length ? `<p class="mu">${l}</p><div class="fl">${x.map((f) => `<span class="fi2"><a href="/api/files/${f.id}" target="_blank" rel="noopener">${IMG.test(f.name) ? `<img src="/api/files/${f.id}" alt="${esc(f.name)}" loading="lazy">` : esc(f.name)}</a>${adm || f.user_id === me.id ? `<button data-df="${f.id}" aria-label="Remover ${esc(f.name)}">${icon('close')}</button>` : ''}</span>`).join('')}</div>` : ''; }).join('');
    body.innerHTML = `<h2>OS #${o.id}</h2><p class="desc">${esc(o.description)}</p><div class="mhd"><span class="pill ${sc}"><i></i>${sl}</span>${pri(o.priority)}${dlBtn(o.id)}</div><p class="err" id="merr" role="alert"></p>${detail(o)}
<h4>Situação</h4>${can ? `<div class="sts">${Object.entries(ST).map(([k, [l]]) => `<button class="${k === o.status ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}</div>` : '<p class="mu">Apenas o responsável ou o administrador altera a situação.</p>'}
<h4>Observações</h4>${o.notes_list.map((n) => `<p class="nt"><b>${esc(n.name)}</b> <small>${fmtDT(n.created_at)}</small><br>${esc(n.text)}</p>`).join('') || '<p class="mu">Nenhuma observação.</p>'}
<textarea rows="2" maxlength="2000" placeholder="Nova observação"></textarea><button class="go" data-n>Adicionar observação</button>
<h4>Arquivos</h4>${files || '<p class="mu">Nenhum arquivo.</p>'}<div class="up"><select id="fc">${Object.entries(CT).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><input type="file" id="ff" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"><button class="go" data-up>Enviar arquivos</button></div>
${us.length ? `<h4>Compartilhar</h4><div class="shl">${us.filter((x) => x.id !== me.id && x.active !== false).map((x) => `<label><input type="checkbox" value="${x.id}">${esc(x.name)}</label>`).join('')}</div><input id="sm" maxlength="500" placeholder="Mensagem (opcional)"><button class="go" data-sh>Compartilhar</button>${adm ? `<p class="mu">Com quem foi compartilhada:</p>${o.shares.map((s) => `<p class="shr">${esc(s.name)} <small>por ${esc(s.by_name)}</small><button class="lk" data-rm="${s.user_id}">Remover acesso</button></p>`).join('') || '<p class="mu">Ninguém.</p>'}` : ''}` : ''}
<h4>Histórico</h4>${o.history.slice(0, 10).map((h) => `<p class="mu hl">${fmtDT(h.created_at)} · ${esc(h.name)}: ${esc(h.action)} ${esc(h.detail)}</p>`).join('')}${adm ? `<h4>Zona de risco</h4><button class="bt danger" data-del>${icon('close')}Excluir esta OS</button>` : ''}`;
  };
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-s],[data-n],[data-df],[data-up],[data-sh],[data-rm],[data-del]');
    if (!b) return;
    const d = b.dataset, err = m.querySelector('#merr');
    if (d.df && !confirm('Remover este arquivo?')) return;
    if ('del' in d && !confirm(`Excluir a OS #${id} definitivamente?\n\nIsso apaga também as observações, o histórico, os compartilhamentos e os arquivos anexados. Não dá para desfazer.`)) return;
    err.textContent = ''; b.disabled = true;
    try {
      if (d.s) await api(`/os/${id}/status`, 'POST', { status: d.s });
      else if ('n' in d) await api(`/os/${id}/notes`, 'POST', { text: m.querySelector('textarea').value });
      else if (d.df) await api('/files/' + d.df, 'DELETE');
      else if ('up' in d) await upload(id, m.querySelector('#fc').value, [...m.querySelector('#ff').files]);
      else if ('sh' in d) await api(`/os/${id}/share`, 'POST', { user_ids: [...m.querySelectorAll('.shl input:checked')].map((c) => +c.value), message: m.querySelector('#sm').value });
      else if (d.rm) await api(`/os/${id}/share/${d.rm}`, 'DELETE');
      else if ('del' in d) { await api('/os/' + id, 'DELETE'); changed = true; m.close(); return; }
      changed = true; await paint();
    } catch (x) { err.textContent = x.message; b.disabled = false; }
  });
  paint();
}

function paint() {
  view.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.t === tab));
  const r = rows();
  grid.innerHTML = r.length ? r.map(card).join('') : `<p class="mu empty">${fq || fp ? 'Nenhuma OS encontrada com esses filtros.' : tab === 'mine' ? 'Você ainda não tem ordens de serviço.' : 'Nenhuma OS concluída até agora.'}</p>`;
}

async function load() {
  grid.innerHTML = '<p class="mu empty">Carregando ordens de serviço…</p>';
  try { list = await api('/os'); paint(); }
  catch (e) { grid.innerHTML = `<div class="empty"><p class="err">${esc(e.message)}</p><button class="go" data-r>Tentar novamente</button></div>`; }
}

export const setUser = (u) => { me = u; }; // o painel e as notificações abrem a janela antes desta aba ser montada
export const reload = () => { if (view && view.isConnected) load(); };

export function mount(el, user, poll) {
  me = user; view = el; onPoll = poll || onPoll;
  el.innerHTML = `<nav class="tabs" role="tablist"><button role="tab" data-t="mine">${icon('box')}Minhas OS</button><button role="tab" data-t="hist">${icon('hist')}Histórico de OS</button></nav>
<div class="filters"><label class="fi">${icon('search')}<input id="oq" placeholder="Buscar por número, descrição ou local…" value="${esc(fq)}" aria-label="Buscar OS"></label>
<label class="fi">${icon('flag')}<select id="op" aria-label="Filtrar por prioridade"><option value="">Todas as prioridades</option>${Object.entries(PRIO).map(([k, l]) => `<option value="${k}"${fp === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div><div class="grid" id="grid"></div>`;
  grid = el.querySelector('#grid');
  el.querySelectorAll('.tabs button').forEach((b) => { b.onclick = () => { tab = b.dataset.t; paint(); }; });
  el.querySelector('#oq').oninput = (e) => { fq = e.target.value; paint(); };
  el.querySelector('#op').onchange = (e) => { fp = e.target.value; paint(); };
  grid.onclick = (e) => {
    if (e.target.closest('[data-r]')) return load();
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const el2 = b.closest('.os');
    if (b.dataset.a === 'x') toggle(el2);
    else openOs(el2.dataset.id, (ch) => { if (ch) load(); onPoll(); });
  };
  load();
}
