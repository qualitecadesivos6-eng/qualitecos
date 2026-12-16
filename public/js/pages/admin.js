// ABA 3 — Painel do Administrador. Usa: GET /os, GET /os/:id, POST /os, PUT /os/:id, POST /os/:id/status, POST /os/:id/schedule,
// POST /os/:id/payment, DELETE /os/:id (pagamento e exclusão: só admin), GET /indicators, GET /users, POST /users, PUT /users/:id, GET /users/:id/activity, GET e PUT /settings.
import { api } from '../api.js';
import { icon, esc, fmtDate, fmtDT, modal, pri, money, dlBtn, toast, PRIO } from '../ui.js';
import { ST, openOs } from './os.js';

const TABS = [['pendente', 'clock', 'Pendentes'], ['andamento', 'sync', 'Em Andamento'], ['concluido', 'ok', 'Concluídas'], ['pgpend', 'money', 'Pagamento Pendente'], ['pago', 'ok', 'Pagas']];
// Abas de pagamento olham TODAS as OS (qualquer situação de produção); as outras filtram pela situação.
const inTab = (o, t) => (t === 'pgpend' ? !o.paid : t === 'pago' ? !!o.paid : o.status === t);
const AD = { laminado: 'Laminado', verniz: 'Verniz', nenhum: 'Nenhum' }, CU = { com: 'Com recorte', sem: 'Sem recorte' };
const slug = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '.').replace(/^\.+/, '').slice(0, 30).replace(/\.+$/, '');

let me, view, onPoll = () => {}, list = [], users = [], ind = { s: 'load' }, tab = 'pendente', fu = '', fd = '', fp = '', q = '', shown = 20, open = new Set(), cache = new Map(), eopen = true, msg = { id: 0, t: '' };

const rows = () => {
  const s = q.trim().toLowerCase().replace(/^#/, '');
  const r = list.filter((o) => inTab(o, tab) && (!fu || o.assignee_id === +fu) && (!fd || o.deadline <= fd) && (!fp || o.priority === fp) && (!s || String(o.id).includes(s) || o.description.toLowerCase().includes(s) || (o.location || '').toLowerCase().includes(s)));
  return tab === 'concluido' ? r.sort((a, b) => b.id - a.id) : tab === 'pago' ? r.sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at))) : r;
};

// ----- indicadores (calculados no banco por GET /indicators; nada é somado no navegador) -----
function kpis() {
  if (ind.s === 'err') return `<div class="kpi" style="grid-column:1/-1"><span class="kic">${icon('bars')}</span><div><p class="err" role="alert">${esc(ind.msg)}</p><button class="lk" data-ri>Tentar novamente</button></div></div>`;
  const d = ind.d, ld = ind.s === 'load', [y, m] = ld ? ['', ''] : d.month.split('-'), mes = `${m}/${y}`;
  const val = (v) => (ld ? '' : v == null ? '<span class="mu" style="font-size:18px">Sem permissão</span>' : money(v));
  const k = (ic, l, v, sub) => `<div class="kpi${ld ? ' sk' : ''}"><span class="kic">${icon(ic)}</span><div><small>${l}</small><b>${v}</b><em>${ld ? '' : sub}</em></div></div>`;
  return k('money', 'Valor total de todas as OS', val(ld ? 0 : d.total_value), ld ? '' : `${d.total_count} OS desde o início`)
    + k('cal', 'Valor das OS do mês', val(ld ? 0 : d.month_value), `OS criadas em ${mes}`)
    + k('doc', 'Quantidade de OS do mês', ld ? '' : d.month_count, `OS criadas em ${mes}`);
}
async function loadInd() {
  ind = { s: 'load' }; paintKpis();
  try { ind = { s: 'ok', d: await api('/indicators') }; } catch (e) { ind = { s: 'err', msg: e.message }; }
  paintKpis();
}
const paintKpis = () => { const e = view && view.querySelector('#kpis'); if (e) e.innerHTML = kpis(); };

