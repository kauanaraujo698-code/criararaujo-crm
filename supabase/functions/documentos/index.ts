// Edge Function "documentos" – gera recibo, comprovante e contrato em PDF (A4, mesmo layout do CRM) e manda no WhatsApp do dono.
// Chamada pelo assistente do WhatsApp (avisos) com x-agente = token de registros col ag_cron, ou pelo dono logado no CRM.
// Publique com "Verify JWT" DESLIGADO.
import { PDFDocument, StandardFonts, rgb, PDFFont, PDFImage, PDFPage } from "npm:pdf-lib@1.17.1";
import { parse, HTMLElement, TextNode, Node } from "npm:node-html-parser@6.1.13";
import { configurar, MOD, montarContrato, varsPadrao, extenso, money, dataExt, fd, emp, hoje } from "./modelos.js";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-agente", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const SB = Deno.env.get("SUPABASE_URL")!;
const DONO = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",")[0].trim();
function chave(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* antiga */ }
  return Deno.env.get("SUPABASE_" + "SERVICE_ROLE_KEY") || "";
}
const K = chave();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K, "Content-Type": "application/json" } : { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };
type Row = { id: string; data: Record<string, any> };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
async function ler(col: string, extra = ""): Promise<Row[]> {
  const r = await fetch(`${SB}/rest/v1/registros?select=id,data&user_id=eq.${DONO}&col=eq.${col}${extra}`, { headers: H });
  return r.ok ? await r.json() : [];
}
async function gravar(col: string, id: string, data: unknown) {
  await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: DONO, col, id, data, atualizado: new Date().toISOString() }) });
}
async function waha(path: string, body: unknown) {
  const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, ""), key = Deno.env.get("WAHA_API_KEY") || "";
  const r = await fetch(base + path, { method: "POST", body: JSON.stringify(body), headers: { "X-Api-Key": key, "Content-Type": "application/json", Accept: "application/json" }, signal: AbortSignal.timeout(40000) });
  return { ok: r.ok, j: await r.json().catch(() => ({})) as Record<string, any> };
}
const norm = (s: unknown) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

// ---------- recibo (mesmo HTML do CRM) ----------
const escH = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const MSG_REC = "Pagamento confirmado! Obrigado pela confiança na Criar Araújo. Seguimos juntos fazendo a sua marca crescer.";
function montarRecibo(p: Record<string, any>, c: Record<string, any>, numero: string, cfg: Record<string, any>, titulo: string) {
  const E = emp(); const ref = p.ref || "serviços prestados";
  const cab = `<div class="ph"><img src="LOGO"><span>${escH(titulo === "COMPROVANTE" ? "Comprovante de pagamento" : "Recibo de pagamento")}</span></div>`;
  return `${cab}<div class="pb">
  <div class="rch"><div><h1 class="rc">${titulo}</h1><p class="sub">Nº ${escH(numero)}</p></div><div class="rcv">${escH(money(p.valor))}</div></div>
  <p class="rct">Recebemos de <b>${escH(c.empresa || c.nome || "—")}</b>${c.documento ? `, inscrito(a) sob ${escH(c.documento)}` : ""}, a importância de <b>${escH(money(p.valor))}</b> (${escH(extenso(p.valor))}), referente a <b>${escH(ref)}</b>.</p>
  <table class="avoid"><tr><th>Forma de pagamento</th><td>${escH(p.metodo || "—")}</td><th>Data do pagamento</th><td>${escH(fd(p.pagoEm))}</td></tr></table>
  <div class="rcm">✓ ${escH(cfg.msgRecibo || MSG_REC)}</div>
  <p>${escH(E.cidade)}, ${escH(dataExt(p.pagoEm || hoje()))}.</p>
  <div class="assn avoid um"><div class="sg">${cfg.assinatura ? '<img class="sig" src="SIG">' : '<div class="sigsp"></div>'}<div class="ln"></div><b>${escH(E.rep)} – ${escH(E.razao)}</b><br>${escH(E.cnpj)}</div></div></div>`;
}

