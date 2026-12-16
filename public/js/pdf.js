// "Baixar OS": monta o PDF da Ordem de Serviço no navegador (biblioteca pdf-lib, arquivo local em /js/vendor).
// Segurança: todos os dados vêm das rotas autenticadas (GET /os/:id e GET /files/:id). O servidor já aplica o acesso à OS e
// remove o valor de quem não tem can_view_value; as imagens vêm de links assinados de 60 s. Nada é público.
import { api } from './api.js';
import { toast, money, fmtDate } from './ui.js';

const ST = { pendente: 'Pendente', andamento: 'Em Produção', concluido: 'Concluído' }, PR = { urgente: 'Urgente', media: 'Média', baixa: 'Baixa' };
const AD = { laminado: 'Laminado', verniz: 'Verniz', nenhum: 'Nenhum' }, CU = { com: 'Com recorte', sem: 'Sem recorte' };
const CATS = [['local', 'Fotos do local'], ['referencia', 'Fotos de referência'], ['execucao', 'Fotos durante a execução'], ['concluido', 'Fotos depois da conclusão'], ['outros', 'Outras imagens']];
const SHORT = { local: 'Local', referencia: 'Referência', execucao: 'Execução', concluido: 'Conclusão', outros: 'Outros' };
const IMG = /\.(jpe?g|png|gif|webp)$/i, MAXPX = 2000, W = 595.28, H = 841.89, M = 40, FOOT = 46;

let libP;
const lib = () => (libP ??= new Promise((ok, no) => {
  if (window.PDFLib) return ok(window.PDFLib);
  const s = document.createElement('script'); s.src = '/js/vendor/pdf-lib.min.js';
  s.onload = () => ok(window.PDFLib); s.onerror = () => { libP = null; no(new Error('Não foi possível carregar o gerador de PDF.')); };
  document.head.append(s);
}));

