// Estrutura do sistema: login, troca de senha, menu lateral, cabeçalho, notificações, configurações (tema) e navegação entre abas.
import { api, setAuthLost } from './api.js';
import { icon, esc, fmtDT, modal } from './ui.js';
import { downloadOs } from './pdf.js';
import * as os from './pages/os.js';
import * as day from './pages/day.js';
import * as admin from './pages/admin.js';

const app = document.getElementById('app');
const LOGO = '<img class="lg-d" src="/img/logo.png" alt="Qualitec Comunicação Visual"><img class="lg-l" src="/img/logo-light.png" alt="Qualitec Comunicação Visual">';
const PAGES = [
  { id: 'os', title: 'Ordem de Serviço', icon: 'doc', page: os },
  { id: 'day', title: 'Serviços do Dia', icon: 'cal', hIcon: 'cal', page: day },
  { id: 'adm', title: 'Painel do Admin', head: 'Painel do Administrador', icon: 'bars', act: 'shield', hIcon: 'shield', admin: true, page: admin },
];
let me = null, cur = PAGES[0], notes = [], timer = 0;

// ----- tema claro/escuro: salvo no aparelho (localStorage) e aplicado antes da tela abrir (script em index.html) -----
const getTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('qualitec-theme', t); } catch { /* navegador sem armazenamento: vale só nesta sessão */ }
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'light' ? '#ffffff' : '#0d0d0d';
}
const navStart = () => { try { return localStorage.getItem('qualitec-nav-start') === 'collapsed'; } catch { return false; } };
const setNavStart = (on) => { try { localStorage.setItem('qualitec-nav-start', on ? 'collapsed' : ''); } catch { /* ignora */ } };
const pv = (k) => `<span class="pv pv-${k}"><i class="ps"></i><span class="pm"><u class="r"></u><u></u><u></u></span></span>`;
function settings() {
  const m = modal(`<h2 class="cfgh">${icon('gear')}Configurações</h2><div class="cfgb"><h4>Aparência</h4><div class="themes"><button data-th="dark">${pv('d')}<span class="tl">${icon('moon')}Fundo preto</span></button><button data-th="light">${pv('l')}<span class="tl">${icon('sun')}Fundo branco</span></button></div>
<h4>Barra lateral</h4><div class="swr"><div><b>Iniciar recolhida</b><small class="mu">Abre as telas com a barra lateral só com ícones.</small></div><button class="sw" role="switch" aria-label="Iniciar recolhida" aria-checked="${navStart()}"></button></div></div>`);
  m.classList.add('cfgm'); m.querySelector('.box').classList.add('cfgbox');
  const mark = () => m.querySelectorAll('[data-th]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.th === getTheme()));
  mark();
  m.addEventListener('click', (e) => {
    const b = e.target.closest('[data-th]'); if (b) { setTheme(b.dataset.th); mark(); }
    const w = e.target.closest('.sw'); if (w) { const on = w.getAttribute('aria-checked') !== 'true'; w.setAttribute('aria-checked', on); setNavStart(on); }
  });
}

setAuthLost(() => { if (!me) return; me = null; clearInterval(timer); login('Sua sessão expirou. Entre novamente.'); });
document.addEventListener('click', (e) => {
  if (!e.target.closest('.rel')) document.querySelectorAll('.pop').forEach((p) => { p.hidden = true; });
  const b = e.target.closest('[data-pdf]'); if (b) downloadOs(b.dataset.pdf, b);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { document.querySelectorAll('.pop').forEach((p) => { p.hidden = true; }); document.body.classList.remove('nav-open'); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
addEventListener('resize', () => { if (innerWidth > 900) document.body.classList.remove('nav-open'); });

function authForm({ title, sub, fields, btn, err = '', submit }) {
  document.body.className = ''; delete document.body.dataset.page;
  app.innerHTML = `<div class="auth"><form class="authbox" novalidate>${LOGO}<h1>${title}</h1><p class="mu">${sub}</p>${fields.map(([n, l, t, ac]) => `<label>${l}<input name="${n}" type="${t}" autocomplete="${ac}" required></label>`).join('')}<p class="err" role="alert">${esc(err)}</p><button class="go">${btn}</button></form></div>`;
  const f = app.querySelector('form'), b = f.querySelector('.go'), e = f.querySelector('.err');
  f.querySelector('input').focus();
  f.onsubmit = async (ev) => {
    ev.preventDefault(); b.disabled = true; e.textContent = '';
    try { await submit(Object.fromEntries(new FormData(f))); } catch (x) { e.textContent = x.message; b.disabled = false; }
  };
}
const login = (err = '') => authForm({
  title: 'Entrar', sub: 'Acesso restrito a funcionários cadastrados.', err, btn: 'Entrar',
  fields: [['username', 'Usuário', 'text', 'username'], ['password', 'Senha', 'password', 'current-password']],
  submit: async (d) => { await api('/login', 'POST', { username: d.username.trim(), password: d.password }); await boot(); },
});
const password = () => authForm({
  title: 'Defina sua senha', sub: 'Por segurança, troque a senha provisória (mínimo de 10 caracteres).', btn: 'Salvar nova senha',
  fields: [['current', 'Senha atual', 'password', 'current-password'], ['new', 'Nova senha', 'password', 'new-password'], ['confirm', 'Repita a nova senha', 'password', 'new-password']],
  submit: async (d) => {
    if (d.new !== d.confirm) throw new Error('A confirmação não confere com a nova senha.');
    await api('/password', 'POST', { current: d.current, new: d.new }); await boot();
  },
});
function fatal(msg) {
  app.innerHTML = `<div class="auth"><div class="authbox">${LOGO}<p class="err">${esc(msg)}</p><button class="go" id="retry">Tentar novamente</button></div></div>`;
  document.getElementById('retry').onclick = boot;
}

async function boot() {
  try { me = await api('/me'); } catch (e) { me = null; return e.status === 401 ? login() : fatal(e.message); }
  if (me.must_change_password) password(); else shell();
}

async function poll() {
  if (!me) return;
  try { notes = await api('/notifications'); paintNotes(); } catch { /* falha de rede momentânea: mantém o estado anterior */ }
}
function paintNotes() {
  const un = notes.filter((n) => !n.read).length, b = document.querySelector('.badge'), p = document.getElementById('npop');
  if (b) { b.hidden = !un; b.textContent = un > 9 ? '9+' : un; }
  if (!p) return;
  p.innerHTML = `<div class="ph"><b>Notificações</b><button class="lk" id="mr"${un ? '' : ' disabled'}>Marcar como lidas</button></div>` +
    (notes.map((n) => `<button class="ni${n.read ? '' : ' un'}" data-o="${n.os_id ?? ''}"><span>${esc(n.text)}</span><small>${fmtDT(n.created_at)}</small></button>`).join('') || '<p class="mu pad">Nenhuma notificação.</p>');
}

const nav = () => PAGES.filter((p) => !p.admin || me.role === 'admin');
function go(id) {
  const p = nav().find((x) => x.id === id);
  if (!p) return;
  cur = p; document.body.dataset.page = p.id;
  document.querySelector('.menu').innerHTML = nav().map((n) => `<button class="nv${n === p ? ' on' : ''}" data-p="${n.id}" title="${n.title}" aria-label="${n.title}"${n === p ? ' aria-current="page"' : ''}>${icon(n === p ? (n.act || n.icon) : n.id === 'os' ? 'home' : n.icon)}<span>${n.title}</span></button>`).join('') + `<div class="msep"></div><button class="nv" data-cfg title="Configurações" aria-label="Configurações">${icon('gear')}<span>Configurações</span></button>`;
  document.getElementById('ttl').innerHTML = (p.hIcon ? icon(p.hIcon) : '') + esc(p.head || p.title);
  history.replaceState(null, '', '#' + p.id);
  p.page.mount(document.getElementById('view'), me, poll);
}

function shell() {
  document.body.className = '';
  if (navStart() && innerWidth > 900) document.body.classList.add('nav-collapsed');
  app.innerHTML = `<div class="app"><aside class="side" aria-label="Menu principal"><div class="logo">${LOGO}</div><nav class="menu"></nav></aside><button class="edge" id="edge" aria-label="Recolher ou expandir o menu">${icon('chev')}</button><div class="scrim"></div>
<div class="main"><header class="top"><button class="ic" id="burger" aria-label="Abrir ou fechar o menu">${icon('menu')}</button><span class="divider"></span><h1 id="ttl"></h1><span class="sp"></span>
<div class="rel"><button class="ic bell" id="bell" aria-label="Notificações">${icon('bell')}<b class="badge" hidden></b></button><div class="pop" id="npop" hidden></div></div><span class="divider"></span>
<div class="rel"><button class="who" id="who" aria-label="Menu do usuário"><span class="av">${icon('user')}</span>${icon('chev')}</button>
<div class="pop" id="upop" hidden><div class="ph"><div><b>${esc(me.name)}</b><br><small class="mu">@${esc(me.username)} · ${me.role === 'admin' ? 'Administrador' : 'Funcionário'}</small></div></div><button class="ni row" id="out">${icon('out')} Sair</button></div></div></header>
<main class="view" id="view"></main></div></div>`;
  const $ = (s) => document.querySelector(s), pop = (id) => document.getElementById(id);
  const toggleNav = () => (innerWidth <= 900 ? document.body.classList.toggle('nav-open') : document.body.classList.toggle('nav-collapsed')); // só nesta sessão; "Iniciar recolhida" fica em Configurações
  $('#burger').onclick = toggleNav; $('#edge').onclick = toggleNav;
  $('.scrim').onclick = () => document.body.classList.remove('nav-open');
  $('.menu').onclick = (e) => {
    if (e.target.closest('[data-cfg]')) { document.body.classList.remove('nav-open'); return settings(); }
    const b = e.target.closest('[data-p]'); if (b) { document.body.classList.remove('nav-open'); go(b.dataset.p); }
  };
  $('#bell').onclick = () => { pop('upop').hidden = true; pop('npop').hidden = !pop('npop').hidden; };
  $('#who').onclick = () => { pop('npop').hidden = true; pop('upop').hidden = !pop('upop').hidden; };
  $('#out').onclick = async () => { try { await api('/logout', 'POST'); } catch { /* a sessão local é descartada de qualquer forma */ } me = null; clearInterval(timer); login(); };
  pop('npop').onclick = async (e) => {
    if (e.target.closest('#mr')) { try { await api('/notifications', 'POST'); } catch { /* ignora */ } return poll(); }
    const n = e.target.closest('.ni');
    if (n && n.dataset.o) { pop('npop').hidden = true; os.openOs(n.dataset.o, (ch) => { if (ch) cur.page.reload(); poll(); }); }
  };
  os.setUser(me); go(location.hash.slice(1)); if (!document.body.dataset.page) go('os');
  paintNotes(); poll(); clearInterval(timer); timer = setInterval(poll, 30000);
}

boot();