// ---------- HTML do CRM → PDF A4 (794px = 595,28pt) ----------
const PX = 595.28 / 794, PW = 595.28, PH = 841.89, ML = 44 * PX, CW = (794 - 88) * PX, BOT = 30, TOPN = 36;
const PRETO = rgb(0, 0, 0), TXT = rgb(0.082, 0.082, 0.082), AMA = rgb(1, 0.871, 0.349), CINZA = rgb(0.333, 0.333, 0.333), BORDA = rgb(0.85, 0.85, 0.85), THBG = rgb(0.953, 0.953, 0.953), RCMBG = rgb(0.98, 0.98, 0.98);
type Run = { t: string; b: boolean; s: number; br?: boolean };
class Doc {
  pdf!: PDFDocument; pg!: PDFPage; y = 0; f!: PDFFont; fb!: PDFFont; logo?: PDFImage; sig?: PDFImage; chars!: Set<number>;
  async init(logo?: Uint8Array, sig?: Uint8Array) {
    this.pdf = await PDFDocument.create(); this.f = await this.pdf.embedFont(StandardFonts.Helvetica); this.fb = await this.pdf.embedFont(StandardFonts.HelveticaBold);
    this.chars = new Set(this.f.getCharacterSet());
    if (logo) try { this.logo = await this.pdf.embedPng(logo); } catch { /* sem logo */ }
    if (sig) try { this.sig = await this.pdf.embedPng(sig); } catch { /* sem assinatura */ }
    this.novaPagina(true);
  }
  novaPagina(primeira = false) { this.pg = this.pdf.addPage([PW, PH]); this.y = primeira ? PH : PH - TOPN; }
  limpa(s: string) { return [...s.replace(/\u00a0/g, " ").replace(/₲/g, "G").replace(/[✓✔]/g, "")].map((c) => this.chars.has(c.codePointAt(0)!) ? c : "").join(""); }
  // soma letra a letra: widthOfTextAtSize aplica kerning, mas drawText não — senão some o espaço depois de "CONTRATANTE"
  w(t: string, b: boolean, s: number) { const f = b ? this.fb : this.f; let x = 0; for (const c of t) x += f.widthOfTextAtSize(c, s); return x; }
  garante(h: number) { if (this.y - h < BOT) this.novaPagina(); }
  // quebra runs em linhas (palavras)
  linhas(runs: Run[], largura: number) {
    const out: { ws: { t: string; b: boolean; s: number; w: number }[]; fim: boolean }[] = []; let cur: { t: string; b: boolean; s: number; w: number }[] = [], cw = 0;
    const flush = (fim: boolean) => { while (cur.length && !cur[cur.length - 1].t.trim()) cur.pop(); out.push({ ws: cur, fim }); cur = []; cw = 0; };
    for (const r of runs) {
      if (r.br) { flush(true); continue; }
      for (const parte of this.limpa(r.t).split(/(\s+)/)) {
        if (!parte) continue; const esp = /^\s+$/.test(parte); const t = esp ? " " : parte; const wd = this.w(t, r.b, r.s);
        if (esp) { if (cur.length) { cur.push({ t, b: r.b, s: r.s, w: wd }); cw += wd; } continue; }
        if (cw + wd > largura && cur.length) flush(false);
        cur.push({ t, b: r.b, s: r.s, w: wd }); cw += wd;
      }
    }
    if (cur.length) flush(true);
    if (out.length) out[out.length - 1].fim = true;
    return out;
  }
  altura(runs: Run[], largura: number, lh: number) { return this.linhas(runs, largura).length * lh; }
  texto(runs: Run[], x: number, largura: number, lh: number, al: "l" | "c" | "j" | "r" = "l", cor = TXT, simular = false) {
    const ls = this.linhas(runs, largura); let h = 0;
    for (const l of ls) {
      if (!simular) this.garante(lh);
      const tot = l.ws.reduce((a, b) => a + b.w, 0); const esp = l.ws.filter((x) => x.t === " ").length;
      let cx = al === "c" ? x + (largura - tot) / 2 : al === "r" ? x + largura - tot : x; const extra = al === "j" && !l.fim && esp ? (largura - tot) / esp : 0;
      const s0 = Math.max(...l.ws.map((x) => x.s), 10);
      if (!simular) for (const p of l.ws) { if (p.t !== " ") this.pg.drawText(p.t, { x: cx, y: this.y - lh + (lh - s0) / 2 + s0 * 0.22, size: p.s, font: p.b ? this.fb : this.f, color: cor }); cx += p.w + (p.t === " " ? extra : 0); }
      if (!simular) this.y -= lh; h += lh;
    }
    return h;
  }
}
const temCl = (e: HTMLElement, c: string) => (e.getAttribute("class") || "").split(/\s+/).includes(c);
function runs(n: Node, s: number, b = false, out: Run[] = []): Run[] {
  if (n instanceof TextNode) { const t = n.text.replace(/\s+/g, " "); if (t) out.push({ t: decode(t), b, s }); return out; }
  if (!(n instanceof HTMLElement)) return out;
  const tg = (n.tagName || "").toLowerCase();
  if (tg === "br") { out.push({ t: "", b, s, br: true }); return out; }
  if (tg === "img") return out;
  const bb = b || tg === "b" || tg === "strong" || tg === "th"; const ss = tg === "small" ? s * 0.9 : s;
  for (const c of n.childNodes) runs(c, ss, bb, out);
  return out;
}
function decode(t: string) { return t.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)); }
const pt = (px: number) => px * PX;