// Data do pagamento no fuso de Brasília (fmtDate cortaria o texto em UTC e, depois das 21h, mostraria o dia seguinte).
const fmtPaid = (s) => { const t = new Date(s); return !s || isNaN(t) ? '—' : t.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); };
const payBtn = (o) => `<button class="bt ${o.paid ? 'unpay' : 'pay'}" data-pay="${o.id}" data-v="${o.paid ? 0 : 1}">${icon('money')}${o.paid ? 'Desfazer pagamento' : 'Marcar como pago'}</button>`;
function det(o, d) {
  if (!d) return '<div class="ad"><p class="mu">Carregando…</p></div>';
  return `<div class="ad"><dl class="dl"><dt>Descrição</dt><dd>${esc(d.description)}</dd><dt>Prioridade</dt><dd>${pri(d.priority)}</dd><dt>Prazo</dt><dd>${fmtDate(d.deadline)}</dd><dt>Quantidade</dt><dd>${d.quantity}</dd>${d.value == null ? '' : `<dt>Valor</dt><dd>${money(d.value)}</dd>`}<dt>Adesivo</dt><dd>${AD[d.adhesive]}</dd><dt>Recorte</dt><dd>${CU[d.cut]}</dd><dt>Responsável</dt><dd>${esc(d.assignee) || '—'}</dd><dt>Agendamento</dt><dd>${d.sched_date ? `${fmtDate(d.sched_date)} às ${d.sched_time}` : 'Não agendada'}</dd><dt>Pagamento</dt><dd>${d.paid ? `Pago em ${fmtPaid(d.paid_at)}` : 'Pendente'}</dd><dt>Notas</dt><dd>${esc(d.notes) || '—'}</dd></dl>
<div class="acts"><button class="bt" data-g="${o.id}">Gerenciar (situação, arquivos, compartilhar)</button><button class="bt" data-e="${o.id}">Editar</button>${payBtn(o)}${dlBtn(o.id)}<button class="bt danger" data-del="${o.id}">${icon('close')}Excluir OS</button></div>
<form class="sch" data-sc="${o.id}"><b>Agendar</b><input type="date" name="date" value="${d.sched_date || ''}" required><input type="time" name="time" value="${d.sched_time || ''}" required><select name="who">${users.filter((u) => u.active).map((u) => `<option value="${u.id}"${u.id === d.assignee_id ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select><button class="bt">Agendar</button></form>
<p class="err" role="alert">${msg.id === o.id ? esc(msg.t) : ''}</p></div>`;
}
function row(o) {
  const d = cache.get(o.id), op = open.has(o.id), th = d && d.files.find((f) => /\.(jpe?g|png|gif|webp)$/i.test(f.name));
  return `<article class="ar p-${o.priority}${op ? ' open' : ''}" data-id="${o.id}"><div class="ao"><div class="th">${th ? `<img src="/api/files/${th.id}" alt="" loading="lazy">` : icon('doc')}</div>
<div class="ai"><h3>OS #${o.id}</h3><p>${icon('pin')}${esc(o.location) || '—'}</p><p>${icon('cal')}${fmtDate(o.deadline)}</p></div>
<span class="ut">${pri(o.priority)}</span>${tab === 'pgpend' || tab === 'pago' ? `<span class="pg"><b>${o.value == null ? '' : money(o.value)}</b>${payBtn(o)}</span>` : ''}<button class="cv" data-a="t" aria-expanded="${op}" aria-label="Detalhes da OS ${o.id}">${icon('chev')}</button></div>${op ? det(o, d) : ''}</article>`;
}
function paintList() {
  const r = rows(), el = view.querySelector('#olist');
  el.innerHTML = r.slice(0, shown).map(row).join('') || '<p class="mu empty">Nenhuma OS encontrada.</p>';
  if (r.length > shown) el.insertAdjacentHTML('beforeend', `<button class="more2" data-more>Mostrar mais (${r.length - shown})</button>`);
}

const emp = () => `<section class="cardd ep"><button class="ch ech" data-ec aria-expanded="${eopen}">${icon('users')}<span>Gerenciamento de Funcionários</span>${icon('chev')}</button>${eopen ? `<div class="ul">${users.map((u) => `<div class="ur"><span class="uav">${icon('user')}</span><b>${esc(u.name)}${u.role === 'admin' ? '<small>Admin</small>' : ''}</b><span class="at ${u.active ? 'on' : 'off'}">${u.active ? 'Ativo' : 'Inativo'}</span><div class="rel"><button class="dots" data-um aria-label="Ações de ${esc(u.name)}">${icon('dots')}</button><div class="pop um" hidden><button class="ni" data-ac="${u.id}">Ver atividade</button>${u.id !== me.id ? `<button class="ni" data-ta="${u.id}" data-v="${u.active ? 0 : 1}">${u.active ? 'Desativar' : 'Reativar'}</button>` : ''}${u.role !== 'admin' ? `<button class="ni" data-ts="${u.id}" data-v="${u.can_share ? 0 : 1}">Compartilhar OS: ${u.can_share ? 'sim (desativar)' : 'não (ativar)'}</button><button class="ni" data-tv="${u.id}" data-v="${u.can_view_value ? 0 : 1}">Ver valores: ${u.can_view_value ? 'sim (desativar)' : 'não (ativar)'}</button>` : ''}<button class="ni" data-pw="${u.id}">Redefinir senha</button></div></div></div>`).join('')}</div>
<p class="msg" id="emsg" role="status"></p><h3 class="nct">${icon('user')}Novo Cadastro</h3>
<form id="nc"><label class="fi">${icon('user')}<input name="name" placeholder="Nome do Funcionário" maxlength="60" autocomplete="off" required></label><small class="mu" id="unp"></small><label class="fi">${icon('lock')}<input name="password" type="password" placeholder="Senha (mín. 10 caracteres)" autocomplete="new-password" required></label><button class="go">${icon('plus')}Cadastrar Funcionário</button></form>` : ''}</section>`;

function render() {
  view.innerHTML = `<div class="kpis" id="kpis" aria-live="polite"></div><div class="admw"><section class="cardd lo"><div class="ch">${icon('cal')}<span>Ordens de Serviço</span><button class="nw" data-nw>${icon('plus')}Nova OS</button></div>
<div class="ptabs" role="tablist">${TABS.map(([k, i, l]) => `<button role="tab" data-t="${k}" aria-selected="${tab === k}">${icon(i)}${l} (${list.filter((o) => o.status === k).length})</button>`).join('')}</div>
<div class="flt"><label class="fi">${icon('user')}<select id="fu" aria-label="Funcionário"><option value="">Todos os Funcionários</option>${users.map((u) => `<option value="${u.id}"${+fu === u.id ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
<label class="fi">${icon('flag')}<select id="fp" aria-label="Prioridade"><option value="">Todas as prioridades</option>${Object.entries(PRIO).map(([k, l]) => `<option value="${k}"${fp === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
<label class="fi">${icon('cal')}<input type="date" id="fd" value="${fd}" title="Prazo até esta data" aria-label="Prazo até"></label>
<label class="fi">${icon('search')}<input id="fq" placeholder="Buscar por OS…" value="${esc(q)}" aria-label="Buscar por OS"></label></div><div id="olist"></div></section>
<aside class="side2">${emp()}</aside></div>`;
  paintKpis(); paintList();
}
const say = (id, t, ok) => { const e = view.querySelector(id); if (e) { e.textContent = t; e.className = 'msg ' + (ok ? 'ok' : 'bad'); } };
async function ensure(id) { if (cache.has(id)) return; cache.set(id, await api('/os/' + id)); onPoll(); }

function orderForm(o) {
  o = o || {};
  const opt = (m, v) => Object.entries(m).map(([k, l]) => `<option value="${k}"${v === k ? ' selected' : ''}>${l}</option>`).join('');
  const m = modal(`<h2>${o.id ? 'Editar OS #' + o.id : 'Nova Ordem de Serviço'}</h2><form class="of"><label>Descrição do serviço<input name="description" maxlength="200" required value="${esc(o.description)}"></label>
<div class="two"><label>Quantidade<input name="quantity" type="number" min="1" value="${o.quantity || 1}"></label><label>Valor (R$)<input name="value" type="number" step="0.01" min="0" value="${o.value ?? ''}"></label></div>
<div class="two"><label>Prazo de entrega<input name="deadline" type="date" required value="${o.deadline || ''}"></label><label>Local do serviço<input name="location" maxlength="200" value="${esc(o.location)}"></label></div>
<div class="two"><label>Adesivo<select name="adhesive">${opt(AD, o.adhesive || 'nenhum')}</select></label><label>Recorte na máquina<select name="cut">${opt(CU, o.cut || 'sem')}</select></label></div>
<div class="two"><label>Prioridade<select name="priority">${opt(PRIO, o.priority || 'media')}</select></label><label>Situação<select name="status">${Object.entries(ST).map(([k, [l]]) => `<option value="${k}"${(o.status || 'pendente') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
<label>Observações<textarea name="notes" rows="3" maxlength="2000">${esc(o.notes)}</textarea></label><p class="err" role="alert"></p><button class="go">Salvar</button></form>`);
  m.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('.go');
    btn.disabled = true;
    try {
      const b = Object.fromEntries(new FormData(f)), st = b.status; delete b.status;
      let id = o.id;
      if (id) await api('/os/' + id, 'PUT', b); else id = (await api('/os', 'POST', b)).id;
      if (st !== (o.status || 'pendente')) await api(`/os/${id}/status`, 'POST', { status: st });
      m.close(); await load();
    } catch (x) { f.querySelector('.err').textContent = x.message; btn.disabled = false; }
  };
}
async function activity(id) {
  const m = modal(`<h2>Atividade — ${esc(users.find((u) => u.id === id).name)}</h2><div id="ab"><p class="mu">Carregando…</p></div>`), ab = m.querySelector('#ab');
  try {
    const a = await api(`/users/${id}/activity`);
    ab.innerHTML = a.map((x) => `<button class="ni" data-o="${x.os_id}"><span>OS #${x.os_id}: ${esc(x.action)} ${esc(x.detail)}</span><small>${fmtDT(x.created_at)}</small></button>`).join('') || '<p class="mu">Sem atividade.</p>';
    ab.onclick = (e) => { const b = e.target.closest('[data-o]'); if (b) { m.close(); openOs(b.dataset.o, (ch) => { if (ch) load(); onPoll(); }); } };
  } catch (e) { ab.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
function resetPw(id) {
  const m = modal(`<h2>Redefinir senha — ${esc(users.find((u) => u.id === id).name)}</h2><form class="of"><label>Nova senha (mín. 10 caracteres)<input name="p" type="password" autocomplete="new-password" required></label><p class="mu">O funcionário precisará trocar a senha no próximo acesso.</p><p class="err" role="alert"></p><button class="go">Salvar senha</button></form>`);
  m.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('.go'); btn.disabled = true;
    try { await api('/users/' + id, 'PUT', { password: f.p.value }); m.close(); say('#emsg', 'Senha redefinida.', true); }
    catch (x) { f.querySelector('.err').textContent = x.message; btn.disabled = false; }
  };
}
async function delOs(id) {
  if (!confirm(`Excluir a OS #${id} definitivamente?\n\nIsso apaga também as observações, o histórico, os compartilhamentos e os arquivos anexados. Não dá para desfazer.`)) return;
  try {
    await api('/os/' + id, 'DELETE');
    list = list.filter((o) => o.id !== id); cache.delete(id); open.delete(id);
    render(); loadInd(); onPoll(); toast(`OS #${id} excluída.`);
  } catch (x) { toast(x.message, true); }
}
async function sched(id, b) {
  try { await api(`/os/${id}/schedule`, 'POST', b); }
  catch (x) { if (x.data && x.data.conflict && confirm(x.message + '. Agendar mesmo assim?')) await api(`/os/${id}/schedule`, 'POST', { ...b, force: 1 }); else throw x; }
}
async function setUsers(t) { users = await api('/users'); render(); say('#emsg', t, true); }

async function load() {
  view.innerHTML = '<p class="mu empty">Carregando painel…</p>';
  try { [list, users] = await Promise.all([api('/os'), api('/users')]); cache.clear(); open.clear(); render(); loadInd(); }
  catch (e) { view.innerHTML = `<div class="empty"><p class="err">${esc(e.message)}</p><button class="go" data-r>Tentar novamente</button></div>`; }
}
export const reload = () => { if (view && view.isConnected) load(); };

export function mount(el, user, poll) {
  me = user; view = el; onPoll = poll || onPoll;
  el.onclick = async (e) => {
    const g = (s) => e.target.closest(s), c = (s) => g(s) && g(s).dataset;
    if (c('[data-r]')) return load();
    if (c('[data-ri]')) return loadInd();
    if (c('[data-t]')) { tab = c('[data-t]').t; shown = 20; return render(); }
    if (c('[data-more]')) { shown += 20; return paintList(); }
    if (c('[data-nw]')) return orderForm();
    if (c('[data-pay]')) {
      const b = g('[data-pay]'), id = +b.dataset.pay, paid = !!+b.dataset.v; b.disabled = true;
      try {
        await api(`/os/${id}/payment`, 'POST', { paid });
        const o = list.find((x) => x.id === id); if (o) { o.paid = paid; o.paid_at = paid ? new Date().toISOString() : null; }
        const d = cache.get(id); if (d) { d.paid = paid; d.paid_at = paid ? new Date().toISOString() : null; }
        render(); toast(paid ? `OS #${id} marcada como paga.` : `Pagamento da OS #${id} desfeito.`);
      } catch (x) { b.disabled = false; toast(x.message, true); }
      return;
    }
    if (c('[data-del]')) return delOs(+c('[data-del]').del);
    if (c('[data-ec]')) { eopen = !eopen; return render(); }
    if (c('[data-g]')) return openOs(c('[data-g]').g, (ch) => { if (ch) load(); onPoll(); });
    if (c('[data-e]')) return orderForm(cache.get(+c('[data-e]').e));
    if (g('[data-a=t]')) {
      const id = +g('.ar').dataset.id; open.has(id) ? open.delete(id) : open.add(id); paintList();
      try { await ensure(id); } catch (x) { msg = { id, t: x.message }; }
      return paintList();
    }
    if (g('[data-um]')) { const p = g('[data-um]').nextElementSibling; document.querySelectorAll('.um').forEach((x) => { if (x !== p) x.hidden = true; }); p.hidden = !p.hidden; return; }
    if (c('[data-ac]')) return activity(+c('[data-ac]').ac);
    if (c('[data-pw]')) return resetPw(+c('[data-pw]').pw);
    const t = g('[data-ta],[data-ts],[data-tv]');
    if (t) {
      const d = t.dataset, body = d.ta ? { active: !!+d.v } : d.ts ? { can_share: !!+d.v } : { can_view_value: !!+d.v };
      try { await api('/users/' + (d.ta || d.ts || d.tv), 'PUT', body); await setUsers('Alteração salva.'); }
      catch (x) { say('#emsg', x.message, false); }
    }
  };
  el.oninput = (e) => {
    if (e.target.id === 'fq') { q = e.target.value; shown = 20; paintList(); }
    if (e.target.name === 'name') { const s = slug(e.target.value); el.querySelector('#unp').textContent = s ? 'Usuário de login: ' + s : ''; }
  };
  el.onchange = (e) => { const i = e.target.id; if (i === 'fu') fu = e.target.value; else if (i === 'fd') fd = e.target.value; else if (i === 'fp') fp = e.target.value; else return; shown = 20; paintList(); };
  el.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('.go');
    if (f.dataset.sc) {
      const id = +f.dataset.sc, v = new FormData(f); msg = { id, t: '' };
      try { await sched(id, { date: v.get('date'), time: v.get('time'), assignee_id: +v.get('who') }); list = await api('/os'); cache.delete(id); await ensure(id); }
      catch (x) { msg = { id, t: x.message }; }
      return paintList();
    }
    btn.disabled = true;
    try {
      if (f.id === 'nc') {
        const name = f.name.value.trim(), un = slug(name);
        if (un.length < 3) throw new Error('O nome precisa ter ao menos 3 letras ou números.');
        await api('/users', 'POST', { name, username: un, password: f.password.value });
        await setUsers(`Cadastrado! Usuário de login: ${un}. A senha deve ser trocada no primeiro acesso.`);
      }
    } catch (x) { say('#emsg', x.message, false); }
    btn.disabled = false;
  };
  load();
}