const clean = (s) => String(s ?? '').replace(/\r/g, '').replace(/\t/g, ' ').replace(/[^\n\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u20ac]/g, '?');
const dt = (s) => { const d = new Date(s); return isNaN(d) ? '—' : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).replace(',', ''); };
function wrap(text, font, size, maxW) {
  const out = [];
  for (const para of clean(text).split('\n')) {
    let line = '';
    for (let w of para.split(' ')) {
      while (font.widthOfTextAtSize(w, size) > maxW) { // palavra maior que a linha: quebra por caracteres
        let n = w.length; while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > maxW) n--;
        if (line) { out.push(line); line = ''; }
        out.push(w.slice(0, n)); w = w.slice(n);
      }
      const t = line ? line + ' ' + w : w;
      if (line && font.widthOfTextAtSize(t, size) > maxW) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

async function toJpeg(id) { // converte qualquer formato (jpg/png/gif/webp) e respeita a rotação EXIF da foto
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 30000);
  try {
    const r = await fetch('/api/files/' + id, { signal: ac.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const bmp = await createImageBitmap(await r.blob()), k = Math.min(1, MAXPX / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k)), c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h); if (bmp.close) bmp.close();
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
    if (!blob) throw new Error('conversão falhou');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
  } finally { clearTimeout(t); }
}

export async function buildPdf(d, onImage = () => {}) {
  const { PDFDocument, StandardFonts, rgb } = await lib();
  const pdf = await PDFDocument.create(), F = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  const RED = rgb(0.91, 0.08, 0.11), YEL = rgb(1, 0.82, 0.12), INK = rgb(0.09, 0.1, 0.12), MUT = rgb(0.4, 0.42, 0.46), LINE = rgb(0.86, 0.87, 0.89), BG = rgb(0.96, 0.96, 0.97);
  const num = String(d.id).padStart(6, '0'), CW = W - 2 * M;
  let page, y; const pages = [];
  const txt = (s, x, yy, size, font = F, color = INK) => page.drawText(clean(s), { x, y: yy, size, font, color });
  const strip = (yy) => { page.drawRectangle({ x: 0, y: yy, width: W * 0.78, height: 4, color: RED }); page.drawRectangle({ x: W * 0.78, y: yy, width: W * 0.22, height: 4, color: YEL }); };
  const first = async () => {
    page = pdf.addPage([W, H]); pages.push(page);
    page.drawRectangle({ x: 0, y: H - 88, width: W, height: 88, color: rgb(0.05, 0.05, 0.05) }); strip(H - 92);
    try { const logo = await pdf.embedPng(await (await fetch('/img/logo.png')).arrayBuffer()), s = 52 / logo.height; page.drawImage(logo, { x: M, y: H - 70, width: logo.width * s, height: 52 }); }
    catch { txt('QUALITEC', M, H - 55, 22, B, rgb(1, 1, 1)); }
    const t1 = 'ORDEM DE SERVIÇO', t2 = 'Nº ' + num;
    txt(t1, W - M - B.widthOfTextAtSize(clean(t1), 11), H - 38, 11, B, rgb(1, 1, 1)); txt(t2, W - M - B.widthOfTextAtSize(t2, 24), H - 66, 24, B, YEL);
    y = H - 122;
  };
  const next = () => { page = pdf.addPage([W, H]); pages.push(page); strip(H - 8); txt(`Ordem de Serviço Nº ${num}`, M, H - 30, 9, B, MUT); y = H - 52; };
  const room = (h) => { if (y - h < FOOT) next(); };
  const head = (t) => { room(50); page.drawRectangle({ x: M, y: y - 14, width: 4, height: 16, color: RED }); txt(t.toUpperCase(), M + 12, y - 10, 10.5, B); y -= 28; };
  const para = (t, size = 10.5, color = INK) => { for (const l of wrap(t, F, size, CW)) { room(size + 6); txt(l, M, y - size, size, F, color); y -= size + 4; } y -= 6; };

  await first();
  const title = wrap(d.description, B, 16, CW); for (const l of title) { txt(l, M, y - 16, 16, B); y -= 21; }
  y -= 4;
  const chip = (label, bg, fg, x) => { const w = B.widthOfTextAtSize(clean(label), 9.5) + 22; page.drawRectangle({ x, y: y - 20, width: w, height: 20, color: bg }); txt(label, x + 11, y - 14, 9.5, B, fg); return x + w + 8; };
  let cx = chip(ST[d.status] || d.status, rgb(0.15, 0.16, 0.19), rgb(1, 1, 1), M);
  chip('Prioridade: ' + (PR[d.priority] || 'Média'), d.priority === 'urgente' ? RED : d.priority === 'baixa' ? rgb(0.12, 0.62, 0.33) : rgb(0.96, 0.64, 0.0), d.priority === 'media' ? rgb(0.16, 0.11, 0) : rgb(1, 1, 1), cx);
  y -= 32;

  head('Dados da ordem de serviço');
  const cells = [['Criada em', dt(d.created_at)], ['Prazo de entrega', fmtDate(d.deadline)], ['Responsável', d.assignee || 'Não definido'], ['Criada por', d.creator || '—'],
    ['Agendamento', d.sched_date ? `${fmtDate(d.sched_date)} às ${d.sched_time}` : 'Não agendada'], ['Quantidade', String(d.quantity)],
    ...(d.value == null ? [] : [['Valor', money(d.value).replace(/\u00a0/g, ' ')]]), ['Local do serviço', d.location || '—'], ['Adesivo', AD[d.adhesive] || '—'], ['Recorte na máquina', CU[d.cut] || '—']];
  const cw = (CW - 10) / 2;
  for (let i = 0; i < cells.length; i += 2) {
    const pair = cells.slice(i, i + 2), ls = pair.map(([, v]) => wrap(v, F, 10.5, cw - 20)), h = 26 + Math.max(...ls.map((l) => l.length)) * 14;
    room(h + 8);
    pair.forEach(([k], j) => {
      const x = M + j * (cw + 10); page.drawRectangle({ x, y: y - h, width: cw, height: h, color: BG, borderColor: LINE, borderWidth: 0.6 });
      txt(k.toUpperCase(), x + 10, y - 16, 7.5, B, MUT); ls[j].forEach((l, n) => txt(l, x + 10, y - 31 - n * 14, 10.5));
    });
    y -= h + 8;
  }
  y -= 6;
  if (d.notes) { head('Observações do pedido'); para(d.notes); }
  if (d.notes_list && d.notes_list.length) { head('Observações registradas'); d.notes_list.forEach((n) => para(`${n.name} — ${dt(n.created_at)}\n${n.text}`, 10)); }

  const files = d.files || [], imgs = files.filter((f) => IMG.test(f.name)), others = files.filter((f) => !IMG.test(f.name)), failed = [];
  if (imgs.length) {
    room(300); head(`Imagens anexadas (${imgs.length})`); // o título acompanha a primeira linha de imagens
    const one = imgs.length === 1, colW = one ? CW : (CW - 12) / 2, maxH = one ? 420 : 235;
    const order = CATS.flatMap(([c]) => imgs.filter((f) => f.category === c)); // todas as imagens, em fluxo contínuo de 2 colunas
    for (let i = 0; i < order.length; i += one ? 1 : 2) {
      const row = [];
      for (const f of order.slice(i, i + (one ? 1 : 2))) {
        let img = null; try { const j = await toJpeg(f.id); img = { im: await pdf.embedJpg(j.bytes), jw: j.w, jh: j.h }; } catch { failed.push(f.name); }
        onImage(); row.push({ f, img });
      }
      const sizes = row.map(({ img }) => { if (!img) return { w: colW, h: 70 }; const k = Math.min(colW / img.jw, maxH / img.jh); return { w: img.jw * k, h: img.jh * k }; });
      const rh = Math.max(...sizes.map((s) => s.h)) + 22; room(rh + 6);
      row.forEach(({ f, img }, j) => {
        const x = M + j * (colW + 12), s = sizes[j];
        if (img) page.drawImage(img.im, { x: x + (colW - s.w) / 2, y: y - s.h, width: s.w, height: s.h });
        else { page.drawRectangle({ x, y: y - 70, width: colW, height: 70, color: BG, borderColor: LINE, borderWidth: 0.6 }); txt('Imagem não pôde ser carregada', x + 10, y - 32, 9.5, B, MUT); }
        const full = `${SHORT[f.category] || 'Outros'} · ${f.name}`; let cap = clean(full); while (cap.length > 4 && F.widthOfTextAtSize(cap, 8) > colW) cap = cap.slice(0, -2);
        txt(cap + (cap.length < full.length ? '…' : ''), x, y - Math.max(s.h, 70) - 12, 8, F, MUT);
      });
      y -= rh;
    }
  }
  if (others.length) { head('Outros anexos (não incluídos no PDF)'); others.forEach((f) => para('• ' + f.name, 9.5, MUT)); }

  pages.forEach((p, i) => {
    p.drawRectangle({ x: M, y: 40, width: CW, height: 0.6, color: LINE });
    p.drawText(clean(`Qualitec Comunicação Visual · Ordem de Serviço Nº ${num} · Gerado em ${dt(new Date())}`), { x: M, y: 26, size: 8, font: F, color: MUT });
    const t = `Página ${i + 1} de ${pages.length}`; p.drawText(t, { x: W - M - F.widthOfTextAtSize(t, 8), y: 26, size: 8, font: F, color: MUT });
  });
  return { bytes: await pdf.save(), failed, total: imgs.length };
}

export async function downloadOs(id, btn) {
  const label = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.textContent = 'Gerando PDF…'; }
  try {
    const d = await api('/os/' + id); // 404 se o usuário não tem acesso à OS; valor vem nulo sem can_view_value
    const r = await buildPdf(d), name = `OS-${String(d.id).padStart(6, '0')}-Qualitec.pdf`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' })); a.download = name; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    if (r.failed.length) toast(`PDF gerado, mas ${r.failed.length} de ${r.total} imagem(ns) não puderam ser carregadas: ${r.failed.join(', ')}`, true);
    else toast('PDF gerado: ' + name);
  } catch (e) { toast('Não foi possível gerar o PDF: ' + e.message, true); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = label; } }
}
