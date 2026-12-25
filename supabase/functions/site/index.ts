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
let TOK = "";
async function central(system: string, messages: { role: string; content: string }[]) {
  if (!TOK) TOK = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
  const r = await fetch(`${SB}/functions/v1/ia`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": TOK }, body: JSON.stringify({ system, messages, max: 400, origem: "site" }), signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.text) throw new Error(j.error || "ia " + r.status);
  return String(j.text);
}
const SYS = `Você é o assistente virtual do site da Criar Araújo, agência de marketing de Campinas/SP com atendimento online para Campinas e região.
Serviços: produção audiovisual (reels, institucionais, vídeos de imóveis, com roteiro, captação e edição), tráfego pago (Meta Ads e Google Ads, levando clientes para o WhatsApp), social media (planejamento, conteúdo e gestão mensal do perfil), sites e sistemas sob medida (sites, cardápios digitais, CRMs, sistemas de gestão) e identidade visual.
Atende principalmente imobiliárias, clínicas e restaurantes/hamburguerias, mas trabalha com outros negócios.
Processo: conversa inicial pelo WhatsApp → proposta por escrito em até 48h → contrato digital e briefing → planejamento → produção com prévias → entrega e acompanhamento.
Prazos: reels ficam prontos em 3 a 7 dias úteis após a gravação. Captação presencial em Campinas e região; tráfego, social media e sites atendem qualquer cidade.
A verba dos anúncios é paga direto ao Google/Meta, à parte da gestão. Não há preço tabelado: o valor depende do escopo e sai na proposta.
Regras: responda em português do Brasil, em no máximo 3 frases curtas, com tom simpático e direto. Nunca invente preços, números de resultado, clientes ou prazos que não estão aqui. Se não souber, diga que o Kauan responde isso pessoalmente.
Quando a pessoa demonstrar interesse ou pedir orçamento, convide a falar no WhatsApp (19) 99339-2003 ou a marcar uma conversa de 15 minutos pelo botão "Marcar conversa" do site. Não fale de assuntos fora da Criar Araújo e do marketing do negócio da pessoa.`;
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
      await gravar("agenda", "site_" + uid(), { titulo: "Call do site – " + nome + (emp ? " (" + emp + ")" : ""), tipo: "reuniao", data: dia, hora, duracao: DUR, local: "Ligação / WhatsApp " + tel, obs: `Marcado pelo site.\nWhatsApp: ${tel}\nEmpresa: ${emp || "-"}\nAssunto: ${assunto || "-"}`, criado: new Date().toISOString(), origem: "site" });
      const wd = DS[new Date(dia + "T12:00:00Z").getUTCDay()];
      await avisarDono(`📅 *Nova conversa marcada pelo site*\n\n👤 ${nome}${emp ? " – " + emp : ""}\n🗓️ ${wd} ${dia.slice(8, 10)}/${dia.slice(5, 7)} às ${hora} (${DUR} min)\n📞 wa.me/${wa}\n📝 ${assunto || "-"}`);
      return json({ ok: true });
    }
    if (c.r === "chat") {
      if (!limite("ch" + ip, 20, 3600_000)) return json({ text: "Vamos continuar pelo WhatsApp? É só chamar no (19) 99339-2003 que o Kauan responde." });
      const msgs = (Array.isArray(c.msgs) ? c.msgs : []).slice(-10).map((m: any) => ({ role: m?.role === "assistant" ? "assistant" : "user", content: limpa(m?.content, 600) })).filter((m: any) => m.content);
      if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "Mensagem vazia." }, 400);
      try { return json({ text: (await central(SYS, msgs)).trim() }); }
      catch (e) { console.error("chat", (e as Error).message); return json({ text: "Agora não consegui responder por aqui. Chame no WhatsApp (19) 99339-2003 que o Kauan te atende." }); }
    }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) { console.error(e); return json({ error: "Erro interno." }, 500); }
});