async function renderHtml(d: Doc, html: string) {
  const root = parse(html, { comment: false });
  const ctt = /class="[^"]*\bctt\b/.test(html);
  const bloco = (el: HTMLElement) => {
    const tg = (el.tagName || "").toLowerCase();
    if (tg === "div" && temCl(el, "ph")) { // cabeçalho preto com logo
      const h = pt(96); d.pg.drawRectangle({ x: 0, y: d.y - h, width: PW, height: h, color: PRETO }); d.pg.drawRectangle({ x: 0, y: d.y - h - pt(4), width: PW, height: pt(4), color: AMA });
      if (d.logo) { const lh = pt(56), lw = lh * d.logo.width / d.logo.height; d.pg.drawImage(d.logo, { x: ML, y: d.y - pt(20) - lh, width: lw, height: lh }); }
      const lab = d.limpa(el.querySelector("span")?.text || ""); const s = pt(13.5); d.pg.drawText(lab, { x: PW - ML - d.w(lab, true, s), y: d.y - h / 2 - s * 0.35, size: s, font: d.fb, color: AMA });
      d.y -= h + pt(4); return;
    }
    if (tg === "div" && temCl(el, "pb")) { d.y -= pt(26); for (const c of el.childNodes) if (c instanceof HTMLElement) bloco(c); return; }
    if (tg === "h1") {
      if (temCl(el, "cttit")) { d.y -= pt(4); d.texto(runs(el, pt(17), true), ML, CW, pt(17 * 1.3), "c", PRETO); d.y -= pt(16); }
      else { d.texto(runs(el, pt(23), true), ML, CW, pt(26), "l", PRETO); d.y -= pt(4); }
      return;
    }
    if (tg === "h2") {
      if (ctt) { d.y -= pt(16); d.garante(pt(60)); d.texto(runs(el, pt(13), true), ML, CW, pt(18), "l", PRETO); d.y -= pt(6); }
      else { d.y -= pt(20); d.garante(pt(60)); d.texto(runs(el, pt(15), true), ML, CW, pt(20), "l", PRETO); d.pg.drawRectangle({ x: ML, y: d.y - pt(3), width: CW, height: pt(2), color: AMA }); d.y -= pt(11); }
      return;
    }
    if (tg === "p") {
      const s = temCl(el, "rct") ? pt(14) : temCl(el, "sub") ? pt(12) : pt(12.5); const lh = temCl(el, "rct") ? s * 1.7 : s * 1.55;
      const mt = temCl(el, "rct") ? pt(14) : temCl(el, "ci") ? pt(4) : pt(6);
      d.y -= mt; d.texto(runs(el, s), ML, CW, lh, ctt && !/text-align:\s*(left|center)/.test(el.getAttribute("style") || "") ? "j" : (/center/.test(el.getAttribute("style") || "") ? "c" : "l"), temCl(el, "sub") ? CINZA : TXT); d.y -= mt; return;
    }
    if (tg === "div" && temCl(el, "chk")) { d.y -= pt(4); for (const p of el.querySelectorAll("p")) { d.y -= pt(2); d.texto(runs(p, pt(12.5)), ML + pt(18), CW - pt(18), pt(12.5 * 1.55), "j"); } d.y -= pt(6); return; }
    if (tg === "div" && temCl(el, "rch")) {
      const h1 = el.querySelector("h1"), sub = el.querySelector(".sub"), v = el.querySelector(".rcv");
      const vs = pt(26), vt = d.limpa(v?.text || ""), vw = d.w(vt, true, vs) + pt(36), vh = vs + pt(20);
      d.garante(vh + pt(20)); const y0 = d.y;
      d.pg.drawText(d.limpa(h1?.text || ""), { x: ML, y: y0 - pt(34), size: pt(34), font: d.fb, color: PRETO });
      d.pg.drawText(d.limpa(sub?.text || ""), { x: ML, y: y0 - pt(34) - pt(22), size: pt(12), font: d.f, color: CINZA });
      d.pg.drawRectangle({ x: ML + CW - vw, y: y0 - pt(62), width: vw, height: vh, color: AMA });
      d.pg.drawText(vt, { x: ML + CW - vw + pt(18), y: y0 - pt(62) + pt(14), size: vs, font: d.fb, color: PRETO });
      d.y = y0 - pt(62) - pt(14); return;
    }
    if (tg === "div" && temCl(el, "rcm")) {
      const s = pt(13.5), lh = s * 1.55, rr = runs(el, s); const h = d.altura(rr, CW - pt(37), lh) + pt(24);
      d.y -= pt(18); d.garante(h); d.pg.drawRectangle({ x: ML, y: d.y - h, width: CW, height: h, color: RCMBG }); d.pg.drawRectangle({ x: ML, y: d.y - h, width: pt(5), height: h, color: AMA });
      // check desenhado (a fonte padrão não tem ✓)
      const cx = ML + pt(18), cy = d.y - pt(12) - lh / 2; d.pg.drawLine({ start: { x: cx, y: cy }, end: { x: cx + pt(4), y: cy - pt(4) }, thickness: 1.4, color: TXT }); d.pg.drawLine({ start: { x: cx + pt(4), y: cy - pt(4) }, end: { x: cx + pt(11), y: cy + pt(5) }, thickness: 1.4, color: TXT });
      d.y -= pt(12); d.texto(rr, ML + pt(37), CW - pt(37 + 16), lh); d.y -= pt(12) + pt(18); return;
    }
    if (tg === "table") {
      const rows = el.querySelectorAll("tr"); if (!rows.length) return; const nc = Math.max(...rows.map((r) => r.querySelectorAll("th,td").length));
      const cwid = CW / nc, padX = pt(8), padY = pt(6), s = pt(12), lh = s * 1.45;
      const alt = (r: HTMLElement) => Math.max(...r.querySelectorAll("th,td").map((c) => d.altura(runs(c, s, c.tagName.toLowerCase() === "th"), cwid - 2 * padX, lh))) + 2 * padY;
      const total = rows.reduce((a, r) => a + alt(r), 0); d.y -= pt(6); if (total < PH - TOPN - BOT) d.garante(total);
      for (const r of rows) {
        const h = alt(r); d.garante(h); const y0 = d.y; let x = ML;
        for (const c of r.querySelectorAll("th,td")) {
          const th = c.tagName.toLowerCase() === "th"; d.pg.drawRectangle({ x, y: y0 - h, width: cwid, height: h, color: th ? THBG : undefined, borderColor: BORDA, borderWidth: 0.75 });
          d.y = y0 - padY; d.texto(runs(c, s, th), x + padX, cwid - 2 * padX, lh, temCl(c, "nr") ? "r" : "l"); x += cwid;
        }
        d.y = y0 - h;
      }
      d.y -= pt(6); return;
    }
    if (tg === "div" && temCl(el, "assn")) {
      const sgs = el.querySelectorAll(".sg"); const um = temCl(el, "um") || sgs.length === 1 || /grid-template-columns:\s*1fr;/.test(el.getAttribute("style") || "");
      const gap = pt(44), larg = um ? pt(340) : (CW - gap) / 2, s = pt(12), lh = s * 1.5;
      const medir = (sg: HTMLElement) => { let h = 0; if (sg.querySelector("small")) h += s + pt(4); h += sg.querySelector("img.sig") ? pt(50) : pt(50); h += pt(7); const resto = sg.clone() as HTMLElement; resto.querySelectorAll("small,img,.sigsp,.ln,.tl").forEach((x) => x.remove()); h += d.altura(runs(resto, s), larg, lh) + sg.querySelectorAll(".tl").length * (lh + pt(4)); return h; };
      const h = Math.max(...sgs.map(medir)); d.y -= pt(30); d.garante(h); const y0 = d.y;
      sgs.forEach((sg, i) => {
        const x = um ? ML + (CW - larg) / 2 : ML + i * (larg + gap); d.y = y0;
        const sm = sg.querySelector("small"); if (sm) { d.texto([{ t: sm.text, b: true, s: s * 0.95 }], x, larg, s + pt(4), "c"); }
        if (sg.querySelector("img.sig") && d.sig) { const ih = pt(60), iw = Math.min(larg, ih * d.sig.width / d.sig.height); d.pg.drawImage(d.sig, { x: x + (larg - iw) / 2, y: d.y - ih + pt(10), width: iw, height: ih }); }
        d.y -= pt(50); d.pg.drawLine({ start: { x, y: d.y }, end: { x: x + larg, y: d.y }, thickness: 0.8, color: PRETO }); d.y -= pt(7);
        const resto = sg.clone() as HTMLElement; resto.querySelectorAll("small,img,.sigsp,.ln,.tl").forEach((x) => x.remove()); d.texto(runs(resto, s), x, larg, lh, "c");
        for (const tl of sg.querySelectorAll(".tl")) { d.y -= pt(4); d.texto(runs(tl, s), x, larg, lh, "l"); }
      });
      d.y = y0 - h; return;
    }
    // div genérico / outros: desce nos filhos; texto solto vira parágrafo
    const filhosEl = el.childNodes.filter((c) => c instanceof HTMLElement && /^(div|p|h1|h2|h3|table|ul|ol)$/i.test((c as HTMLElement).tagName || ""));
    if (filhosEl.length) { for (const c of el.childNodes) if (c instanceof HTMLElement) bloco(c); return; }
    if (tg === "ul" || tg === "ol") { for (const li of el.querySelectorAll("li")) { d.y -= pt(3); d.texto([{ t: "• ", b: false, s: pt(12.5) }, ...runs(li, pt(12.5))], ML + pt(12), CW - pt(12), pt(12.5 * 1.55)); } return; }
    const rr = runs(el, pt(12.5)); if (rr.some((r) => r.t.trim())) { d.y -= pt(6); d.texto(rr, ML, CW, pt(12.5 * 1.55), ctt ? "j" : "l"); d.y -= pt(6); }
  };
  for (const c of root.childNodes) if (c instanceof HTMLElement) bloco(c);
}

