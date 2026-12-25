// Edge Function "publico" – formulário de briefing (link do cliente ou link geral) e agenda .ics para o Google Agenda.
// Sem login: acesso só por token. Publicada com "Verify JWT" desligado.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const SB = Deno.env.get("SUPABASE_URL")!;
function chave(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* antiga */ }
  return Deno.env.get("SUPABASE_" + "SERVICE_ROLE_KEY") || "";
}
const K = chave();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K, "Content-Type": "application/json" } : { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };
const FORM_PAD = {
  titulo: "BRIEFING INICIAL – CRIAR ARAÚJO",
  intro: "Queremos conhecer melhor sua empresa para desenvolver soluções alinhadas aos seus objetivos.",
  perguntas: [
    { q: "Qual é o nome da sua empresa?" }, { q: "Qual é o segmento de atuação da empresa?" }, { q: "Quais são os principais produtos ou serviços oferecidos?" },
    { q: "Há quanto tempo sua empresa está no mercado?" }, { q: "Qual é o Instagram e o site da empresa (se possuir)?" },
    { q: "Qual é o principal diferencial da sua empresa em relação aos concorrentes?" }, { q: "Quem é o público que você deseja alcançar?" },
    { q: "Qual é a região de atendimento da empresa?" },
    { q: "Qual é o seu principal objetivo neste momento?", ops: ["Aumentar as vendas.", "Atrair novos clientes.", "Fortalecer a marca.", "Melhorar a presença digital.", "Organizar processos.", "Outro."] },
    { q: "Qual é a sua maior dificuldade atualmente?" }, { q: "Como os clientes chegam até sua empresa hoje?" },
    { q: "Já investiu em marketing digital? Como foram os resultados?" }, { q: "Quais empresas ou marcas você utiliza como referência?" },
    { q: "O que você espera alcançar com nosso trabalho?" }, { q: "Existe alguma informação importante que deveríamos saber sobre sua empresa?" },
  ],
  rodape: "CRIAR ARAÚJO | Marketing e Tecnologia\nObrigado por dedicar alguns minutos para responder! Essas informações serão fundamentais para começarmos nosso trabalho.",
};
const q1 = async (path: string) => { const r = await fetch(`${SB}/rest/v1/registros?${path}&limit=1`, { headers: H }); return r.ok ? (await r.json())[0] : null; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
async function gravar(user: string, col: string, id: string, data: unknown) {
  const r = await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: user, col, id, data, atualizado: new Date().toISOString() }) });
  if (!r.ok) throw new Error("Falha ao salvar");
}
import { portalAuth } from "./portal.ts";
async function avisarDono(user: string, texto: string) {
  try { const tk = (await q1(`select=data&user_id=eq.${user}&col=eq.ag_cron&id=eq.token`))?.data?.token; if (!tk) return;
    await fetch(`${SB}/functions/v1/site`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": String(tk) }, body: JSON.stringify({ r: "avisar", texto }) }); } catch { /* aviso não bloqueia */ }
}
const icsTxt = (s: unknown) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const url = new URL(req.url);
    // ---------- Agenda .ics (assinada no Google Agenda) ----------
    if (req.method === "GET" && url.searchParams.get("r") === "ics") {
      const t = url.searchParams.get("t") || "";
      if (!/^[a-f0-9]{36}$/.test(t)) return new Response("Link inválido", { status: 400 });
      const cfg = await q1(`select=user_id&col=eq.config&data->>icsToken=eq.${t}`);
      if (!cfg) return new Response("Link inválido", { status: 404 });
      const r = await fetch(`${SB}/rest/v1/registros?select=id,data&user_id=eq.${cfg.user_id}&col=in.(agenda,clientes)`, { headers: H });
      const rows = (r.ok ? await r.json() : []) as { id: string; data: Record<string, any> }[];
      const nomes: Record<string, string> = {}; rows.forEach((x) => { if (x.data && x.data.nome && !x.data.data) nomes[x.id] = x.data.nome; });
      const TIPO: Record<string, string> = { gravacao: "Gravação", reuniao: "Reunião", entrega: "Entrega", outro: "" };
      const ev = rows.filter((x) => x.data && /^\d{4}-\d{2}-\d{2}$/.test(String(x.data.data || "")) && x.data.titulo).map((x) => {
        const e = x.data, d = String(e.data).replace(/-/g, "");
        let tempo: string;
        if (/^\d{2}:\d{2}$/.test(String(e.hora || ""))) {
          const ini = new Date(`${e.data}T${e.hora}:00`); const fim = new Date(ini.getTime() + (Number(e.duracao) || 60) * 60000);
          const f = (z: Date) => `${z.getFullYear()}${String(z.getMonth() + 1).padStart(2, "0")}${String(z.getDate()).padStart(2, "0")}T${String(z.getHours()).padStart(2, "0")}${String(z.getMinutes()).padStart(2, "0")}00`;
          tempo = `DTSTART;TZID=America/Sao_Paulo:${f(ini)}\r\nDTEND;TZID=America/Sao_Paulo:${f(fim)}`;
        } else {
          const n = new Date(`${e.data}T12:00:00`); n.setDate(n.getDate() + 1);
          tempo = `DTSTART;VALUE=DATE:${d}\r\nDTEND;VALUE=DATE:${n.toISOString().slice(0, 10).replace(/-/g, "")}`;
        }
        const cli = e.clienteId && nomes[e.clienteId] ? " – " + nomes[e.clienteId] : "";
        return `BEGIN:VEVENT\r\nUID:${x.id}@crm.criararaujo\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z\r\n${tempo}\r\nSUMMARY:${icsTxt((TIPO[e.tipo] ? TIPO[e.tipo] + ": " : "") + e.titulo + cli)}\r\nLOCATION:${icsTxt(e.local)}\r\nDESCRIPTION:${icsTxt(e.obs)}\r\nEND:VEVENT`;
      });
      const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Criar Araujo//CRM//PT\r\nCALSCALE:GREGORIAN\r\nX-WR-CALNAME:CRM Criar Araújo\r\nX-WR-TIMEZONE:America/Sao_Paulo\r\nREFRESH-INTERVAL;VALUE=DURATION:PT1H\r\nX-PUBLISHED-TTL:PT1H\r\n${ev.join("\r\n")}\r\nEND:VCALENDAR\r\n`;
      return new Response(ics, { headers: { ...cors, "Content-Type": "text/calendar; charset=utf-8" } });
    }
    // ---------- Briefing ----------
    const corpo = await req.json();
    if (String(corpo.acao || "").startsWith("portal") && ["portalLogin", "portalDefinirSenha", "portalTrocarSenha"].includes(corpo.acao)) return await portalAuth(corpo, req, { SB, q1, gravar, json });
    const t = String(corpo.t || "");
    if (!/^[a-f0-9]{36}$/.test(t)) return json({ error: "Link inválido." }, 400);
    // ---------- Proposta comercial (ver, aceitar com aceite eletrônico, recusar) ----------
    if (corpo.acao === "proposta" || corpo.acao === "aceitar" || corpo.acao === "recusar") {
      const p = await q1(`select=user_id,id,data&col=eq.propostas&data->>token=eq.${t}`);
      if (!p) return json({ error: "Proposta não encontrada ou cancelada." }, 404);
      const d = p.data as Record<string, any>, user = p.user_id as string;
      const cfg = (await q1(`select=data&user_id=eq.${user}&col=eq.config`))?.data || {};
      const e = cfg.empresa || {};
      const cli = d.clienteId ? await q1(`select=id,data&user_id=eq.${user}&col=eq.clientes&id=eq.${encodeURIComponent(d.clienteId)}`) : null;
      const itens = (Array.isArray(d.itens) ? d.itens : []).map((i: any) => ({ desc: String(i.desc || ""), valor: +i.valor || 0, mensal: !!i.mensal }));
      const total = itens.reduce((s: number, i: any) => s + i.valor, 0), mensal = itens.filter((i: any) => i.mensal).reduce((s: number, i: any) => s + i.valor, 0);
      const entrada = Math.round((d.entradaTipo === "valor" ? +d.entrada || 0 : total * (+d.entrada || 0) / 100) * 100) / 100;
      const hojeS = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
      const vencida = d.validade && d.validade < hojeS && d.status !== "aceita";
      const pix = e.pix ? { chave: e.pix, nome: e.pixNome || e.razao || "Criar Araujo", cidade: e.pixCidade || "Campinas" } : null;
      const pub = { titulo: d.titulo || "Proposta", cliente: cli?.data?.nome || d.clienteNome || "", empresa: e.razao || cfg.nome || "Criar Araújo", contato: e.tel || "", itens, total, mensal, entrada, condicoes: String(d.condicoes || ""), prazo: String(d.prazo || ""), validade: d.validade || "", status: vencida ? "vencida" : d.status || "enviada", aceite: d.aceite ? { nome: d.aceite.nome, em: d.aceite.em } : null, pix: d.status === "aceita" && entrada > 0 ? pix : null, txid: "PROP" + p.id.replace(/[^A-Za-z0-9]/g, "").slice(-10) };
      if (corpo.acao === "proposta") {
        if (!d.vistaEm) await gravar(user, "propostas", p.id, { ...d, vistaEm: new Date().toISOString(), status: d.status === "enviada" || !d.status ? "vista" : d.status });
        return json(pub);
      }
      if (d.status === "aceita" || d.status === "recusada") return json({ error: "Esta proposta já foi " + (d.status === "aceita" ? "aceita" : "recusada") + "." }, 409);
      if (vencida) return json({ error: "Esta proposta venceu. Fale com a gente para atualizar." }, 410);
      const agora = new Date().toISOString();
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "";
      const ipHash = ip ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + p.id)))).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16) : "";
      if (corpo.acao === "recusar") {
        await gravar(user, "propostas", p.id, { ...d, status: "recusada", recusa: { motivo: String(corpo.motivo || "").slice(0, 1000), em: agora } });
        return json({ ok: true, status: "recusada" });
      }
      const nome = String(corpo.nome || "").trim().slice(0, 120), doc = String(corpo.doc || "").replace(/[^\d]/g, "");
      if (nome.split(/\s+/).length < 2) return json({ error: "Digite seu nome completo." }, 400);
      if (doc.length !== 11 && doc.length !== 14) return json({ error: "Digite um CPF (11 números) ou CNPJ (14 números) válido." }, 400);
      if (corpo.concordo !== true) return json({ error: "Marque que você leu e concorda com a proposta." }, 400);
      const aceite = { nome, doc, em: agora, ipHash, ua: String(req.headers.get("user-agent") || "").slice(0, 160), total, entrada };
      // cria trabalho e cobrança da entrada no CRM
      const tid = "tp_" + uid(), cid = d.clienteId || "";
      await gravar(user, "trabalhos", tid, { clienteId: cid, titulo: d.titulo || "Proposta aceita", servico: itens.map((i: any) => i.desc).join(" + ").slice(0, 200), status: "afazer", prioridade: "alta", valor: total, descricao: `Proposta aceita em ${new Date(agora).toLocaleDateString("pt-BR")} por ${nome}.${d.prazo ? " Prazo: " + d.prazo + "." : ""}`, origem: "proposta", propostaId: p.id, criado: agora });
      let pagId = "";
      if (entrada > 0) { pagId = "pp_" + uid(); await gravar(user, "pagamentos", pagId, { clienteId: cid, trabalhoId: tid, descricao: `Entrada – ${d.titulo || "proposta"}`, valor: entrada, vencimento: hojeS, status: "pendente", metodo: "pix", origem: "proposta", propostaId: p.id, criado: agora }); }
      if (cli && cli.data.etapa !== "fechado") await gravar(user, "clientes", cli.id, { ...cli.data, etapa: "fechado", documento: cli.data.documento || doc });
      await gravar(user, "propostas", p.id, { ...d, status: "aceita", aceite, trabalhoId: tid, pagamentoId: pagId });
      return json({ ok: true, status: "aceita", entrada, pix: entrada > 0 ? pix : null, txid: pub.txid });
    }
    // ---------- Portal: documentos, checklist de boas-vindas e envio de arquivos ----------
    if (corpo.acao === "portalSite" || corpo.acao === "portalDepoimento") {
      const c = await q1(`select=user_id,id,data&col=eq.clientes&data->>portalToken=eq.${t}`);
      if (!c) return json({ error: "Link inválido ou expirado." }, 404);
      const quem = c.data.empresa || c.data.nome;
      if (corpo.acao === "portalSite") {
        const id = String(corpo.id || ""); if (!/^[\w-]{3,80}$/.test(id)) return json({ error: "Trabalho inválido." }, 400);
        const tr = await q1(`select=id,data&user_id=eq.${c.user_id}&col=eq.trabalhos&id=eq.${encodeURIComponent(id)}`);
        if (!tr || tr.data.clienteId !== c.id || !tr.data.sitePedido) return json({ error: "Pedido não encontrado." }, 404);
        const ok = corpo.ok === true, em = new Date().toISOString();
        await gravar(c.user_id, "trabalhos", tr.id, { ...tr.data, sitePedido: false, siteAutorizado: ok, siteRecusado: !ok, sitePublicado: ok, sitePublicadoEm: ok ? em : "", siteAutorizadoEm: em });
        await avisarDono(c.user_id, ok ? `🌐 *${quem} autorizou* mostrar "${tr.data.titulo}" no portfólio do site. Já está publicado.` : `🚫 ${quem} preferiu não mostrar "${tr.data.titulo}" no site.`);
        return json({ ok: true });
      }
      const texto = String(corpo.texto || "").trim().slice(0, 800), nome = String(corpo.nome || "").trim().slice(0, 80), cargo = String(corpo.cargo || "").trim().slice(0, 80);
      if (texto.length < 15) return json({ error: "Escreva um pouco mais sobre a sua experiência." }, 400);
      if (!nome) return json({ error: "Coloque seu nome." }, 400);
      if (corpo.autorizo !== true) return json({ error: "Marque a autorização para publicarmos." }, 400);
      const em = new Date().toISOString();
      await gravar(c.user_id, "depoimentos", "dp_" + uid(), { clienteId: c.id, texto, nome, cargo, empresa: quem, em, aprovado: false, autorizado: true });
      await gravar(c.user_id, "clientes", c.id, { ...c.data, depPedido: false, depEnviadoEm: em });
      await avisarDono(c.user_id, `💬 *Novo depoimento de ${quem}*\n\n"${texto.slice(0, 400)}"\n— ${nome}${cargo ? ", " + cargo : ""}\n\nAprove no CRM (Funil › Marketing da agência) para aparecer no site.`);
      return json({ ok: true });
    }
    if (corpo.acao === "portalDoc" || corpo.acao === "portalOnb" || corpo.acao === "portalUpload") {
      const c = await q1(`select=user_id,id,data&col=eq.clientes&data->>portalToken=eq.${t}`);
      if (!c) return json({ error: "Link inválido ou expirado." }, 404);
      if (corpo.acao === "portalOnb") {
        const o = c.data.onb || {}; const i = Number(corpo.i); if (!Array.isArray(o.itens) || !o.itens[i]) return json({ error: "Item inválido." }, 400);
        o.itens[i] = { ...o.itens[i], ok: !!corpo.ok, porCliente: true }; await gravar(c.user_id, "clientes", c.id, { ...c.data, onb: o }); return json({ ok: true });
      }
      if (corpo.acao === "portalDoc") {
        const tipo = String(corpo.tipo || ""), id = String(corpo.id || "");
        const row = await q1(`select=data&user_id=eq.${c.user_id}&col=eq.${tipo === "contrato" ? "contratos" : "pagamentos"}&id=eq.${encodeURIComponent(id)}`);
        if (!row || row.data.clienteId !== c.id || (tipo !== "contrato" && row.data.status !== "pago")) return json({ error: "Documento não encontrado." }, 404);
        const tk = await q1(`select=data&user_id=eq.${c.user_id}&col=eq.ag_cron&id=eq.token`);
        const r = await fetch(`${SB}/functions/v1/documentos`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": String(tk?.data?.token || "") }, body: JSON.stringify(tipo === "contrato" ? { tipo: "contrato", contratoId: id, baixar: true } : { tipo: "recibo", pagamentoId: id, baixar: true }) });
        const j = await r.json().catch(() => ({})); if (!r.ok || !j.pdf) return json({ error: j.error || "Não consegui gerar o PDF." }, 500);
        return json({ nome: j.nome, pdf: j.pdf });
      }
      // envio de arquivo pelo cliente (até 15 MB, em base64)
      const nome = String(corpo.nome || "arquivo").replace(/[^\w.\- ()]/g, "_").slice(0, 90) || "arquivo", mime = String(corpo.mime || "application/octet-stream").slice(0, 80);
      const b64 = String(corpo.data || ""); if (!b64 || b64.length > 21_000_000) return json({ error: "Arquivo vazio ou maior que 15 MB." }, 400);
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const path = `${c.user_id}/clientes/${c.id}/${Date.now().toString(36)}-${nome}`;
      const up = await fetch(`${SB}/storage/v1/object/arquivos/${encodeURI(path)}`, { method: "POST", headers: { apikey: H.apikey, ...(H.Authorization ? { Authorization: H.Authorization } : {}), "Content-Type": mime, "x-upsert": "false" }, body: bytes });
      if (!up.ok) return json({ error: "Falha ao enviar o arquivo." }, 500);
      const tipoA = mime.startsWith("image/") ? "foto" : mime.startsWith("video/") ? "vídeo" : mime === "application/pdf" ? "pdf" : "outro";
      await gravar(c.user_id, "arquivos", "ac_" + uid(), { clienteId: c.id, nome, tipo: tipoA, storage: "supa", assetId: path, tamanho: bytes.length, pasta: String(corpo.pasta || "Enviados pelo cliente").slice(0, 40), doCliente: true, criado: new Date().toISOString() });
      return json({ ok: true });
    }
    // ---------- Portal do cliente ----------
    if (corpo.acao === "portal") {
      const c = await q1(`select=user_id,id,data&col=eq.clientes&data->>portalToken=eq.${t}`);
      if (!c) return json({ error: "Link inválido ou expirado." }, 404);
      const r = await fetch(`${SB}/rest/v1/registros?select=col,id,data&user_id=eq.${c.user_id}&col=in.(trabalhos,pagamentos,posts,arquivos)&data->>clienteId=eq.${c.id}`, { headers: H });
      const rows = (r.ok ? await r.json() : []) as { col: string; id: string; data: Record<string, any> }[];
      const cfg = await q1(`select=data&user_id=eq.${c.user_id}&col=eq.config`);
      const cd = (cfg && cfg.data) || {};
      const cols: string[][] = Array.isArray(cd.colunas) && cd.colunas.length ? cd.colunas : [["afazer", "Pré-produção"], ["andamento", "Gravação / produção"], ["revisao", "Edição / revisão"], ["concluido", "Entregue"]];
      const de = (k: string) => rows.filter((x) => x.col === k).map((x) => ({ id: x.id, ...x.data }));
      const hj = new Date().toISOString().slice(0, 10);
      const trabalhos = de("trabalhos").map((x: any) => ({ titulo: x.titulo, servico: x.servico || "", status: (cols.find((s) => s[0] === x.status) || cols[0])[1], etapa: Math.max(0, cols.findIndex((s) => s[0] === x.status)), total: cols.length, prazo: x.prazo || "", concluido: x.status === "concluido", em: x.concluidoEm || "" }));
      const pagamentos = de("pagamentos").filter((x: any) => x.status !== "pago").map((x: any) => ({ id: x.id, descricao: x.descricao || "", valor: +x.valor || 0, vencimento: x.vencimento || "", atrasado: !!(x.vencimento && x.vencimento < hj) })).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
      const pagos = de("pagamentos").filter((x: any) => x.status === "pago").length;
      const posts = de("posts").filter((x: any) => x.status === "aprovacao").length;
      let arquivos: { nome: string; url: string; tipo: string; em: string }[] = [];
      if (c.data.portalArq !== false) {
        const A = de("arquivos").sort((a: any, b: any) => String(b.criado || "").localeCompare(String(a.criado || ""))).slice(0, 60) as any[];
        const ps = A.filter((x) => x.storage === "supa" && x.assetId).map((x) => x.assetId);
        const sig: Record<string, string> = {};
        if (ps.length) {
          const sr = await fetch(`${SB}/storage/v1/object/sign/arquivos`, { method: "POST", headers: H, body: JSON.stringify({ expiresIn: 86400, paths: ps }) });
          if (sr.ok) for (const z of await sr.json()) if (z.signedURL) sig[z.path] = SB + "/storage/v1" + z.signedURL;
        }
        arquivos = A.map((x) => ({ nome: x.nome || "Arquivo", tipo: x.tipo || "", em: x.criado || "", pasta: x.pasta || (x.doCliente ? "Enviados pelo cliente" : "Entregas"), url: x.storage === "supa" ? sig[x.assetId] || "" : (/^https:\/\//i.test(x.link || x.url || "") ? (x.link || x.url) : "") })).filter((x) => x.url);
      }
      const e = cd.empresa || {};
      const recibos = de("pagamentos").filter((x: any) => x.status === "pago").map((x: any) => ({ id: x.id, descricao: x.descricao || "Pagamento", valor: +x.valor || 0, em: x.pagoEm || "" })).sort((a, b) => b.em.localeCompare(a.em)).slice(0, 30);
      const rc = await fetch(`${SB}/rest/v1/registros?select=id,data&user_id=eq.${c.user_id}&col=eq.contratos&data->>clienteId=eq.${c.id}`, { headers: H });
      const contratos = ((rc.ok ? await rc.json() : []) as { id: string; data: Record<string, any> }[]).filter((x) => x.data.status !== "cancelado").map((x) => ({ id: x.id, titulo: x.data.titulo || (x.data.modelo ? "Contrato – " + x.data.modelo : "Contrato"), status: x.data.status || "", em: x.data.criado || "" }));
      const onb = c.data.onb && Array.isArray(c.data.onb.itens) ? c.data.onb.itens.map((x: any) => ({ t: x.t, ok: !!x.ok })) : [];
      const pagosAll = de("pagamentos").filter((x: any) => x.status === "pago");
      const ymd = (x: any) => String(x.pagoEm || x.vencimento || "").slice(0, 10);
      const mesAtual = hj.slice(0, 7);
      const porMesMap: Record<string, number> = {};
      for (const x of pagosAll as any[]) { const m = ymd(x).slice(0, 7); if (m) porMesMap[m] = (porMesMap[m] || 0) + (+x.valor || 0); }
      const porMes = Object.entries(porMesMap).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([mes, total]) => ({ mes, total }));
      const TR = de("trabalhos") as any[];
      const porProjeto = TR.map((x) => { const P = de("pagamentos").filter((p: any) => p.trabalhoId === x.id) as any[]; const pago = P.filter((p) => p.status === "pago").reduce((s, p) => s + (+p.valor || 0), 0), aberto = P.filter((p) => p.status !== "pago").reduce((s, p) => s + (+p.valor || 0), 0); return { titulo: x.titulo || "Trabalho", valor: +x.valor || 0, pago, aberto, concluido: x.status === "concluido" }; }).filter((x) => x.valor || x.pago || x.aberto);
      const semProj = (pagosAll as any[]).filter((p) => !p.trabalhoId || !TR.some((x) => x.id === p.trabalhoId)).reduce((s, p) => s + (+p.valor || 0), 0);
      if (semProj) porProjeto.push({ titulo: "Mensalidades e outros", valor: 0, pago: semProj, aberto: 0, concluido: false });
      const financeiro = { pagoMes: porMesMap[mesAtual] || 0, mesAtual, porMes, porProjeto, totalPago: (pagosAll as any[]).reduce((s, p) => s + (+p.valor || 0), 0), totalAberto: (de("pagamentos") as any[]).filter((p) => p.status !== "pago").reduce((s, p) => s + (+p.valor || 0), 0) };
      const temLogin = !!c.data.portalSenha;
      const pedidosSite = TR.filter((x) => x.sitePedido && !x.siteAutorizado).map((x) => ({ id: x.id, titulo: x.siteTitulo || x.titulo, link: x.siteLink || "" }));
      const depPedido = !!c.data.depPedido;
      return json({ pedidosSite, depPedido, financeiro, temLogin, login: c.data.portalLogin || "", recibos, contratos, onb, cliente: c.data.nome, trabalhos, pagamentos, pagos, posts, arquivos, aprovar: c.data.aprovToken || "", briefing: c.data.briefToken || "", aval: c.data.avalToken || "", pix: e.pix ? { chave: e.pix, nome: e.pixNome || e.razao || "Criar Araujo", cidade: e.pixCidade || "Campinas" } : null, contato: e.tel || "" });
    }
    // ---------- Avaliação ----------
    if (corpo.acao === "aval" || corpo.acao === "avaliar") {
      const c = await q1(`select=user_id,id,data&col=eq.clientes&data->>avalToken=eq.${t}`);
      if (!c) return json({ error: "Link inválido ou expirado." }, 404);
      const cfg = await q1(`select=data&user_id=eq.${c.user_id}&col=eq.config`);
      const g = String((cfg && cfg.data && cfg.data.googleReview) || "");
      if (corpo.acao === "aval") return json({ cliente: c.data.nome, google: /^https:\/\//i.test(g) ? g : "" });
      const nota = Math.round(Number(corpo.nota));
      if (!(nota >= 0 && nota <= 10)) return json({ error: "Escolha uma nota de 0 a 10." }, 400);
      const agora = new Date().toISOString();
      await gravar(c.user_id, "avaliacoes", `av_${c.id}_${agora.slice(0, 10)}`, { clienteId: c.id, nota, comentario: String(corpo.comentario || "").slice(0, 2000), em: agora });
      return json({ ok: true, google: nota >= 9 && /^https:\/\//i.test(g) ? g : "" });
    }
    let user = "", cliente: { id: string; data: Record<string, any> } | null = null;
    const c = await q1(`select=user_id,id,data&col=eq.clientes&data->>briefToken=eq.${t}`);
    if (c) { user = c.user_id; cliente = c; } else {
      const g = await q1(`select=user_id&col=eq.config&data->>briefToken=eq.${t}`);
      if (g) user = g.user_id;
    }
    if (!user) return json({ error: "Link inválido ou expirado." }, 404);
    const cfg = await q1(`select=data&user_id=eq.${user}&col=eq.config`);
    const form = (cfg && cfg.data && cfg.data.briefingForm) || FORM_PAD;
    if (corpo.acao === "form") return json({ form, cliente: cliente ? cliente.data.nome : "" });
    if (corpo.acao === "enviar") {
      const R = corpo.respostas && typeof corpo.respostas === "object" ? corpo.respostas : {};
      const resp: Record<string, string> = {};
      for (const p of form.perguntas) { const v = R[p.q]; resp[p.q] = String(Array.isArray(v) ? v.join("; ") : v ?? "").slice(0, 4000); }
      if (!Object.values(resp).some((v) => v.trim())) return json({ error: "Responda pelo menos uma pergunta." }, 400);
      const agora = new Date().toISOString();
      let cid = cliente?.id || "";
      if (!cid) {
        // Limite anti-spam do link geral: no máximo 15 leads novos por hora por conta
        const umaHora = new Date(Date.now() - 3600e3).toISOString();
        const rl = await fetch(`${SB}/rest/v1/registros?select=id&user_id=eq.${user}&col=eq.clientes&data->>origem=eq.Briefing&atualizado=gt.${umaHora}&limit=16`, { headers: H });
        if (rl.ok && (await rl.json()).length >= 15) return json({ error: "Muitos envios em pouco tempo. Tente novamente mais tarde." }, 429);
        cid = "brief_" + uid();
        const nome = (resp[form.perguntas[0].q] || "").trim().slice(0, 120) || "Novo lead (briefing)";
        await gravar(user, "clientes", cid, { nome, empresa: nome, etapa: "lead", origem: "Briefing", tags: "briefing", criado: agora, obs: "Cliente criado pelo formulário de briefing." });
      }
      await gravar(user, "briefings", "br_" + cid, { clienteId: cid, respostas: resp, atualizado: agora, origem: "link", respondidoEm: agora });
      return json({ ok: true });
    }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e); return json({ error: "Erro interno. Tente novamente." }, 500);
  }
});
