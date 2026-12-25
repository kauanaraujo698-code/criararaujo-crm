// Edge Function "site" – usada pelo site criararaujo.com.br (sem login).
// GET  ?r=horarios          → horários livres para uma call de 15 min (seg–sex), olhando a agenda do CRM
// POST {r:"agendar", ...}   → grava a call na agenda do CRM (aparece no Google Agenda pelo .ics) e avisa o dono no WhatsApp
// POST {r:"chat", msgs:[]}  → assistente do site (usa a Central de IA do CRM)
// Publicada com "Verify JWT" DESLIGADO.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const SB = Deno.env.get("SUPABASE_URL")!;
const DONO = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",")[0].trim();
const SESSAO = "default";
function chave(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* antiga */ }
  return Deno.env.get("SUPABASE_" + "SERVICE_ROLE_KEY") || "";
}
const K = chave();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K, "Content-Type": "application/json" } : { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };
type Row = { id: string; data: Record<string, any> };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function ler(col: string, extra = ""): Promise<Row[]> { const r = await fetch(`${SB}/rest/v1/registros?select=id,data&user_id=eq.${DONO}&col=eq.${col}${extra}`, { headers: H }); return r.ok ? await r.json() : []; }
async function gravar(col: string, id: string, data: unknown) {
  const r = await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: DONO, col, id, data, atualizado: new Date().toISOString() }) });
  if (!r.ok) throw new Error("Falha ao salvar");
}
async function waha(path: string, init: RequestInit = {}) {
  const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, ""), key = Deno.env.get("WAHA_API_KEY") || "";
  const r = await fetch(base + path, { ...init, headers: { "X-Api-Key": key, "Content-Type": "application/json", Accept: "application/json" }, signal: AbortSignal.timeout(25000) });
  return { ok: r.ok, j: (await r.json().catch(() => ({}))) as Record<string, any> };
}
async function avisarDono(texto: string) {
  try {
    const cfg = (await ler("config"))[0]?.data || {};
    let num = String(cfg.zap?.numero || "").replace(/\D/g, "").replace(/^0+/, ""); if (!num) return;
    if (!num.startsWith("55")) num = "55" + num;
    let chatId = "";
    for (const t of [num, num.length === 13 ? num.slice(0, 4) + num.slice(5) : num.slice(0, 4) + "9" + num.slice(4)]) {
      const ex = await waha(`/api/contacts/check-exists?phone=${t}&session=${SESSAO}`);
      if (ex.ok && ex.j.numberExists !== false) { chatId = String(ex.j.chatId || t + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"); break; }
    }
    if (chatId) await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId, text: texto.slice(0, 4000) }) });
  } catch (e) { console.error("avisarDono", (e as Error).message); }
}
// ---------- configuração editável no CRM (aba Leads do site) ----------
type Cfg = { sobre?: string; autoResp?: boolean; msgLead?: string; msgAgenda?: string; resumo?: boolean; followup?: boolean; msgFU?: string };
let CFG: Cfg | null = null, CFG_EM = 0;
async function cfgSite(): Promise<Cfg> { if (!CFG || Date.now() - CFG_EM > 60000) { CFG = (await ler("site_cfg", "&id=eq.assistente"))[0]?.data || {}; CFG_EM = Date.now(); } return CFG!; }
const hojeBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
async function conta(campo: string, sub = "") {
  try { const d = hojeBR(); const o = (await ler("site_stats", `&id=eq.${d}`))[0]?.data || {}; o[campo] = (Number(o[campo]) || 0) + 1; if (sub) { o.origens ||= {}; o.origens[sub] = (Number(o.origens[sub]) || 0) + 1; } await gravar("site_stats", d, o); } catch { /* estatística não bloqueia */ }
}
const preenche = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
async function zapLead(tel: string, texto: string, nome = "", cid = ""): Promise<string> {
  try {
    let num = tel.replace(/\D/g, "").replace(/^0+/, ""); if (num.length < 10) return ""; if (!num.startsWith("55")) num = "55" + num;
    let chatId = "";
    for (const t of [num, num.length === 13 ? num.slice(0, 4) + num.slice(5) : num.slice(0, 4) + "9" + num.slice(4)]) {
      const ex = await waha(`/api/contacts/check-exists?phone=${t}&session=${SESSAO}`);
      if (ex.ok && ex.j.numberExists !== false) { chatId = String(ex.j.chatId || t + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"); break; }
    }
    if (!chatId) return "";
    return await zapEnviar(chatId, texto, nome, cid);
  } catch (e) { console.error("zapLead", (e as Error).message); return ""; }
}
async function zapEnviar(chatId: string, texto: string, nome = "", cid = ""): Promise<string> {
  try {
    const r = await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId, text: texto.slice(0, 2000) }) });
    if (!r.ok) return "";
    const x = r.j || {}; const id = typeof x.id === "string" ? x.id : (x.id?._serialized || "site_" + uid()); const em = new Date().toISOString();
    await gravar("wa_msgs", String(id).replace(/@s\.whatsapp\.net/, "@c.us"), { chatId, de: "eu", texto, em, crm: true, site: true });
    const ch = (await ler("wa_chats", `&id=eq.${encodeURIComponent(chatId)}`))[0]?.data || {};
    const et = new Set<string>([...(Array.isArray(ch.etiquetas) ? ch.etiquetas : []), "Site"]);
    await gravar("wa_chats", chatId, { ...ch, nome: ch.nome || nome || chatId.split("@")[0], numero: ch.numero || chatId.split("@")[0], clienteId: ch.clienteId || cid, etiquetas: [...et], ultima: texto, ultimaEm: em, ultimaDe: "eu" });
    return chatId;
  } catch (e) { console.error("zapEnviar", (e as Error).message); return ""; }
}
const MSG_LEAD = "Oi{nome_}! Aqui é o Kauan, da Criar Araújo 👋 Vi que você falou com o assistente do nosso site. Me conta um pouco mais sobre o seu negócio e o que você precisa, que eu já te ajudo por aqui.";
const MSG_AGENDA = "Oi{nome_}! Aqui é o Kauan, da Criar Araújo. Sua conversa está confirmada para {quando} (15 min). Eu te chamo por aqui nesse horário. Se precisar remarcar, é só me avisar 🙂";
// ---------- leads no CRM (funil: clientes, etapa "lead", origem "Site") ----------
const dig = (t: string) => t.replace(/\D/g, "").replace(/^0+/, "").replace(/^55(?=\d{10,11}$)/, "");
async function lead(nome: string, tel: string, emp: string, nota: string, id0 = "", extra: Record<string, unknown> = {}): Promise<string> {
  const quando = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  const linha = `[${quando} · site] ${nota}`;
  let row: Row | undefined;
  if (id0) row = (await ler("clientes", `&id=eq.${encodeURIComponent(id0)}`))[0];
  const d = dig(tel);
  if (!row && d.length >= 10) row = (await ler("clientes")).find((c) => { const x = dig(String(c.data?.telefone || "")); return x && (x === d || x.slice(-8) === d.slice(-8) && x.slice(0, 2) === d.slice(0, 2)); });
  if (row) {
    const o = row.data || {};
    const tg = [...new Set([...String(o.tags || "").split(","), ...String(extra.tags || "").split(",")].map((x) => x.trim()).filter(Boolean))].join(", ");
    await gravar("clientes", row.id, { ...o, ...extra, tags: tg, nome: o.nome || nome, empresa: o.empresa || emp, telefone: o.telefone || tel, obs: ((o.obs ? o.obs + "\n\n" : "") + linha).slice(-8000) });
    return row.id;
  }
  const id = "site_" + uid();
  if (!nota.startsWith("Conversa no assistente")) await conta("leads");
  await gravar("clientes", id, { ...extra, nome: nome || "Lead do site", empresa: emp, telefone: tel, etapa: "lead", origem: "Site", tags: ["site", ...String(extra.tags || "").split(",")].map((x) => x.trim()).filter(Boolean).join(", "), obs: linha, criado: new Date().toISOString() });
  return id;
}
// ---------- ficha do lead pela IA ----------
async function ficha(texto: string): Promise<{ nome: string; empresa: string; segmento: string; servico: string; urgencia: string; resumo: string }> {
  const vazio = { nome: "", empresa: "", segmento: "", servico: "", urgencia: "", resumo: "" };
  try {
    const ex = await rapido('Leia o que um visitante escreveu no site de uma agência de marketing e responda só JSON: {"nome":"nome da pessoa ou vazio","empresa":"nome da empresa ou vazio","segmento":"tipo de negócio em 1 a 3 palavras ou vazio","servico":"um de: audiovisual, tráfego pago, social media, site/sistema, identidade visual, vários, não informado","urgencia":"alta, média ou baixa","resumo":"o que a pessoa quer, em até 20 palavras"}. Não invente: se não houver a informação, deixe vazio.', [{ role: "user", content: texto.slice(0, 2500) }]);
    const j = JSON.parse(ex.slice(ex.indexOf("{"), ex.lastIndexOf("}") + 1));
    return { nome: limpa(j.nome, 80), empresa: limpa(j.empresa, 80), segmento: limpa(j.segmento, 40), servico: limpa(j.servico, 40), urgencia: limpa(j.urgencia, 10), resumo: limpa(j.resumo, 200) };
  } catch { return vazio; }
}
const fichaTxt = (f: Awaited<ReturnType<typeof ficha>>) => [f.segmento && "Segmento: " + f.segmento, f.servico && "Interesse: " + f.servico, f.urgencia && "Urgência: " + f.urgencia, f.resumo && "Resumo: " + f.resumo].filter(Boolean).join(" · ");
const fichaTags = (f: Awaited<ReturnType<typeof ficha>>) => [f.segmento, f.servico && f.servico !== "não informado" ? f.servico : "", f.urgencia === "alta" ? "urgente" : ""].filter(Boolean).join(", ");
// ---------- horários ----------
const SLOTS = ["09:30", "10:30", "11:30", "14:00", "15:00", "16:00", "17:00"], DUR = 15;
const DS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const FERIADOS = new Set(["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-24", "12-25", "12-31", "2027-02-08", "2027-02-09", "2027-03-26", "2027-05-27", "2028-02-28", "2028-02-29", "2028-04-14", "2028-06-15"]);
function agoraBR() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const mins = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
async function livres() {
  const ag = await ler("agenda");
  const ocup: Record<string, [number, number][]> = {};
  for (const e of ag) {
    const d = String(e.data?.data || ""); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const h = String(e.data?.hora || "");
    if (!/^\d{2}:\d{2}$/.test(h)) { if (e.data?.diaTodo) (ocup[d] ||= []).push([0, 1440]); continue; }
    const a = mins(h); (ocup[d] ||= []).push([a, a + (Number(e.data?.duracao) || 60)]);
  }
  const { dia, min } = agoraBR(); const out: { dia: string; rotulo: string; horas: string[] }[] = [];
  for (let i = 0; out.length < 6 && i < 14; i++) {
    const d = new Date(dia + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i); const wd = d.getUTCDay(); if (wd === 0 || wd === 6) continue;
    const ds = d.toISOString().slice(0, 10); if (FERIADOS.has(ds.slice(5)) || FERIADOS.has(ds)) continue;
    const horas = SLOTS.filter((s) => { const a = mins(s); if (i === 0 && a < min + 120) return false; return !(ocup[ds] || []).some(([x, y]) => a < y && a + DUR > x); });
    if (horas.length) out.push({ dia: ds, rotulo: `${DS[wd]} ${ds.slice(8, 10)}/${ds.slice(5, 7)}`, horas });
  }
  return out;
}
// ---------- assistente ----------
const RAPIDOS = (Deno.env.get("GEMINI_MODEL") || "gemini-flash-lite-latest,gemini-2.5-flash-lite").split(",").map((x) => x.trim()).filter(Boolean);
async function rapido(system: string, messages: { role: string; content: string }[]): Promise<string> {
  const key = Deno.env.get("GEMINI_API_KEY") || "";
  if (key) for (const m of RAPIDOS.slice(0, 2)) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(9000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: messages.map((x) => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.content }] })), generationConfig: { temperature: 0.5, maxOutputTokens: 220 } }) }).catch(() => null);
    if (!r || !r.ok) continue;
    const j = await r.json().catch(() => ({}));
    const t = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").trim();
    if (t) return t;
  }
  return central(system, messages, "rapida");
}
let TOK = "";
async function central(system: string, messages: { role: string; content: string }[], tarefa = "") {
  if (!TOK) TOK = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
  const r = await fetch(`${SB}/functions/v1/ia`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": TOK }, body: JSON.stringify({ system, messages, max: 400, origem: "site", ...(tarefa ? { tarefa } : {}) }), signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.text) throw new Error(j.error || "ia " + r.status);
  return String(j.text);
}
const SOBRE_PAD = `Criar Araújo: agência de marketing de Campinas/SP com atendimento online para Campinas e região.
Serviços: produção audiovisual (reels, institucionais, vídeos de imóveis, com roteiro, captação e edição), tráfego pago (Meta Ads e Google Ads, levando clientes para o WhatsApp), social media (planejamento, conteúdo e gestão mensal do perfil), sites e sistemas sob medida (sites, cardápios digitais, CRMs, sistemas de gestão) e identidade visual.
Atende principalmente imobiliárias, clínicas e restaurantes/hamburguerias, mas trabalha com outros negócios.
Processo: conversa inicial pelo WhatsApp → proposta por escrito em até 48h → contrato digital e briefing → planejamento → produção com prévias → entrega e acompanhamento.
Prazos: reels ficam prontos em 3 a 7 dias úteis após a gravação. Captação presencial em Campinas e região; tráfego, social media e sites atendem qualquer cidade.
A verba dos anúncios é paga direto ao Google/Meta, à parte da gestão. Não há preço tabelado: o valor depende do escopo e sai na proposta.`;
const REGRAS = `Você é o assistente virtual do site da Criar Araújo. Use só as informações acima.
Regras: responda em português do Brasil, em no máximo 3 frases curtas, com tom simpático e direto. Nunca invente preços, números de resultado, clientes ou prazos que não estão aqui. Se não souber, diga que o Kauan responde isso pessoalmente.
Quando a pessoa demonstrar interesse ou pedir orçamento, convide a falar no WhatsApp (19) 99339-2003 ou a marcar uma conversa de 15 minutos pelo botão "Marcar conversa" do site. Se a pessoa quiser que o Kauan entre em contato, peça o nome e o WhatsApp com DDD; quando ela informar, agradeça e diga que o Kauan vai chamar em breve. Não fale de assuntos fora da Criar Araújo e do marketing do negócio da pessoa.`;
const sysDe = (c: Cfg) => `${(c.sobre || "").trim() || SOBRE_PAD}\n\n${REGRAS}`;
// ---------- rotina (pg_cron): follow-up e remarcar/cancelar ----------
const MSG_FU = "Oi{nome_}! Passando para saber se ficou alguma dúvida 🙂 Se quiser, me conta rapidinho sobre o seu negócio que eu te mando umas ideias. Ou, se preferir, marcamos uma conversa de 15 min.";
async function respostas(chatId: string, desde: string) {
  const r = await fetch(`${SB}/rest/v1/registros?select=id,data&user_id=eq.${DONO}&col=eq.wa_msgs&data->>chatId=eq.${encodeURIComponent(chatId)}&data->>de=eq.contato&data->>em=gt.${encodeURIComponent(desde)}&order=data->>em.asc&limit=20`, { headers: H });
  return (r.ok ? await r.json() : []) as Row[];
}
function horarioComercial() { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value])); const h = Number(p.hour) % 24; return !["Sat", "Sun"].includes(p.weekday) && h >= 9 && h < 19; }
async function rotina() {
  const log: string[] = [], cf = await cfgSite(), agora = Date.now();
  // follow-up 24h depois da primeira mensagem automática, se o lead não respondeu
  if (cf.followup !== false && horarioComercial()) {
    const cls = (await ler("clientes")).filter((r) => r.data.origem === "Site" && r.data.waChat && r.data.autoEm && Number(r.data.siteFU || 0) === 0);
    for (const cl of cls.slice(0, 10)) {
      const t = Date.parse(cl.data.autoEm); if (!(agora - t > 24 * 3600e3 && agora - t < 7 * 86400e3)) continue;
      const resp = await respostas(cl.data.waChat, cl.data.autoEm);
      if (resp.length) { await gravar("clientes", cl.id, { ...cl.data, siteFU: -1 }); continue; }
      const nome = String(cl.data.nome || "").split(" ")[0];
      const ok = await zapEnviar(cl.data.waChat, preenche(cf.msgFU || MSG_FU, { nome, nome_: nome && nome !== "Lead" ? " " + nome : "" }), cl.data.nome, cl.id);
      if (ok) { await gravar("clientes", cl.id, { ...cl.data, siteFU: 1, fuEm: new Date().toISOString(), obs: (String(cl.data.obs || "") + "\n\n[site] Follow-up automático enviado.").slice(-8000) }); log.push("fu " + cl.id); }
    }
  }
  // remarcar ou cancelar conversa marcada pelo site, respondendo a confirmação no WhatsApp
  const hj = hojeBR();
  const ags = (await ler("agenda")).filter((r) => r.data.origem === "site" && r.data.waChat && !r.data.cancelado && String(r.data.data || "") >= hj);
  for (const ag of ags) {
    const e = ag.data, msgs = await respostas(e.waChat, e.agVisto || e.confEm || e.criado || "2000");
    if (!msgs.length) continue;
    let mud = false;
    for (const m of msgs) {
      const t = String(m.data.texto || "").toLowerCase(); e.agVisto = m.data.em; mud = true;
      const nome = String(e.titulo || "").replace("Call do site – ", "").split(" (")[0];
      if (e.remarcar && Array.isArray(e.remarcar.ops)) {
        const n = (t.match(/^\s*(\d)\b/) || [])[1]; const op = n ? e.remarcar.ops[Number(n) - 1] : null;
        if (op && (await livres()).find((d) => d.dia === op.dia)?.horas.includes(op.hora)) {
          const antes = `${e.data.split("-").reverse().join("/")} ${e.hora}`;
          e.data = op.dia; e.hora = op.hora; delete e.remarcar; e.lembrete = null;
          e.obs = (String(e.obs || "") + `\nRemarcada pelo cliente no WhatsApp (antes: ${antes}).`).slice(-4000);
          const q = `${DS[new Date(op.dia + "T12:00:00Z").getUTCDay()]} ${op.dia.slice(8, 10)}/${op.dia.slice(5, 7)} às ${op.hora}`;
          await zapEnviar(e.waChat, `Prontinho! Remarquei para ${q}. Até lá 🙂`);
          await avisarDono(`🔁 *Conversa do site remarcada pelo cliente*\n\n👤 ${nome}\nAntes: ${antes}\nAgora: ${q}`);
          log.push("remarcou " + ag.id); continue;
        }
        if (n) { await zapEnviar(e.waChat, "Esse horário acabou de ser ocupado 😕 Responda com outro número da lista, por favor."); continue; }
      }
      if (/cancel|desmarc|n[aã]o vou (poder|conseguir)|n[aã]o (posso|consigo) mais/.test(t)) {
        e.cancelado = true; e.horaOriginal = e.hora; e.hora = ""; e.titulo = "[Cancelada] " + String(e.titulo || ""); delete e.remarcar;
        await zapEnviar(e.waChat, "Tudo bem, cancelei a nossa conversa. Quando quiser remarcar, é só me chamar por aqui 🙂");
        await avisarDono(`❌ *Conversa do site cancelada pelo cliente*\n\n👤 ${nome}\n🗓️ ${e.data.split("-").reverse().join("/")} ${e.horaOriginal}\n💬 "${String(m.data.texto || "").slice(0, 200)}"`);
        log.push("cancelou " + ag.id); break;
      }
      if (/remarc|outro hor|outro dia|mudar (o )?hor|trocar (o )?hor|adiar|reagend/.test(t)) {
        const ops: { dia: string; hora: string }[] = [];
        for (const d of await livres()) for (const h of d.horas) if (ops.length < 6 && !(d.dia === e.data && h === e.hora)) ops.push({ dia: d.dia, hora: h });
        if (!ops.length) { await zapEnviar(e.waChat, "Sem horários livres nos próximos dias agora. O Kauan vai te chamar para combinar 🙂"); await avisarDono(`🔁 ${nome} quer remarcar a conversa do site, mas não há horários livres. Combine com ele.`); continue; }
        e.remarcar = { ops, em: new Date().toISOString() };
        await zapEnviar(e.waChat, "Claro! Responda com o número do horário que fica melhor:\n\n" + ops.map((o, i) => `${i + 1}) ${DS[new Date(o.dia + "T12:00:00Z").getUTCDay()]} ${o.dia.slice(8, 10)}/${o.dia.slice(5, 7)} às ${o.hora}`).join("\n"));
        log.push("ofereceu " + ag.id);
      }
    }
    if (mud) await gravar("agenda", ag.id, e);
  }
  // planos mensais: cria o trabalho e a cobrança do mês para cada cliente com plano ativo
  try {
    const mes = hj.slice(0, 7);
    const planos = await ler("planos");
    if (planos.length) {
      const cls = (await ler("clientes")).filter((c) => c.data.planoId && c.data.planoStatus !== "pausado" && (!c.data.planoInicio || String(c.data.planoInicio) <= hj) && !(c.data.planoMeses || []).includes(mes));
      if (cls.length) {
        const MESN = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
        const cfgC = (await ler("config"))[0]?.data || {}; const col0 = (Array.isArray(cfgC.colunas) && cfgC.colunas[0]?.[0]) || "afazer";
        const feitos: string[] = [];
        for (const c of cls.slice(0, 20)) {
          const p = planos.find((x) => x.id === c.data.planoId)?.data; if (!p) continue;
          const [y, m] = mes.split("-").map(Number), nm = MESN[m - 1], ult = new Date(y, m, 0).getDate(), dv = String(Math.min(Number(p.diaVenc) || 10, ult)).padStart(2, "0");
          const tid = "pl_" + uid(), em = new Date().toISOString();
          await gravar("trabalhos", tid, { clienteId: c.id, titulo: `${p.nome} – ${nm}`, servico: p.servico || p.nome, status: col0, valor: Number(p.valor) || 0, prazo: `${mes}-${String(ult).padStart(2, "0")}`, descricao: `Entregas do mês (${p.nome}):\n${String(p.entregas || "").split("\n").filter((x: string) => x.trim()).map((x: string) => "• " + x.trim()).join("\n")}`, origem: "plano", planoId: c.data.planoId, planoMes: mes, criado: em });
          await gravar("pagamentos", "pp_" + uid(), { clienteId: c.id, trabalhoId: tid, descricao: `${p.nome} – ${nm}/${y}`, valor: Number(p.valor) || 0, vencimento: `${mes}-${dv}`, status: "pendente", origem: "plano", planoId: c.data.planoId, planoMes: mes, criado: em });
          await gravar("clientes", c.id, { ...c.data, planoMeses: [...new Set([...(c.data.planoMeses || []), mes])] });
          feitos.push(`• ${c.data.empresa || c.data.nome}: ${p.nome} (${Number(p.valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}, vence dia ${dv})`);
        }
        if (feitos.length) { await avisarDono(`🗓️ *Planos do mês criados*\n\nTrabalho e cobrança de ${MESN[Number(mes.slice(5, 7)) - 1]} gerados para:\n${feitos.join("\n")}`); log.push("planos " + feitos.length); }
      }
    }
  } catch (e) { console.error("planos", (e as Error).message); }
  // lembrete de publicação: posts aprovados com data de hoje (a partir das 8h)
  try {
    const hBR = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(new Date())) % 24;
    if (hBR >= 8 && hBR < 20) {
      const posts = (await ler("posts", `&data->>data=eq.${hj}`)).filter((p) => p.data.status === "aprovado" && p.data.lembrar !== "nao" && !p.data.lembradoEm);
      if (posts.length) {
        const cls = await ler("clientes"); const nomeCli = (id: string) => cls.find((c) => c.id === id)?.data || {};
        const linhas = posts.sort((a, b) => String(a.data.hora || "99").localeCompare(String(b.data.hora || "99"))).map((p) => { const c = nomeCli(p.data.clienteId); return `• ${p.data.hora ? p.data.hora + " – " : ""}${c.empresa || c.nome || "Cliente"}: ${p.data.titulo || "post"} (${[p.data.rede, p.data.formato].filter(Boolean).join(" ")})${p.data.quemPublica === "cliente" ? " · o cliente publica" : ""}`; });
        await avisarDono(`📅 *Posts para publicar hoje*\n\n${linhas.join("\n")}`);
        for (const p of posts) {
          const c = nomeCli(p.data.clienteId);
          if (p.data.quemPublica === "cliente" && c.telefone) {
            const nome = String(c.responsavel || c.nome || "").split(" ")[0];
            await zapLead(String(c.telefone), `Oi${nome ? " " + nome : ""}! Lembrete: hoje é dia de publicar o post *${p.data.titulo || ""}*${p.data.rede ? " no " + p.data.rede : ""}${p.data.hora ? " às " + p.data.hora : ""} 📲${p.data.link ? "\n\nArte/vídeo: " + p.data.link : ""}${p.data.legenda ? "\n\nLegenda:\n" + String(p.data.legenda).slice(0, 1500) : ""}`, c.nome, p.data.clienteId);
          }
          await gravar("posts", p.id, { ...p.data, lembradoEm: new Date().toISOString() });
        }
        log.push("lembrete posts " + posts.length);
      }
    }
  } catch (e) { console.error("lembrete posts", (e as Error).message); }
  // aviso no WhatsApp quando o backup semanal do CRM (feito pela função avisos) terminar
  try {
    const bk = (await ler("push_estado", "&id=eq.backup"))[0]?.data || {}, est = (await ler("site_estado", "&id=eq.backup"))[0]?.data || {};
    if (bk.ultimo && bk.ultimo !== est.avisado) {
      if (est.avisado) { const dr = bk.drive || {}, n = (bk.lista || []).slice(-1)[0]?.registros;
        await avisarDono(`🗂️ *Backup semanal do CRM feito*${n ? "\n" + n + " registros salvos." : ""}` + (dr.url && !dr.erro && String(dr.em || "") >= String(bk.ultimo).slice(0, 10) ? `\n📁 Cópia no seu Google Drive: ${dr.url}` : dr.erro ? `\n⚠️ A cópia no Google Drive falhou (${dr.erro}). O backup ficou salvo no servidor.` : "")); }
      await gravar("site_estado", "backup", { avisado: bk.ultimo }); log.push("backup avisado");
    }
  } catch (e) { console.error("aviso backup", (e as Error).message); }
  return { ok: true, log };
}
const ips = new Map<string, number[]>();
function limite(ip: string, n: number, janela: number) { const t = Date.now(), a = (ips.get(ip) || []).filter((x) => t - x < janela); if (a.length >= n) return false; a.push(t); ips.set(ip, a); return true; }
const limpa = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  try {
    const url = new URL(req.url);
    if (req.method === "GET" && url.searchParams.get("r") === "horarios") return json({ ok: true, dias: await livres(), dur: DUR });
    if (req.method === "GET" && url.searchParams.get("r") === "vitrine") { // trabalhos publicados e depoimentos aprovados, para o site
      const cls = await ler("clientes"); const cn = (id: string) => cls.find((c) => c.id === id)?.data || {};
      const tr = (await ler("trabalhos", "&data->>sitePublicado=eq.true")).filter((t) => t.data.siteLink || (t.data.siteAntes && t.data.siteDepois)).sort((a, b) => String(b.data.sitePublicadoEm || "").localeCompare(String(a.data.sitePublicadoEm || ""))).slice(0, 24)
        .map((t) => ({ id: t.id, titulo: t.data.siteTitulo || t.data.titulo, cat: t.data.siteCat || "outros", cliente: t.data.siteMostrarNome !== false ? (cn(t.data.clienteId).empresa || cn(t.data.clienteId).nome || "") : "", desc: String(t.data.siteDesc || "").slice(0, 300), link: t.data.siteLink || "", antes: t.data.siteAntes || "", depois: t.data.siteDepois || "" }));
      const dep = (await ler("depoimentos")).filter((d) => d.data.aprovado).sort((a, b) => String(b.data.em || "").localeCompare(String(a.data.em || ""))).slice(0, 12)
        .map((d) => ({ texto: String(d.data.texto || "").slice(0, 600), nome: d.data.nome || "", cargo: d.data.cargo || "", empresa: d.data.empresa || "" }));
      return new Response(JSON.stringify({ trabalhos: tr, depoimentos: dep }), { headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "public, max-age=300" } });
    }
    if (req.method !== "POST") return json({ error: "Método inválido." }, 405);
    const c = await req.json().catch(() => ({}));
    if (c.r === "agendar") {
      if (c.site_url) return json({ ok: true }); // armadilha anti-robô
      if (!limite("ag" + ip, 3, 3600_000)) return json({ error: "Muitas tentativas. Chame no WhatsApp." }, 429);
      const nome = limpa(c.nome, 80), tel = limpa(c.whatsapp, 25).replace(/[^\d+() -]/g, ""), emp = limpa(c.empresa, 80), assunto = limpa(c.assunto, 400);
      const dia = limpa(c.dia, 10), hora = limpa(c.hora, 5);
      if (nome.length < 2 || tel.replace(/\D/g, "").length < 10) return json({ error: "Preencha nome e WhatsApp com DDD." }, 400);
      const ok = (await livres()).find((d) => d.dia === dia)?.horas.includes(hora);
      if (!ok) return json({ error: "Esse horário acabou de ser ocupado. Escolha outro." }, 409);
      const n = tel.replace(/\D/g, "").replace(/^0+/, ""), wa = n.startsWith("55") ? n : "55" + n;
      const fc = assunto ? await ficha(`${emp ? "Empresa: " + emp + ". " : ""}${assunto}`) : null;
      const cid = await lead(nome, tel, emp, `Marcou conversa de ${DUR} min para ${dia.split("-").reverse().join("/")} às ${hora}. Assunto: ${assunto || "-"}${fc && fichaTxt(fc) ? "\nFicha IA: " + fichaTxt(fc) : ""}`, "", fc ? { tags: fichaTags(fc) } : {}).catch(() => "");
      const agId = "site_" + uid();
      await gravar("agenda", agId, { titulo: "Call do site – " + nome + (emp ? " (" + emp + ")" : ""), tipo: "reuniao", data: dia, hora, duracao: DUR, local: "Ligação / WhatsApp " + tel, obs: `Marcado pelo site.\nWhatsApp: ${tel}\nEmpresa: ${emp || "-"}\nAssunto: ${assunto || "-"}`, clienteId: cid, criado: new Date().toISOString(), origem: "site" });
      const wd = DS[new Date(dia + "T12:00:00Z").getUTCDay()];
      await avisarDono(`📅 *Nova conversa marcada pelo site*\n\n👤 ${nome}${emp ? " – " + emp : ""}\n🗓️ ${wd} ${dia.slice(8, 10)}/${dia.slice(5, 7)} às ${hora} (${DUR} min)\n📞 wa.me/${wa}\n📝 ${assunto || "-"}${fc && fichaTxt(fc) ? "\n🧠 " + fichaTxt(fc) : ""}`);
      await conta("agend");
      const cf = await cfgSite();
      if (cf.autoResp !== false) {
        const chatId = await zapLead(tel, preenche(cf.msgAgenda || MSG_AGENDA, { nome: nome.split(" ")[0], nome_: " " + nome.split(" ")[0], quando: `${wd} ${dia.slice(8, 10)}/${dia.slice(5, 7)} às ${hora}` }), nome, cid);
        if (chatId) { const e = (await ler("agenda", `&id=eq.${agId}`))[0]?.data || {}; await gravar("agenda", agId, { ...e, waChat: chatId, confEm: new Date().toISOString() }); }
      }
      return json({ ok: true });
    }
    if (c.r === "resumo") { // chamado pelo pg_cron toda segunda
      const tk = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
      if (!tk || req.headers.get("x-agente") !== tk) return json({ error: "Não autorizado." }, 401);
      const cf = await cfgSite(); if (cf.resumo === false) return json({ ok: true, pulado: true });
      const ini = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
      const st = (await ler("site_stats", `&id=gte.${ini}`)).reduce((a, r) => { a.chats += +r.data.chats || 0; a.leads += +r.data.leads || 0; a.agend += +r.data.agend || 0; a.vis += +r.data.visitas || 0; for (const [k, v] of Object.entries(r.data.origens || {})) a.or[k] = (a.or[k] || 0) + Number(v); return a; }, { chats: 0, leads: 0, agend: 0, vis: 0, or: {} as Record<string, number> });
      const ors = Object.entries(st.or).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => `${k} ${v}`).join(" · ");
      const novos = (await ler("clientes")).filter((r) => (r.data.origem === "Site" || /\bsite\b/.test(String(r.data.tags || ""))) && String(r.data.criado || "") >= ini);
      const prox = (await ler("agenda")).filter((r) => r.data.origem === "site" && String(r.data.data || "") >= hojeBR()).sort((a, b) => (a.data.data + a.data.hora).localeCompare(b.data.data + b.data.hora));
      const txt = `📊 *Resumo da semana do site*\n\n👀 Visitas: ${st.vis}${ors ? "\n   De onde vieram: " + ors : ""}\n💬 Conversas no assistente: ${st.chats}\n🙋 Novos leads: ${st.leads}\n📅 Conversas marcadas: ${st.agend}` +
        (novos.length ? `\n\n*Leads novos:*\n${novos.slice(0, 10).map((r) => `• ${r.data.nome}${r.data.empresa ? " – " + r.data.empresa : ""} (${r.data.telefone || "-"})`).join("\n")}` : "") +
        (prox.length ? `\n\n*Próximas conversas:*\n${prox.slice(0, 5).map((r) => `• ${r.data.data.slice(8, 10)}/${r.data.data.slice(5, 7)} ${r.data.hora} – ${String(r.data.titulo).replace("Call do site – ", "")}`).join("\n")}` : "") +
        `\n\nDetalhes no CRM, em Funil › Leads do site.`;
      await avisarDono(txt);
      return json({ ok: true });
    }
    if (c.r === "visita") {
      if (!limite("vi" + ip, 30, 3600_000)) return json({ ok: true });
      const ref = limpa(c.ref, 300).toLowerCase(), q = limpa(c.q, 400).toLowerCase();
      let o = "Direto";
      if (/gclid=|gbraid=|wbraid=|utm_medium=(cpc|ppc|paid)/.test(q) && !/fbclid|utm_source=(facebook|instagram|meta)/.test(q)) o = "Anúncio Google";
      else if (/fbclid|utm_source=(facebook|instagram|meta|ig)/.test(q)) o = "Instagram/Facebook";
      else if (/utm_source=whatsapp/.test(q) || /whatsapp|wa\.me/.test(ref)) o = "WhatsApp";
      else if (/google\./.test(ref)) o = "Google";
      else if (/instagram|facebook|fb\.|l\.instagram/.test(ref)) o = "Instagram/Facebook";
      else if (/bing\.|yahoo\.|duckduckgo/.test(ref)) o = "Outros buscadores";
      else if (ref && !/criararaujo\.com\.br/.test(ref)) o = "Outros sites";
      await conta("visitas", o);
      return json({ ok: true });
    }
    if (c.r === "avisar") { // outras funções do CRM avisando o dono no WhatsApp
      const tk = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
      if (!tk || req.headers.get("x-agente") !== tk) return json({ error: "Não autorizado." }, 401);
      await avisarDono(limpa(c.texto, 3000)); return json({ ok: true });
    }
    if (c.r === "cron") { // pg_cron a cada 5 min: follow-up dos leads do site e remarcar/cancelar pelo WhatsApp
      const tk = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
      if (!tk || req.headers.get("x-agente") !== tk) return json({ error: "Não autorizado." }, 401);
      return json(await rotina());
    }
    if (c.r === "chat") {
      if (!limite("ch" + ip, 20, 3600_000)) return json({ text: "Vamos continuar pelo WhatsApp? É só chamar no (19) 99339-2003 que o Kauan responde." });
      const msgs = (Array.isArray(c.msgs) ? c.msgs : []).slice(-10).map((m: any) => ({ role: m?.role === "assistant" ? "assistant" : "user", content: limpa(m?.content, 600) })).filter((m: any) => m.content);
      if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "Mensagem vazia." }, 400);
      if (msgs.filter((m: any) => m.role === "user").length === 1) await conta("chats");
      const sid = /^[a-z0-9]{6,24}$/.test(String(c.sid || "")) ? String(c.sid) : "";
      const todos = msgs.filter((m: any) => m.role === "user").map((m: any) => m.content).join(" \n ");
      const fone = (todos.match(/(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/) || [""])[0];
      const captura = async () => {
        try {
          const ss = (await ler("site_sess", `&id=eq.${sid}`))[0]?.data || {};
          const fc = await ficha(todos);
          const nome = fc.nome; ss.emp = ss.emp || fc.empresa;
          const conversa = msgs.map((m: any) => (m.role === "user" ? "Visitante: " : "Assistente: ") + m.content).join("\n");
          const novo = !ss.cid;
          ss.cid = await lead(nome, fone.trim(), ss.emp || "", `Conversa no assistente do site (${limpa(c.pg, 80) || "/"}):\n${conversa}${fichaTxt(fc) ? "\nFicha IA: " + fichaTxt(fc) : ""}`, ss.cid || "", { tags: fichaTags(fc) });
          await gravar("site_sess", sid, { ...ss, em: new Date().toISOString() });
          if (novo) {
            await conta("leads"); const cf = await cfgSite();
            if (cf.autoResp !== false) {
              const chatId = await zapLead(fone, preenche(cf.msgLead || MSG_LEAD, { nome: nome.split(" ")[0], nome_: nome ? " " + nome.split(" ")[0] : "" }), nome, ss.cid);
              if (chatId) { const cl = (await ler("clientes", `&id=eq.${ss.cid}`))[0]?.data || {}; await gravar("clientes", ss.cid, { ...cl, waChat: chatId, autoEm: new Date().toISOString(), siteFU: 0 }); }
            }
            await avisarDono(`💬 *Novo contato pelo assistente do site*\n\n👤 ${nome || "Sem nome"}${ss.emp ? " – " + ss.emp : ""}\n📞 wa.me/55${dig(fone)}${fichaTxt(fc) ? "\n🧠 " + fichaTxt(fc) : ""}\n📝 ${todos.slice(0, 300)}\n\nJá está no funil do CRM como lead${cf.autoResp !== false ? " e recebeu a primeira mensagem automática" : ""}.`);
          }
        } catch (e) { console.error("lead chat", (e as Error).message); }
      };
      if (sid && fone && dig(fone).length >= 10) { const p = captura(); try { (globalThis as any).EdgeRuntime?.waitUntil?.(p); } catch { /* sem waitUntil */ } }
      try { return json({ text: (await rapido(sysDe(await cfgSite()), msgs)).trim() }); }
      catch (e) { console.error("chat", (e as Error).message); return json({ text: "Agora não consegui responder por aqui. Chame no WhatsApp (19) 99339-2003 que o Kauan te atende." }); }
    }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) { console.error(e); return json({ error: "Erro interno." }, 500); }
});