async function imgBytes(src: string): Promise<Uint8Array | undefined> {
  try {
    if (src.startsWith("data:")) return Uint8Array.from(atob(src.split(",")[1]), (c) => c.charCodeAt(0));
    const r = await fetch(src, { signal: AbortSignal.timeout(10000) }); if (r.ok) return new Uint8Array(await r.arrayBuffer());
  } catch { /* sem imagem */ }
}
async function pdfDe(html: string, cfg: Record<string, any>, ficha = false) {
  const d = new Doc(); await d.init(await imgBytes("https://crm.criararaujo.com.br/logo.png"), cfg.assinatura ? await imgBytes(String(cfg.assinatura)) : undefined);
  await renderHtml(d, html.replace(/src="data:[^"]*"/g, 'src="X"'));
  // recibo: uma folha só, na largura do papel e na altura do conteúdo (horizontal, igual ao CRM)
  if (ficha && d.pdf.getPageCount() === 1) { const fim = Math.max(0, d.y - pt(36)); d.pg.setMediaBox(0, fim, PW, PH - fim); d.pg.setCropBox(0, fim, PW, PH - fim); }
  return await d.pdf.save();
}
const nomeArq = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w\s.-]/g, "").replace(/\s+/g, " ").trim().slice(0, 90);

// ---------- montar documento ----------
async function gerar(corpo: Record<string, any>) {
  const cfg = (await ler("config"))[0]?.data || {}; configurar(cfg);
  const tipo = norm(corpo.tipo || "recibo"); const clientes = await ler("clientes");
  const achaCli = (id?: string, nome?: string) => (id && clientes.find((c) => c.id === id)) || (nome ? clientes.find((c) => norm(c.data.empresa).includes(norm(nome)) || norm(c.data.nome).includes(norm(nome))) : undefined);
  let html = "", nome = "", resumo = "";
  if (tipo === "recibo" || tipo === "comprovante") {
    const pags = await ler("pagamentos"); let p: Record<string, any> | undefined, pid = String(corpo.pagamentoId || "").replace(/^pag:/, "");
    if (pid) p = pags.find((x) => x.id === pid)?.data && { ...pags.find((x) => x.id === pid)!.data, id: pid };
    const cl = achaCli(String(corpo.clienteId || (p?.clienteId ?? "")).replace(/^cli:/, ""), corpo.cliente);
    if (!p && cl && !corpo.valor) { // último pago desse cliente
      const ult = pags.filter((x) => x.data.clienteId === cl.id && x.data.status === "pago").sort((a, b) => String(b.data.pagoEm || "").localeCompare(String(a.data.pagoEm || "")))[0];
      if (ult) p = { ...ult.data, id: ult.id };
    }
    if (!p) { if (!corpo.valor) throw new Error("não achei o pagamento — diga o cliente e o valor"); p = { id: "", clienteId: cl?.id, valor: +corpo.valor, descricao: corpo.descricao || "", metodo: corpo.metodo || "Pix", pagoEm: corpo.data || hoje(), status: "pago" }; }
    const c = achaCli(p.clienteId)?.data || cl?.data || { nome: corpo.cliente || "—" };
    const trabs = p.trabalhoId ? await ler("trabalhos", `&id=eq.${encodeURIComponent(p.trabalhoId)}`) : []; const t = trabs[0]?.data;
    p.ref = [p.descricao, t && t.titulo !== p.descricao ? t.titulo : ""].filter(Boolean).join(" – ") || "serviços prestados";
    const pagos = pags.filter((x) => x.data.status === "pago").sort((a, b) => String(a.data.pagoEm || "").localeCompare(String(b.data.pagoEm || "")) || (a.id > b.id ? 1 : -1));
    const i = p.id ? pagos.findIndex((x) => x.id === p!.id) + 1 : pagos.length + 1; const numero = String(p.pagoEm || hoje()).slice(0, 4) + "-" + String(i || pagos.length + 1).padStart(4, "0");
    const tit = tipo === "comprovante" ? "COMPROVANTE" : "RECIBO";
    html = montarRecibo(p, c, numero, cfg, tit); nome = `${tit === "RECIBO" ? "Recibo" : "Comprovante"} ${numero} - ${c.empresa || c.nome || ""}`;
    resumo = `${tit === "RECIBO" ? "Recibo" : "Comprovante"} de ${money(p.valor)} – ${c.empresa || c.nome || ""}`;
  } else if (tipo === "contrato") {
    const cts = await ler("contratos"); const cl = achaCli(String(corpo.clienteId || "").replace(/^cli:/, ""), corpo.cliente);
    let o = corpo.contratoId ? cts.find((x) => x.id === String(corpo.contratoId).replace(/^ct:/, "")) : undefined;
    const mk = corpo.modelo && MOD[corpo.modelo] ? String(corpo.modelo) : "";
    if (!o && cl && !mk) o = cts.filter((x) => x.data.clienteId === cl.id && x.data.status !== "cancelado").sort((a, b) => String(b.data.criado || "").localeCompare(String(a.data.criado || "")))[0];
    if (o && o.data.html) { html = o.data.html; const c = achaCli(o.data.clienteId)?.data || {}; nome = `Contrato ${MOD[o.data.modelo]?.curto || MOD[o.data.modelo]?.nome || ""} - ${c.empresa || c.nome || ""}`; resumo = nome; }
    else {
      if (!mk) throw new Error(`diga o tipo de contrato (${Object.entries(MOD).map(([k, m]: [string, any]) => m.nome).join(", ")}) e o cliente`);
      if (!cl) throw new Error("não achei esse cliente no CRM");
      const v = { ...varsPadrao(mk, cl.data), ...(corpo.vars || {}) }; html = montarContrato(mk, v, cl.data);
      const id = "ct_" + Date.now().toString(36); await gravar("contratos", id, { modelo: mk, clienteId: cl.id, vars: v, html, status: "rascunho", criado: new Date().toISOString(), origem: "WhatsApp" });
      nome = `Contrato ${(MOD as any)[mk].curto || (MOD as any)[mk].nome} - ${cl.data.empresa || cl.data.nome}`; resumo = nome + " (salvo como rascunho no CRM)";
    }
  } else throw new Error("tipo de documento inválido (recibo, comprovante ou contrato)");
  return { pdf: await pdfDe(html, cfg, tipo === "recibo" || tipo === "comprovante"), nome: nomeArq(nome) + ".pdf", resumo, cfg };
}

async function chatDono(cfg: Record<string, any>) {
  const st = (await ler("push_estado", "&id=eq.zap"))[0]?.data || {}; if (st.chatId) return String(st.chatId);
  let num = String(cfg.zap?.numero || "").replace(/\D/g, ""); if (!num) return ""; if (!num.startsWith("55")) num = "55" + num; return num + "@c.us";
}
function b64(u: Uint8Array) { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const corpo = await req.json().catch(() => ({}));
    const tok = req.headers.get("x-agente") || ""; let ok = false;
    if (tok) { const t = (await ler("ag_cron", "&id=eq.token"))[0]?.data?.token; ok = !!t && t === tok; }
    if (!ok) { const a = req.headers.get("authorization") || ""; if (a) { const u = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: K, Authorization: a } }).then((r) => r.ok ? r.json() : null).catch(() => null); ok = !!u && u.id === DONO; } }
    if (!ok) return json({ error: "não autorizado" }, 401);
    const g = await gerar(corpo);
    if (corpo.baixar) return json({ ok: true, nome: g.nome, pdf: b64(g.pdf) });
    const chatId = String(corpo.chatId || "") || await chatDono(g.cfg); if (!chatId) throw new Error("WhatsApp do dono não configurado");
    const r = await waha("/api/sendFile", { session: "default", chatId, caption: String(corpo.legenda || "📄 " + g.resumo), file: { mimetype: "application/pdf", filename: g.nome, data: b64(g.pdf) } });
    if (!r.ok) throw new Error("WhatsApp: " + JSON.stringify(r.j).slice(0, 160));
    const x = r.j, id = typeof x.id === "string" ? x.id : (x.id?._serialized || (x.key?.id && `true_${x.key.remoteJid}_${x.key.id}`) || "crm_" + Date.now().toString(36));
    await gravar("wa_msgs", String(id).replace(/@s\.whatsapp\.net/, "@c.us"), { chatId, de: "eu", texto: "📄 " + g.nome, em: new Date().toISOString(), crm: true });
    return json({ ok: true, nome: g.nome, resumo: g.resumo });
  } catch (e) { return json({ error: (e as Error).message }, 400); }
});
