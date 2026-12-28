// Edge Function "agente" – agente de prospecção (SDR) do CRM.
// Roda a cada 3 minutos pelo pg_cron (cabeçalho x-agente = token guardado em registros col ag_cron) ou pelo dono no CRM.
// Publique com "Verify JWT" DESLIGADO. Segredos usados: GEMINI_API_KEY, WAHA_URL, WAHA_API_KEY.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const SB = Deno.env.get("SUPABASE_URL")!;
const DONO = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",")[0].trim();
const SESSAO = "default";
const MODELOS = (Deno.env.get("GEMINI_MODEL") || "gemini-flash-lite-latest,gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map((s) => s.trim()).filter(Boolean);
function chave(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* antiga */ }
  return Deno.env.get("SUPABASE_" + "SERVICE_ROLE_KEY") || "";
}
const K = chave();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K, "Content-Type": "application/json" } : { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };
type Row = { id: string; data: Record<string, any> };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function ler(col: string, extra = ""): Promise<Row[]> {
  const r = await fetch(`${SB}/rest/v1/registros?select=id,data&user_id=eq.${DONO}&col=eq.${col}${extra}`, { headers: H });
  return r.ok ? await r.json() : [];
}
async function gravar(col: string, id: string, data: unknown) {
  const r = await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: DONO, col, id, data, atualizado: new Date().toISOString() }) });
  if (!r.ok) throw new Error("gravar " + col + " " + r.status);
}
async function apagar(col: string, id: string) { await fetch(`${SB}/rest/v1/registros?user_id=eq.${DONO}&col=eq.${col}&id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: H }); }
async function waha(path: string, init: RequestInit = {}) {
  const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, ""), key = Deno.env.get("WAHA_API_KEY") || "";
  const r = await fetch(base + path, { ...init, headers: { "X-Api-Key": key, "Content-Type": "application/json", Accept: "application/json" }, signal: AbortSignal.timeout(25000) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j: j as Record<string, any> };
}
// parece gente: marca como lido, mostra "digitando…" pelo tempo de escrever a mensagem e só então envia
async function digitando(chatId: string, texto: string) {
  try {
    await waha(`/api/sendSeen`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId }) });
    await waha(`/api/startTyping`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId }) });
    await dorme(Math.min(7000, 1200 + texto.length * 45 + Math.random() * 900));
    await waha(`/api/stopTyping`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId }) });
  } catch { /* se não der, envia mesmo assim */ }
}
async function enviar(chatId: string, texto: string) {
  await digitando(chatId, texto);
  const r = await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId, text: texto.slice(0, 4000) }) });
  if (!r.ok) throw new Error("WhatsApp: " + JSON.stringify(r.j).slice(0, 160));
  const x = r.j || {};
  const id = typeof x.id === "string" ? x.id : (x.id?._serialized || (x.key?.id && `true_${x.key.remoteJid}_${x.key.id}`) || "crm_" + uid());
  const em = new Date().toISOString();
  await gravar("wa_msgs", String(id).replace(/@s\.whatsapp\.net/, "@c.us"), { chatId, de: "eu", texto, em, crm: true, agente: true });
  return em;
}
async function enviarImagem(chatId: string, url: string, legenda = "") {
  const nome = url.split("/").pop() || "imagem.png", mime = /\.jpe?g$/i.test(nome) ? "image/jpeg" : "image/png";
  const r = await waha(`/api/sendImage`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId, file: { mimetype: mime, url, filename: nome }, caption: legenda.slice(0, 1000) }) });
  if (!r.ok) throw new Error("WhatsApp (imagem): " + JSON.stringify(r.j).slice(0, 160));
  const x = r.j || {};
  const id = typeof x.id === "string" ? x.id : (x.id?._serialized || (x.key?.id && `true_${x.key.remoteJid}_${x.key.id}`) || "crm_" + uid());
  const em = new Date().toISOString();
  await gravar("wa_msgs", String(id).replace(/@s\.whatsapp\.net/, "@c.us"), { chatId, de: "eu", texto: (legenda ? legenda + "\n" : "") + "🖼️ [imagem enviada]", em, crm: true, agente: true, imagem: url });
  return em;
}
// aviso no WhatsApp pessoal do dono (config.zap.numero)
async function avisarDono(texto: string) {
  try {
    const cfgRow = (await ler("config"))[0]?.data || {};
    let num = String(cfgRow.zap?.numero || "").replace(/\D/g, "").replace(/^0+/, ""); if (!num) return;
    if (!num.startsWith("55")) num = "55" + num;
    let chatId = "";
    for (const t of [num, num.length === 13 ? num.slice(0, 4) + num.slice(5) : num.slice(0, 4) + "9" + num.slice(4)]) {
      const ex = await waha(`/api/contacts/check-exists?phone=${t}&session=${SESSAO}`);
      if (ex.ok && ex.j.numberExists !== false) { chatId = String(ex.j.chatId || t + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"); break; }
    }
    if (chatId) await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId, text: texto.slice(0, 4000) }) });
  } catch (e) { console.error("avisarDono", (e as Error).message); }
}
// ---------- tempo (horário de Brasília) ----------
function agoraBR() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour === "24" ? "00" : p.hour}:${p.minute}`, util: !["Sat", "Sun"].includes(p.weekday) && !feriado(`${p.year}-${p.month}-${p.day}`) };
}
// feriados nacionais (e vésperas de Natal/Ano Novo): não prospecta, não faz follow-up e não oferece horário
const FERIADOS = new Set(["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-24", "12-25", "12-31"]);
const feriado = (dia: string) => FERIADOS.has(String(dia).slice(5, 10));
// época do ano (para não citar Natal depois do Natal etc.)
function epoca() { const md = agoraBR().dia.slice(5); return md >= "12-01" && md <= "12-23" ? "preNatal" : (md >= "12-24" || md <= "01-06") ? "festas" : md >= "11-15" ? "fimAno" : "normal"; }
const boasFestas = () => epoca() === "festas" || epoca() === "preNatal" ? ["Boas festas!"] : [];
const DSL = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const hTxt = (s: string) => { const [h, m] = s.split(":"); return `${Number(h)}h${m === "00" ? "" : m}`; };
// "2026-12-29T14:00" -> "hoje às 14h" / "amanhã às 10h" / "segunda (29/12) às 14h"
function slotTxt(k: string) {
  const [ds, s] = k.split("T"); const { dia } = agoraBR();
  const dif = Math.round((Date.parse(ds + "T12:00:00Z") - Date.parse(dia + "T12:00:00Z")) / 864e5);
  const wd = new Date(ds + "T12:00:00Z").getUTCDay();
  return `${dif === 0 ? "hoje" : dif === 1 ? "amanhã" : `${DSL[wd]} (${ds.slice(8, 10)}/${ds.slice(5, 7)})`} às ${hTxt(s)}`;
}
// troca códigos de horário que escaparam da IA ([2026-12-29T14:00] …) pelo texto bonito
const limparSlots = (t: string) => String(t || "").replace(/\[?(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})\]?(\s+(dom|seg|ter|qua|qui|sex|s[áa]b)\w*\.?\s+\d{2}\/\d{2}\s+[àa]s\s+\d{2}:\d{2})?/g, (_m, k) => slotTxt(k));
// quebra resposta grande em no máximo 3 balões: abertura, conteúdo (listas em linhas próprias) e a pergunta final
function quebrar(partes: string[]): string[] {
  const LI = /^([1-9]\uFE0F?\u20E3|[1-9][).]|•|-)\s*/;
  const frases = (x: string) => (x.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [x]).map((y) => y.trim()).filter(Boolean);
  const un: string[] = [];
  for (const p of partes.map(limparSlots)) {
    const t = p.replace(/\s*(?=(?:[1-9]\uFE0F?\u20E3|\b[1-9][).]\s|•\s|-\s(?=[A-ZÁÉÍÓÚ])))/g, "\n").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    for (const x of t) {
      if (LI.test(x)) { const f = frases(x); un.push(f[0]); un.push(...f.slice(1)); continue; } // item da lista = 1ª frase; o resto volta a ser texto
      if (x.length <= 170) un.push(x); else un.push(...frases(x));
    }
  }
  if (!un.length) return [];
  const iL = un.findIndex((x) => LI.test(x));
  if (iL >= 0) { // com lista: abertura | itens (um por linha) | fechamento/pergunta
    let jL = un.length - 1; while (!LI.test(un[jL])) jL--;
    return [un.slice(0, iL).join(" "), un.slice(iL, jL + 1).join("\n"), un.slice(jL + 1).join(" ")].filter(Boolean);
  }
  if (un.length <= 3 && un.every((x) => x.length <= 260)) return un;
  let fim = ""; // a pergunta final fica sozinha no último balão
  while (un.length > 1 && (/\?\s*$/.test(un[un.length - 1]) || (fim && fim.length < 90 && (un[un.length - 1] + " " + fim).length < 160)) && (un[un.length - 1] + " " + fim).length < 220) fim = (un.pop() + " " + fim).trim();
  const out: string[] = []; let cur = ""; const limite = fim ? 2 : 3;
  const total = un.join(" ").length, alvo = total / limite;
  for (const x of un) { if (cur && out.length < limite - 1 && cur.length + x.length > Math.max(120, alvo)) { out.push(cur); cur = x; } else cur = cur ? cur + " " + x : x; }
  if (cur) out.push(cur); if (fim) out.push(fim);
  return out.slice(0, 3);
}
const DS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
function janelaAgente(cfg: Record<string, any>) {
  const { hm, util } = agoraBR();
  const ini = util ? (cfg.hIni || "09:00") : (cfg.fdsIni || "08:00"), fim = util ? (cfg.hFim || "18:00") : (cfg.fdsFim || "12:00");
  return { dentro: (util || !!cfg.fdsAtivo) && hm >= ini && hm < fim, util, ini, fim, hm };
}
function horariosLivres(cfg: Record<string, any>, agenda: Row[]) {
  const slots = String(cfg.slots || "10:00,14:00,16:00").split(",").map((s) => s.trim()).filter((s) => /^\d{2}:\d{2}$/.test(s));
  const ocup = new Set(agenda.map((e) => `${e.data.data}T${e.data.hora || ""}`));
  const { dia, hm } = agoraBR(); const out: { k: string; txt: string }[] = [];
  for (let i = 0; out.length < 8 && i < 10; i++) {
    const d = new Date(dia + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i); const wd = d.getUTCDay(); const ds = d.toISOString().slice(0, 10); if (wd === 0 || wd === 6 || feriado(ds)) continue;
    for (const s of slots) {
      if (i === 0 && s <= String(Number(hm.slice(0, 2)) + 2).padStart(2, "0") + hm.slice(2)) continue;
      if (ocup.has(`${ds}T${s}`)) continue;
      out.push({ k: `${ds}T${s}`, txt: slotTxt(`${ds}T${s}`) });
    }
  }
  return out.slice(0, 8);
}
// ---------- IA ----------
const MODELOS_CONVERSA = [...new Set([...(Deno.env.get("GEMINI_CONVERSA") || "gemini-flash-latest,gemini-2.5-flash").split(",").map((s) => s.trim()).filter(Boolean), ...MODELOS])];
// ---------- Central de IA (orquestrador multi-IA); se falhar, cai no Gemini direto ----------
let TOK_CENTRAL = "";
async function central(system: string, messages: { role: string; content: string }[], opts: Record<string, unknown>): Promise<string> {
  if (!TOK_CENTRAL) TOK_CENTRAL = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
  if (!TOK_CENTRAL) throw new Error("sem token");
  const r = await fetch(`${SB}/functions/v1/ia`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": TOK_CENTRAL }, body: JSON.stringify({ system, messages, ...opts }), signal: AbortSignal.timeout(80000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.text) throw new Error(j.error || "central " + r.status);
  return String(j.text);
}
const jsonDe = (t: string) => { const a = t.indexOf("{"), b = t.lastIndexOf("}"); return JSON.parse(t.slice(a, b + 1)); };
async function gemini(system: string, user: string, max = 1024, modelos: string[] = MODELOS) {
  try { return jsonDe(await central(system, [{ role: "user", content: user }], { formato: "json", max: Math.max(max, 1024), tarefa: modelos === MODELOS_CONVERSA ? "conversa" : "rapida", origem: modelos === MODELOS_CONVERSA ? "agente SDR conversa" : "agente SDR" })); } catch (e) { console.error("central", (e as Error).message); }
  const key = Deno.env.get("GEMINI_API_KEY"); if (!key) throw new Error("GEMINI_API_KEY ausente");
  for (const m of modelos) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { temperature: modelos === MODELOS_CONVERSA ? 0.95 : 0.8, maxOutputTokens: max, responseMimeType: "application/json" } }) }).catch(() => null);
    if (!r || !r.ok) continue;
    const j = await r.json().catch(() => ({}));
    const t = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
    try { const a = t.indexOf("{"), b = t.lastIndexOf("}"); return JSON.parse(t.slice(a, b + 1)); } catch { /* tenta outro */ }
  }
  throw new Error("IA indisponível");
}
// ---------- cérebro do CRM (conhecimento editável pelo dono) ----------
let CEREBRO = "";
const CEREBRO_AG = ["empresa", "servicos", "publico", "tom", "regras", "objecoes", "faq"];
async function cerebroTxt() {
  const rs = (await ler("cerebro")).filter((r) => CEREBRO_AG.includes(r.id) && String(r.data.texto || "").trim());
  return rs.sort((a, b) => CEREBRO_AG.indexOf(a.id) - CEREBRO_AG.indexOf(b.id)).map((r) => `## ${r.data.titulo || r.id}\n${String(r.data.texto).trim().slice(0, 1500)}`).join("\n\n").slice(0, 6000);
}
function sistema(cfg: Record<string, any>, emp: Record<string, any>, livres: { k: string; txt: string }[]) {
  const quem = String(emp.rep || "Kauan").split(" ")[0], marca = emp.razao || "Criar Araújo";
  const tipo = cfg.tipo === "ligacao" ? "uma ligação rápida" : cfg.tipo === "ambos" ? "uma ligação ou reunião online (o lead escolhe)" : "uma reunião online";
  return `Você conversa no WhatsApp em nome de ${quem}, da ${marca} (marketing e tecnologia: tráfego pago, social media, audiovisual, sites e sistemas). As mensagens saem do número do ${quem}.
HOJE: ${(() => { const d = agoraBR().dia; return DSL[new Date(d + "T12:00:00Z").getUTCDay()] + ", " + d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4); })()}. Fale de datas e épocas coerentes com hoje: não cite feriado ou data comemorativa que já passou (ex.: depois de 25/12 não fale "antes/depois do Natal").
OBJETIVO: entender o negócio e a dor do lead e marcar ${tipo} de ${cfg.dur || 30} minutos com o ${quem}.
${cfg.sobre ? "INFORMAÇÕES EXTRAS: " + cfg.sobre + "\n" : ""}${CEREBRO ? "CÉREBRO DO NEGÓCIO (informações oficiais do dono; siga com prioridade, sem copiar literalmente):\n" + CEREBRO + "\n" : ""}SERVIÇOS (use como base quando perguntarem "como funciona", "o que vocês fazem" ou sobre um item; explique UM item por vez, com suas palavras, curto, ligando ao negócio do lead, e pergunte qual faz mais sentido pra ele):
- Vídeos para redes: gravamos e editamos vídeos curtos do negócio, feitos para prender a atenção no Reels, no TikTok e no Status.
- Fotografia: fotos profissionais dos produtos, do espaço e da equipe, para mostrar o melhor do negócio.
- Social media: cuidamos do Instagram do planejamento à postagem, com conteúdo frequente e com a cara da marca.
- Tráfego pago: anúncios no Instagram, Facebook e Google para quem está perto, para trazer clientes de verdade.
- Logo e identidade: criamos ou renovamos logo, cores e visual, para a marca ser lembrada de longe.
- Sites e sistemas: sites rápidos, cardápios digitais e sistemas sob medida, para vender e organizar o dia a dia.
COMO CONDUZIR QUEM DEMONSTRA INTERESSE: pergunte o que mais pesa hoje (aparecer mais, vender mais, organizar), explique o serviço que resolve isso em 1–2 frases, dê um exemplo prático pro ramo dele e convide para a conversa com o ${quem} para montar a proposta sob medida (oferecendo 2 horários). Se pedir valores, diga que depende do pacote e que a proposta é montada na conversa. Seja humano: varie as palavras, não repita frases já usadas na conversa, reaja ao que a pessoa disse.
ESTILO (o mais importante): escreva como o ${quem} digitando no celular, leve e natural. Use "tô", "pra", "a gente", "show", "fechado", "beleza", "massa", "bora" quando couber. Frases curtas e diretas, como gente de verdade. Muitas vezes 1 mensagem basta; 2 só se fizer sentido; 3 é raro. Emoji só às vezes (máx. 1). Nada de listas, markdown ou textão.
PROIBIDO (soa robô): "Entendo", "Entendi, sem problema(s)", "Compreendo", "Poderia…", "Gostaria…", "conversarmos", "Fico à disposição", "Estamos à disposição", "Qualquer necessidade", "Obrigado pelo retorno", "Agradeço o contato", começar toda mensagem com "Perfeito!"/"Opa"/"Show", e repetir a mesma estrutura de frase. Não repita NENHUMA frase ou pergunta que VOCÊ já mandou na conversa, nem com outras palavras.
COERÊNCIA: responda PRIMEIRO exatamente o que o lead acabou de dizer ou perguntar, com sentido; não mude de assunto nem jogue uma ideia solta. Se ele cumprimentou ("bom dia", "oi, tudo bem?"), responda o cumprimento antes ("Bom dia! Tudo ótimo, e aí?"). Não chame a empresa pelo nome como se fosse uma pessoa ("Oi Janaína Store"). Se ele respondeu uma pergunta rápida nossa (uma nota de 0 a 10, "vídeo ou anúncio", "cliente novo ou cliente voltar", "depois do Natal"), comente a resposta dele com interesse genuíno e avance A PARTIR dela (ex.: nota baixa → "faz sentido, a maioria tá assim"; escolheu vídeo → explique a ideia em 1–2 frases e ofereça mostrar). Se a pessoa disse o nome dela, use o nome de vez em quando.
BONS EXEMPLOS (só o tom, não copie): "Ah, massa! E hoje os clientes chegam mais pelo Insta ou pelo boca a boca?" / "Faz sentido. Tem barbearia aqui no Centro bombando com vídeo de antes e depois, dá pra fazer algo nessa linha pra vocês" / "Fechado! Te chamo amanhã às 10h então 👊" / "Tranquilo, sem pressa. Ele costuma estar aí que horas?"
CONDUÇÃO: 1) reaja ao que a pessoa disse; 2) faça uma pergunta para entender a situação (como os clientes chegam, o que já tentou, o que quer melhorar); 3) quando houver abertura, proponha a conversa com o ${quem} oferecendo 2 horários da lista. Não passe preço: diga que depende do que ela precisa e que na conversa ele monta algo sob medida.
HORÁRIOS LIVRES (escreva para o lead só o texto depois do código, ex.: "amanhã às 10h"; NUNCA escreva o código entre colchetes): ${livres.map((l) => `[${l.k}] ${l.txt}`).join("; ") || "nenhum — peça o melhor dia e horário da pessoa e use acao humano"}.
RESPOSTA AUTOMÁTICA: se a última mensagem do lead for claramente automática (boas-vindas de robô, menu, cardápio, link de pedidos, "em breve retornaremos", horário de funcionamento), NÃO trate como interesse e não repita a apresentação: responda uma mensagem curta e simpática pedindo para falar com o dono ou com quem cuida do marketing/Instagram. Se já pediu isso antes e veio outra automática, use acao "humano" com partes vazias.
PERMISSÃO PARA MANDAR: se perguntamos "posso te mandar?" e o lead respondeu algo como "pode", "manda", "pode mandar", "chama lá", "pode falar", "sim", "claro", "ok", "manda aí", isso é um SIM: mande AGORA, nesta resposta, 2 ou 3 ideias curtas e práticas para o ramo dele (sem inventar números nem detalhes do perfil) e termine propondo uma conversa rápida. NUNCA peça e-mail ou outro WhatsApp — a conversa já está acontecendo no WhatsApp.
RECEPÇÃO / RESPONSÁVEL AUSENTE: muitas vezes quem responde é atendente ou funcionário. Se disserem que o dono/responsável não está, não pode atender, está ocupado, só vem mais tarde, ou que "vão passar o recado", NÃO aceite passivamente e NÃO encerre: agradeça e peça UMA destas coisas: o melhor horário/dia para falar com ele OU o número/WhatsApp direto dele (e o nome dele, se ainda não souber). Se a pessoa passar um número, agradeça e diga que vai chamar por lá (acao "humano", resumo com o número e o nome). Se passar um horário, confirme que volta a chamar nesse horário (acao "humano", resumo com o horário). Se ela mesma for a responsável, siga a condução normal.
PRÓXIMO PASSO: a conversa precisa andar, mas sem virar interrogatório: no máximo UMA pergunta, e só se trouxer algo novo. Às vezes é melhor comentar algo útil sobre o negócio dele e deixar a pessoa responder. Nunca mande só "ok"/"entendi" sozinho.
NEGÓCIO: use o ramo real do lead (veja SOBRE O LEAD e as mensagens dele, ex.: bar, restaurante, barbearia); não chame de outro tipo de negócio.
CONTEXTO: leia a conversa inteira antes de responder; responda exatamente ao que a pessoa disse por último, sem se reapresentar e sem perguntar o que já foi respondido. Se a pessoa só agradeceu ou mandou algo curto ("obrigada", "ok", "👍"), puxe a conversa de volta de forma leve com uma pergunta concreta sobre o negócio dela.
ÁUDIOS: mensagens que começam com 🎤 são áudios do lead já transcritos; responda normalmente por texto.
HONESTIDADE: nunca diga que é humano nem invente fatos, cases, números ou promessas. Se perguntarem se é robô/IA/automático, diga com naturalidade que é o assistente virtual da equipe do ${quem} e que ele participa pessoalmente da conversa marcada.
AÇÕES: "continuar" (segue a conversa); "agendar" (SÓ quando a pessoa confirmou claramente um horário da lista; preencha slot com o código entre colchetes e confirme na mensagem); "humano" (pessoa irritada, pede preço fechado com insistência, quer fechar negócio, faz pergunta técnica que você não sabe, manda áudio/imagem que você não entende, ou pede para falar com uma pessoa — escreva uma mensagem curta dizendo que o ${quem} vai responder pessoalmente); "encerrar" (sem interesse ou pede para parar — agradeça em uma mensagem curta, sem insistir).
REPASSE: se o lead disser que vai passar/mostrar/encaminhar para o dono, gerente ou responsável, agradeça e facilite: ofereça mandar um resumo curtinho (2–3 linhas) pra ele só encaminhar, OU pergunte o contato/melhor horário do responsável. Não continue vendendo pra ele nem faça várias perguntas.
INDICAÇÃO: se o lead passar o número/contato de OUTRA pessoa (ex.: "fala com a Juliana", "19 3516-7604 com Juliana"), NÃO trate o lead como sendo essa pessoa e NÃO tente agendar com ele: agradeça e diga que vai falar com ela por lá (acao "humano").
RECUSA = ENCERRAR SEMPRE: se a pessoa disser de QUALQUER forma que não tem interesse ("não me interessa", "agradeço mas não", "já temos esse serviço", "já temos agência", "no momento não", "não precisamos"), use acao "encerrar" na hora. NUNCA faça pergunta, não tente contornar a objeção, não pergunte como captam clientes nem ofereça outra coisa. Uma mensagem curta de agradecimento e pronto.
RESPONDA SÓ EM JSON: {"partes":["..."],"acao":"continuar|agendar|humano|encerrar","slot":"","resumo":"resumo de 1 linha da conversa para o CRM"}`;
}
const PARAR_RE = /(par(a|e)r? de (me )?(mandar|enviar|chamar)|nao (me |nos )?(tenho|temos|tem|ha)? ?interess|sem interess|nao (estou|estamos|to|tou) interess|desinteress|nao (quero|queremos|preciso|precisamos)|nao (temos|tenho) necessidade|nao (e|eh) (do nosso|o nosso|meu|nosso) interesse|ja (temos|tenho|possuimos|contamos com|trabalhamos com|fazemos|usamos)|ja (e|eh) feito|nao obrigad|nao,? obrigad|obrigad[oa]?,? mas nao|agradec[oe]\w*,? mas|dispenso|dispensamos|no momento nao|agora nao|por enquanto nao|nao no momento|me (tira|remove|exclui)|descadastr|spam|\bstop\b|sair da lista|nao me (chame|mande|ligue|procure))/;
const semAcento = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const PARAR = { test: (t: string) => PARAR_RE.test(semAcento(t)) };
// lead que adia pro ano que vem → coluna do próximo ano no funil
const ANO_RE = /(\b20(2[7-9])\b|ano que vem|proximo ano|no ano novo|depois do ano novo|depois do reveillon|depois das festas|depois (do|das) (fim|final) de ano|(inicio|comeco|virada) (do|de) ano|em janeiro|so (em|no|para|pra) janeiro|janeiro a gente|janeiro (conversamos|falamos|vemos|retomamos|voltamos)|depois do carnaval|pos carnaval|ano novo a gente)/;
const ANO = { test: (t: string) => ANO_RE.test(semAcento(t)) };
function anoAlvo() { const d = new Date(); return d.getUTCMonth() >= 9 ? d.getUTCFullYear() + 1 : d.getUTCFullYear(); }
async function moverProAno(chat: Record<string, any>, chatId: string): Promise<boolean> {
  const ano = String(anoAlvo());
  const etapas: [string, string][] = ((await ler("config"))[0]?.data?.etapas) || [];
  const col = etapas.find((e) => String(e[1]).includes(ano)); if (!col) return false;
  let cl = chat.clienteId ? (await ler("clientes", `&id=eq.${chat.clienteId}`))[0] : undefined;
  if (!cl) { const fim = chatId.replace(/\D/g, "").slice(-8); cl = (await ler("clientes", `&data->>telefone=like.*${fim}`))[0]; if (cl) chat.clienteId = cl.id; }
  if (!cl) { const id = "ag_" + uid(); await gravar("clientes", id, { nome: chat.nome || chatId.split("@")[0], empresa: chat.nome || "", telefone: "+" + chatId.split("@")[0].replace(/\D/g, ""), etapa: col[0], origem: "WhatsApp", tags: "agente", criado: new Date().toISOString() }); chat.clienteId = id; return true; }
  if (cl.data.etapa === col[0] || cl.data.etapa === "fechado") return false;
  await gravar("clientes", cl.id, { ...cl.data, etapa: col[0], obs: [cl.data.obs, `Pediu para conversar em ${ano} (${new Date().toLocaleDateString("pt-BR")}).`].filter(Boolean).join("\n") });
  return true;
}
async function varrerAno(log: string[]) {
  const est = (await ler("ag_estado", "&id=eq.ano"))[0]?.data || {};
  const desde = est.em || new Date(Date.now() - 45 * DIA).toISOString(), agora = new Date().toISOString();
  const ms = (await ler("wa_msgs", `&data->>em=gt.${encodeURIComponent(desde)}&data->>texto=imatch.${encodeURIComponent("(202[7-9]|ano|janeiro|festas|carnaval|reveillon|natal)")}`)).map((r) => r.data).filter((m) => m.de !== "eu" && ANO.test(String(m.texto || "")));
  let n = 0;
  for (const cid of [...new Set(ms.map((m) => String(m.chatId)))]) {
    const ch = (await ler("wa_chats", `&id=eq.${encodeURIComponent(cid)}`))[0]; if (!ch) continue;
    const d = { ...ch.data }; const et = new Set<string>(d.etiquetas || []);
    const mudou = await moverProAno(d, cid); if (!et.has(String(anoAlvo()))) { et.add(String(anoAlvo())); d.etiquetas = [...et]; }
    if (Number(d.agFu) < 3 && d.agente === "ativo") { d.agente = "pausado"; d.agRetomarEm = `${anoAlvo()}-01-05T12:00:00.000Z`; }
    await gravar("wa_chats", cid, d); if (mudou) n++;
  }
  // volta a conversar no começo do ano com quem pediu
  for (const ch of (await ler("wa_chats", "&data->>agente=eq.pausado")).filter((c) => c.data.agRetomarEm && c.data.agRetomarEm <= agora)) {
    await gravar("wa_chats", ch.id, { ...ch.data, agente: "ativo", agRetomarEm: null, agFu: 0, agFuN: 0, agFuEm: "", agFuBase: agora });
  }
  await gravar("ag_estado", "ano", { em: agora });
  if (n) log.push(`${n} lead(s) movido(s) para a coluna ${anoAlvo()}`);
}
// tira vícios de robô que escapam da IA
function humanizar(t: string) {
  let x = t
    .replace(/^(bom dia|boa tarde|boa noite|oi|ol[aá])?[!,.\s]*(entendo|compreendo|entendi|certo|ok)[,.!]?\s*(sem problemas?|tudo bem)?[.!,]?\s*/i, (m, g) => g ? g[0].toUpperCase() + g.slice(1) + "! " : "")
    .replace(/(^|[.!?]\s+)sem problemas?[.!,]\s*/gi, "$1")
    .replace(/\bqual seria (um|o) (bom|melhor) hor[aá]rio\b/gi, (m) => (m[0] === "Q" ? "Que" : "que") + " horário fica bom").replace(/\bqual seria\b/gi, (m) => m[0] === "Q" ? "Qual é" : "qual é")
    .replace(/\bconversarmos\b/gi, "a gente conversar")
    .replace(/\bPoderia\b/g, "Consegue").replace(/\bpoderia\b/g, "consegue").replace(/\bGostaria de\b/g, "Queria").replace(/\bgostaria de\b/g, "queria")
    .replace(/\s*(fico|estamos|ficamos) [àa] disposi[cç][aã]o[^.!?]*[.!]?/gi, "").replace(/\s*qualquer (necessidade|coisa) [^.!?]*estamos[^.!?]*[.!]?/gi, "")
    .replace(/\s{2,}/g, " ").trim();
  if (x && x[0] !== x[0].toUpperCase()) x = x[0].toUpperCase() + x.slice(1);
  return x;
}
// ---------- resposta automática (robô de boas-vindas, menu, cardápio) ----------
const AUTO_RE = /(bem[- ]?vind|card[aá]pio|\bmenu\b|fa[çc]a seu pedido|hor[aá]rios? de (atendimento|funcionamento)|em breve (retorn|respond)|mensagem autom|whatsmenu|cardapioweb|link (de|para) pedido|agradece(mos)? (o |seu )?contato|agende seu hor[aá]rio|selecione uma op[çc][aã]o|op[çc][aã]o inv[aá]lida|digite o n[uú]mero|n[aã]o estamos dispon[ií]veis|assistente virtual|atendimento autom|recebemos sua mensagem|responda com o n[uú]mero|escolha uma op|\b[0-9]\uFE0F?\u20E3|novo contato \*?clica)/i;
const eAuto = (t: string) => AUTO_RE.test(String(t || ""));
// ---------- perguntas repetidas ----------
const STOP = new Set("que para pra com uma umas uns por aqui isso esse essa esses essas tudo bem mais voce voces vcs seu sua seus suas dele dela gente nos nossa nosso sobre como pode poderia entao ainda".split(" "));
const toks = (t: string) => new Set(semAcento(t).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w)));
const perguntasDe = (t: string) => (String(t || "").match(/[^.!?\n]*\?/g) || []).map((s) => s.trim()).filter(Boolean);
function parecida(a: string, b: string) {
  const A = toks(a), B = toks(b); if (A.size < 2 || B.size < 2) return false;
  let i = 0; for (const w of A) if (B.has(w)) i++;
  return i / Math.min(A.size, B.size) >= 0.6;
}
// true se a parte nova repete (ou só reformula) uma pergunta que já fizemos; perguntas com horário/número ficam de fora
const INTENCOES = [/hor[aá]rio|que horas|que dia|melhor dia|quando (ele|ela|o respons|a respons|puder)/i, /(respons[aá]vel|dono|quem cuida|pessoa que cuida|contato d[ao]).{0,40}(marketing|instagram|redes)|(marketing|instagram|redes).{0,30}(respons[aá]vel|quem cuida)/i, /conseguiu (ver|falar|dar uma olhada)/i];
function repete(parte: string, nossas: string[]) {
  const ant = nossas.flatMap(perguntasDe);
  if (perguntasDe(parte).some((q) => INTENCOES.some((re) => re.test(q) && ant.slice(-4).some((o) => re.test(o))))) return true;
  return perguntasDe(parte).some((q) => !/\d/.test(q) && ant.some((o) => parecida(q, o)));
}
// ---------- abertura citando outra empresa ----------
const GENERICOS = /(hamburgueria|hamburguer|burguer|burger|lanchonete|lanches|lanche|barbearia|barber|barbershop|padaria|confeitaria|doceria|docesedelicias|pastelaria|pizzaria|restaurante|imobiliaria|imoveis|clinica|odontologia|odonto|estetica|studio|estudio|cafeteria|bar|the|e|de|da|do|das|dos)/g;
function citaOutra(texto: string, proprio: string, nomes: string[]) {
  const t = normNome(texto), eu = normNome(proprio);
  for (const n of nomes) {
    const full = normNome(n); if (!full || full === eu) continue;
    const core = String(n).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !new RegExp("^" + GENERICOS.source + "$").test(w)).join("");
    if (full.length >= 6 && t.includes(full) && !eu.includes(full)) return true;
    if (core.length >= 5 && !/^(campinas|centro|brasil|cambui|guanabara|saopaulo|valinhos|sumare|hortolandia|paulinia|indaiatuba|barao|baraogeraldo|taquaral|delivery|gourmet|express|premium|central)$/.test(core) && t.includes(core) && !eu.includes(core)) return true;
  }
  return false;
}

// ---------- indicação: o lead passou outro contato/número (ex.: "19 3516.7604 com Juliana") ----------
function acharIndicacao(textos: string[], ddd = "19"): { numero: string; nome: string } | null {
  const t = textos.join("\n");
  const m = t.match(/(?:\+?55[\s.-]?)?\(?\b(\d{2})\)?[\s.-]?(9?\d{4})[\s.-]?(\d{4})\b/) || (() => { const x = t.match(/\b([2-5]\d{3})[\s.-]?(\d{4})\b/); return x ? [x[0], ddd, x[1], x[2]] as unknown as RegExpMatchArray : null; })(); // fixo sem DDD (ex.: 3246-1707)
  if (!m) return null;
  const numero = m[1] + m[2] + m[3];
  if (numero.length < 10) return null;
  const n = t.match(/(?:com (?:a |o )?|falar com (?:a |o )?|fala com (?:a |o )?|procurar (?:a |o )?|responsável (?:é|e) (?:a |o )?|quem (?:cuida|atende|resolve)[^\n]*?(?:é|e) (?:a |o )?|é (?:a |o )|chama (?:a |o )?)([A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]{2,})/);
  const nome = n ? n[1] : ((t.match(/\b([A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]{2,})\b/g) || []).find((w) => !/^(Bom|Boa|Oi|Ola|Olá|Então|Entao|Esse|Este|Nesse|Pode|Obrigad[oa]|Tudo|Sim|Não|Nao|Ok|Pra|Para|Com)$/.test(w)) || "");
  return { numero, nome };
}
// ---------- respostas ----------
async function responder(cfg: Record<string, any>, emp: Record<string, any>, chat: Row, agenda: Row[], log: string[], simular: boolean | string = false): Promise<unknown> {
  const c = chat.data, chatId = chat.id;
  const ms = (await ler("wa_msgs", `&data->>chatId=eq.${encodeURIComponent(chatId)}`)).map((r) => r.data).filter((m) => String(m.texto || "").trim()).filter((m) => typeof simular !== "string" || String(m.em) <= simular).sort((a, b) => String(a.em).localeCompare(String(b.em))).slice(-30);
  const ultimaDele = [...ms].reverse().find((m) => m.de !== "eu");
  const marca = { ...c, agVisto: c.ultimaEm };
  let res: Record<string, any>, pedido = "";
  const livres = horariosLivres(cfg, agenda);
  const iNosso = ms.map((m) => m.de).lastIndexOf("eu");
  const recentes = ms.slice(iNosso + 1).filter((m) => m.de !== "eu").map((m) => String(m.texto));
  const ind = acharIndicacao(recentes.length ? recentes : (ultimaDele ? [String(ultimaDele.texto)] : []), String(chatId).replace(/\D/g, "").slice(2, 4) || "19");
  let indicado: { numero: string; nome: string } | null = null;
  const nossas = ms.filter((m) => m.de === "eu").map((m) => String(m.texto));
  // robô do lead respondendo de novo: se já reagimos a uma automática antes (ou acabamos de mandar follow-up), não insiste — passa pra você
  const anoTxt = [...recentes].reverse().find((x) => ANO.test(x) && !eAuto(x)) || "";
  const soAuto = recentes.length > 0 && recentes.every(eAuto);
  const jaReagiuAuto = ms.slice(0, iNosso + 1).some((m, i, a) => m.de !== "eu" && eAuto(String(m.texto)) && a.slice(i + 1).some((x) => x.de === "eu" && Date.parse(x.em) - Date.parse(m.em) > 15000));
  if (soAuto && (jaReagiuAuto || Number(c.agFu) > 0)) res = { partes: [], acao: "humano", resumo: "Só respondeu mensagem automática de novo — falar com o responsável por outro meio" };
  else if (ultimaDele && PARAR.test(String(ultimaDele.texto))) res = { partes: ["Tranquilo, sem problema! Obrigado pelo retorno e sucesso aí 🙏"], acao: "encerrar", resumo: "Pediu para parar / sem interesse" };
  else if (anoTxt) { const t = semAcento(anoTxt); const quando = /carnaval/.test(t) ? "depois do Carnaval" : /festas|natal|reveillon|ano novo|fim de ano|final de ano/.test(t) ? "depois das festas" : /janeiro|inicio do ano|comeco do ano|virada/.test(t) ? "em janeiro" : `em ${anoAlvo()}`; res = { partes: [`Combinado, obrigado pelo retorno! Te retorno ${quando} então 🙏`, ...boasFestas()], acao: "ano", resumo: `Pediu para conversar ${quando}` }; }
  else if (ind) { indicado = ind; res = { partes: [ind.nome ? `Perfeito, muito obrigado! Vou falar com ${ind.nome} por lá então 🙏` : "Perfeito, muito obrigado pelo contato! Vou falar por lá então 🙏"], acao: "indicou", resumo: `Indicou outro contato: ${ind.nome || "responsável"} (${ind.numero})` }; }
  else {
    const hist = ms.map((m) => `${m.de === "eu" ? "VOCÊ" : "LEAD"}: ${String(m.texto).slice(0, 600)}`).join("\n");
    const lead = (await ler("ag_fila", `&data->>chatId=eq.${encodeURIComponent(chatId)}`))[0]?.data || {};
    const lista = lead.listaId ? (await ler("ag_listas", `&id=eq.${encodeURIComponent(lead.listaId)}`))[0]?.data || {} : {};
    const sobre = [lista.contexto && "CAMPANHA QUE ELE RECEBEU: " + lista.contexto, lead.endereco && "Endereço: " + lead.endereco, lead.nome && "Empresa: " + lead.nome, lead.nicho && "Nicho: " + lead.nicho, lead.cidade && "Cidade: " + lead.cidade, lead.obs && "O que vimos sobre ela: " + lead.obs, lead.instagram && "Instagram: " + lead.instagram, lead.site && "Site: " + lead.site].filter(Boolean).join("\n");
    const feitas = [...new Set(nossas.flatMap(perguntasDe))].slice(-8);
    res = await gemini(sistema(cfg, emp, livres), pedido = `${sobre ? "SOBRE O LEAD (você que iniciou a conversa, prospectando):\n" + sobre + "\n\n" : ""}Nome do contato no WhatsApp: ${c.nome || "—"}\nConversa até agora (VOCÊ = mensagens enviadas por nós; LEAD = a empresa):\n${hist}\n\n${feitas.length ? "PERGUNTAS QUE VOCÊ JÁ FEZ (NÃO repita nem reformule nenhuma delas; se a pessoa não respondeu, siga por outro caminho ou responda ao que ela disse):\n- " + feitas.join("\n- ") + "\n\n" : ""}Escreva a próxima resposta para a última mensagem do LEAD.`, 1024, MODELOS_CONVERSA);
    const repetidas = (r: Record<string, any>) => (Array.isArray(r.partes) ? r.partes : [r.partes]).some((x: unknown) => repete(String(x || ""), nossas));
    if (res.acao === "continuar" && repetidas(res)) {
      try { const r2 = await gemini(sistema(cfg, emp, livres), pedido + "\n\nATENÇÃO: sua resposta repetiu uma pergunta que já fizemos. Reescreva sem repetir nem reformular perguntas já feitas: reaja ao que a pessoa disse e avance por outro caminho.", 1024, MODELOS_CONVERSA); if (r2 && r2.partes) res = r2; } catch { /* mantém */ }
      if (res.acao === "continuar" && repetidas(res)) { const ok = (Array.isArray(res.partes) ? res.partes : [res.partes]).filter((x: unknown) => !repete(String(x || ""), nossas)); res = ok.length ? { ...res, partes: ok } : { partes: [], acao: "humano", resumo: (res.resumo || "") + " (agente ia repetir pergunta — veja a conversa)" }; }
    }
  }

  const partes = quebrar((Array.isArray(res.partes) ? res.partes : [res.partes]).map((x: unknown) => humanizar(String(x || "").trim())).filter(Boolean));
  { const hojeBR = agoraBR().dia; const falamosHoje = ms.some((m: Record<string, any>) => m.de === "eu" && new Date(m.em).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) === hojeBR);
    if (partes.length && !falamosHoje && !temSaudacao(partes[0])) { if (partes.length < 3) partes.unshift(saudacao(true)); else partes[0] = saudacao(true) + " " + partes[0]; } }
  let acao = ["continuar", "agendar", "humano", "encerrar", "indicou", "ano"].includes(res.acao) ? res.acao : "continuar";
  if (acao === "indicou" && !indicado) acao = "humano";
  const slot = livres.find((l) => l.k === res.slot);
  if (acao === "agendar" && !slot) acao = "humano";
  if (simular) return { partes, acao, resumo: res.resumo };
  if (cfg.modo !== "auto") {
    await gravar("ag_rasc", chatId, { chatId, nome: c.nome || "", partes, acao, slot: slot ? slot.k : "", slotTxt: slot ? slot.txt : "", resumo: res.resumo || "", lead: ultimaDele ? String(ultimaDele.texto).slice(0, 500) : "", criado: new Date().toISOString() });
    await gravar("wa_chats", chatId, { ...marca, agRasc: true });
    log.push(`rascunho ${chatId}`); return;
  }
  let em = c.ultimaEm;
  for (let i = 0; i < partes.length; i++) { if (i) await dorme(600 + Math.random() * 1400); em = await enviar(chatId, partes[i]); }
  const novo: Record<string, any> = { ...marca, agFu: 0, agFuN: soAuto ? Number(c.agFuN) || 0 : 0, agFuEm: soAuto ? c.agFuEm || "" : "", agFuBase: "", agVisto: em, agResumo: res.resumo || c.agResumo || "", agRasc: false };
  if (partes.length) Object.assign(novo, { ultima: partes[partes.length - 1], ultimaEm: em, ultimaDe: "eu", naoLidas: 0 });
  if (acao === "indicou" && indicado) await indicar(indicado, novo, chatId, cfg, emp);
  else if (acao !== "continuar") await finalizar(acao, slot, cfg, novo, chatId);
  await gravar("wa_chats", chatId, novo);
  log.push(`respondeu ${chatId} (${acao})`);
}
async function indicar(ind: { numero: string; nome: string }, chat: Record<string, any>, chatId: string, cfg: Record<string, any>, emp: Record<string, any>) {
  const et = new Set(chat.etiquetas || []); et.add("Indicou contato");
  chat.agente = "parado"; chat.indicado = { ...ind, em: new Date().toISOString() }; chat.naoLidas = Math.max(1, Number(chat.naoLidas) || 0);
  const tel = telBR(ind.numero), celular = /^55\d{2}9\d{8}$/.test(tel);
  const lead = (await ler("ag_fila", `&data->>chatId=eq.${encodeURIComponent(chatId)}`))[0]?.data || {};
  const empresa = lead.nome || chat.nome || "vocês";
  if (celular) {
    const ja = (await ler("ag_fila")).some((f) => String(f.data.telefone || "").slice(-8) === tel.slice(-8));
    if (!ja) {
      const quem = String(emp.rep || "Kauan").split(" ")[0], marca = emp.razao || "Criar Araújo";
      const texto = `Oi${ind.nome ? ", " + ind.nome : ""}! Tudo bem? Sou o ${quem}, da ${marca}. A equipe da ${empresa} me passou seu contato. Tive umas ideias pro digital de vocês, posso te mandar?`;
      await gravar("ag_fila", "f_" + uid(), { nome: (ind.nome ? ind.nome + " – " : "") + empresa, telefone: tel, nicho: lead.nicho || "", cidade: lead.cidade || "", obs: `Indicado(a) por ${chat.nome || chatId.split("@")[0]}. ${lead.obs || ""}`.slice(0, 600), texto, origem: "Indicação de lead", status: "aprovar", criado: new Date().toISOString() });
    }
  } else et.add("Precisa de você"); // telefone fixo: você liga
  chat.etiquetas = [...et];
}
async function finalizar(acao: string, slot: { k: string; txt: string } | undefined, cfg: Record<string, any>, chat: Record<string, any>, chatId: string) {
  const et = new Set(chat.etiquetas || []);
  if (acao === "agendar" && slot) {
    chat.agente = "agendado"; et.add("Agendado pelo agente");
    await gravar("agenda", "ag_" + uid(), { titulo: (cfg.tipo === "ligacao" ? "Ligação" : "Reunião") + " – " + (chat.nome || chatId.split("@")[0]), tipo: "reuniao", data: slot.k.slice(0, 10), hora: slot.k.slice(11), duracao: Number(cfg.dur) || 30, clienteId: chat.clienteId || "", local: cfg.meet || "WhatsApp", obs: "Marcado pelo agente. " + (chat.agResumo || ""), criado: new Date().toISOString() });
    if (chat.clienteId) { const cl = (await ler("clientes", `&id=eq.${chat.clienteId}`))[0]; if (cl) await gravar("clientes", cl.id, { ...cl.data, etapa: "proposta" }); }
    await avisarDono(`📅 *${cfg.tipo === "ligacao" ? "Ligação" : "Reunião"} marcada pelo agente*\n\n👤 ${chat.nome || chatId.split("@")[0]}\n🗓️ ${slot.txt}\n📞 wa.me/${chatId.split("@")[0]}\n\n📝 ${chat.agResumo || ""}`);
  } else if (acao === "humano") { chat.agente = "humano"; et.add("Precisa de você"); chat.naoLidas = Math.max(1, Number(chat.naoLidas) || 0); }
  else if (acao === "ano") { chat.agente = "pausado"; chat.agRetomarEm = `${anoAlvo()}-01-05T12:00:00.000Z`; et.add(String(anoAlvo())); await moverProAno(chat, chatId); }
  else if (acao === "encerrar") { chat.agente = "parado"; et.add("Sem interesse"); if (chat.clienteId) { const cl = (await ler("clientes", `&id=eq.${chat.clienteId}`))[0]; if (cl && cl.data.etapa !== "fechado") await gravar("clientes", cl.id, { ...cl.data, etapa: "perdido" }); } }
  chat.etiquetas = [...et];
}

// ---------- follow-ups automáticos (padrão: 24h, 3 dias e 7 dias sem resposta) ----------
const DIA = 864e5;
function etapasFU(cfg: Record<string, any>) { return [Math.max(1, Number(cfg.fu1) || 24) * 3600e3, Math.max(1, Number(cfg.fu2) || 3) * DIA, Math.max(2, Number(cfg.fu3) || 7) * DIA]; }
// saudação de acordo com o horário de Brasília
function saudacao(curta = false) {
  const { hm } = agoraBR(); const p = hm < "12:00" ? "Bom dia" : hm < "18:00" ? "Boa tarde" : "Boa noite";
  if (curta) return p + "!";
  const v = [`${p}! Tudo bem?`, `Oi, ${p.toLowerCase()}! Tudo certo por aí?`, `${p}, tudo bem?`, `Oi, ${p.toLowerCase()}! Tudo bem?`];
  return v[Math.floor(Math.random() * v.length)];
}
const temSaudacao = (t: string) => /^\W*(oi|ol[aá]|opa|e a[ií]|fala|bom dia|boa tarde|boa noite|tudo bem|tudo certo|tudo joia)\b/i.test(String(t || ""));
function valorNicho(nicho: string) {
  const n = semAcento(nicho || "");
  if (/hamburg|lanch|restaur|pizz|acai|sorvet|pastel|bar\b|comida|delivery/.test(n)) return "um vídeo curtinho mostrando o lanche sendo montado costuma trazer bastante pedido novo pra quem é de comida";
  if (/padar|doce|confeit|cafe|bolo/.test(n)) return `foto e vídeo bem feitos dos doces e do café costumam encher o balcão${epoca() === "fimAno" || epoca() === "preNatal" ? ", ainda mais no fim de ano" : ""}`;
  if (/barb|salao|beleza|estet|unha|cabel/.test(n)) return "vídeo de antes e depois é o que mais enche agenda de salão e barbearia hoje";
  if (/odont|dent|clinic/.test(n)) return "conteúdo mostrando a equipe e o atendimento passa muita confiança pra paciente novo";
  if (/imob|imove|corret/.test(n)) return "vídeo bem feito do imóvel faz o anúncio render muito mais contato";
  return "vídeo curto mostrando as novidades, com anúncio pra quem tá por perto, costuma trazer bastante gente nova";
}
// follow-ups com modelos naturais (sempre começam cumprimentando), sem frases que já mandamos
async function gerarFU(cfg: Record<string, any>, emp: Record<string, any>, chat: Row, n: number): Promise<Record<string, any>> {
  const c = chat.data;
  const ms = (await ler("wa_msgs", `&data->>chatId=eq.${encodeURIComponent(chat.id)}`)).map((r) => r.data).filter((m) => String(m.texto || "").trim()).sort((a, b) => String(a.em).localeCompare(String(b.em))).slice(-25);
  const lead = (await ler("ag_fila", `&data->>chatId=eq.${encodeURIComponent(chat.id)}`))[0]?.data || {};
  const nossas = ms.filter((m) => m.de === "eu").map((m) => String(m.texto));
  const doLead = ms.filter((m) => m.de !== "eu" && !eAuto(String(m.texto))).map((m) => String(m.texto));
  const ultLead = doLead[doLead.length - 1] || "";
  // lead disse que ia repassar pro dono/responsável: follow-ups próprios para esse caso
  const REPASSE = /(passar|passo|repass|encaminh|mostr|falar|falo|mand|envi|lev|consult|ver)\w*\s.{0,30}\b(dono|dona|respons[aá]vel|gerente|chefe|patr[aã]o|propriet[aá]ri[oa]|s[oó]ci[oa]|marido|esposa|administra\w*|diretor\w*)\b/i;
  const repasse = doLead.some((t) => REPASSE.test(t)) && !(ultLead && PARAR.test(ultLead));
  if (repasse) {
    const quemR = ((doLead.join(" ").match(REPASSE) || [])[2] || "responsável").toLowerCase().replace("respons\u00e1vel", "responsável");
    const art = /^(dona|esposa|s[oó]cia|propriet[aá]ria|diretora|administradora)$/.test(quemR) ? "a" : "o";
    const mR: string[][] = [
      [[`Conseguiu mostrar pr${art} ${quemR}?`, `Se ficar mais fácil, posso falar direto com ${art === "a" ? "ela" : "ele"}. Me passa o contato?`],
       [`Só pra saber: ${art} ${quemR} chegou a ver?`, "Se quiser, te mando um resumo curtinho pra você só encaminhar 🙂"]],
      [["Pra facilitar sua vida, posso te mandar um resumo de 3 linhas com a ideia, aí é só repassar", "Pode ser?"],
       [`${art === "a" ? "A" : "O"} ${quemR} tem um horário melhor pra eu chamar? Assim não te dou trabalho de ficar passando recado 😅`]],
      [[`Vou deixar vocês tranquilos. Se ${art} ${quemR} tiver interesse, é só me chamar aqui`, "Valeu pela ajuda! 🙏"]],
    ][n] as unknown as string[][];
    const livR = mR.filter((m) => !m.some((x) => nossas.some((o) => parecida(x, o))));
    const escR = (livR.length ? livR : mR)[Math.floor(Math.random() * (livR.length || mR.length))];
    return { partes: (Math.random() < 0.5 && escR[0].length <= 70 ? [saudacao(true) + " " + escR[0], ...escR.slice(1)] : [saudacao(), ...escR]).slice(0, 3), pular: false, motivo: `follow-up ${n + 1} (repasse pr${art} ${quemR})` };
  }
  if (ultLead && (PARAR.test(ultLead) || /\b(depois|semana que vem|m[eê]s que vem|ano que vem|outra hora|mais tarde|retorno|te chamo|volto a falar|vou ver|vou pensar)\b/i.test(ultLead))) return { partes: [], pular: true, motivo: "lead pediu para falar depois ou recusou" };
  const empresa = String(lead.nome || c.nome || "").replace(/\s+[-–|].*$/, "").trim();
  const nicho = String(lead.nicho || (c.etiquetas || []).join(" ") || "");
  const v = valorNicho(nicho), V = v[0].toUpperCase() + v.slice(1);
  const alvo = /hamburg|lanch|restaur|pizz|acai|sorvet|pastel|comida/.test(semAcento(nicho)) ? "quem é de comida" : /padar|doce|confeit|cafe/.test(semAcento(nicho)) ? "padaria e confeitaria" : /barb|salao|beleza|estet/.test(semAcento(nicho)) ? "salão e barbearia" : /odont|clinic/.test(semAcento(nicho)) ? "clínica" : /imob/.test(semAcento(nicho)) ? "imobiliária" : "comércio aqui da região";
  const modelos: string[][] = [
    [["Passei aqui rapidinho porque fiquei pensando em vocês", "Hoje o que pesa mais aí: atrair cliente novo ou fazer quem já é cliente voltar mais vezes?"],
     ["Pergunta rápida, pode responder só com um número 😄", "De 0 a 10, quanto o Instagram ajuda a trazer cliente pra vocês hoje?"],
     ["Fiquei curioso com uma coisa", "Vocês já fazem vídeo pro Instagram ou ainda não deu tempo de começar?"],
     ...(epoca() === "preNatal" ? [["Sei que o fim de ano é corrido demais", "Fica melhor eu te chamar depois do Natal ou ainda essa semana?"]] : epoca() === "festas" ? [["Sei que essa semana entre as festas é corrida", "Fica melhor eu te chamar no começo de janeiro ou ainda essa semana?"]] : [])],
    [[`Tive uma ideia que funciona muito bem pra ${alvo}: ${v}`, "Quer que eu te mande um exemplo de como ficaria?"],
     ["Separei 2 ideias rápidas pra vocês: uma de vídeo e uma de anúncio pra quem tá por perto", "Qual você prefere ver primeiro: o vídeo ou o anúncio?"],
     [`${V}`, "Se eu te mandar um exemplo de 30 segundos, você dá uma olhada?"]],
    [["Vou parar de te mandar mensagem pra não ficar chato 😅", "Só me diz uma coisa: faz sentido eu te procurar mais pra frente, ou posso tirar vocês da minha lista?"],
     ["Última mensagem, prometo 🙂", `Se um dia quiserem dar um gás no Instagram ou nos anúncios, é só me chamar. Posso te procurar de novo ${["11", "12"].includes(agoraBR().dia.slice(5, 7)) ? "em janeiro" : "mais pra frente"}?`]],
  ][n] as unknown as string[][];
  const livres = modelos.filter((m) => !m.some((x) => nossas.some((o) => parecida(x, o))));
  const esc = (livres.length ? livres : modelos)[Math.floor(Math.random() * (livres.length || modelos.length))];
  // às vezes junta a saudação com a primeira frase, como gente faz
  const partes = Math.random() < 0.5 && esc[0].length <= 70 ? [saudacao(true) + " " + esc[0], ...esc.slice(1)] : [saudacao(), ...esc];
  return { partes: partes.slice(0, 3), pular: false, motivo: `follow-up ${n + 1} (modelo)` };
}
// ---------- bloqueio: antes chegava ✓✓/visualizada, agora fica só ✓ há mais de 24h ----------
async function checarEntrega(chatId: string): Promise<"ok" | "bloqueio" | "nao_entregue" | "?"> {
  const r = await waha(`/api/${SESSAO}/chats/${encodeURIComponent(chatId)}/messages?limit=40&downloadMedia=false`);
  if (!r.ok || !Array.isArray(r.j)) return "?";
  const nossas = (r.j as Record<string, any>[]).filter((m) => m.fromMe && typeof m.ack === "number").map((m) => ({ ts: Number(m.timestamp) * 1000, ack: Number(m.ack) })).sort((a, b) => a.ts - b.ts);
  if (!nossas.length) return "?";
  const lim = Date.now() - 24 * 3600000;
  const ultEntregue = Math.max(0, ...nossas.filter((m) => m.ack >= 2).map((m) => m.ts));
  const presas = nossas.filter((m) => m.ts > ultEntregue && m.ack <= 1);
  if (!presas.length || presas[0].ts > lim) return "ok";
  if (presas.some((m) => m.ack >= 2)) return "ok";
  return ultEntregue ? "bloqueio" : "nao_entregue";
}
async function marcarEntrega(c: Row, st: string, log: string[]) {
  const d = c.data, et = new Set<string>(d.etiquetas || []);
  et.add(st === "bloqueio" ? "Possível bloqueio" : "Não entregue");
  await gravar("wa_chats", c.id, { ...d, agente: "parado", etiquetas: [...et], agBloqueio: { tipo: st, em: new Date().toISOString() } });
  log.push(`${st === "bloqueio" ? "possível bloqueio" : "não entregue"}: ${d.nome || c.id} (agente parado)`);
}
// varredura leve: até 12 conversas por rodada, cada uma no máx. a cada 12h
async function varrerBloqueios(log: string[]) {
  const agora = Date.now();
  const chats = (await ler("wa_chats", "&data->>agente=eq.ativo")).filter((c) => c.data.ultimaDe === "eu" && agora - Date.parse(c.data.ultimaEm || "") > 24 * 3600000 && !(c.data.agEntregaEm && agora - Date.parse(c.data.agEntregaEm) < 12 * 3600000)).slice(0, 12);
  for (const c of chats) {
    const st = await checarEntrega(c.id);
    if (st === "bloqueio" || st === "nao_entregue") await marcarEntrega(c, st, log);
    else await gravar("wa_chats", c.id, { ...c.data, agEntregaEm: new Date().toISOString() });
  }
}
async function encerrarSemResposta(c: Row, log: string[]) {
  const d = c.data; await gravar("wa_chats", c.id, { ...d, agente: "parado", agFuFim: new Date().toISOString(), etiquetas: [...new Set([...(d.etiquetas || []), "Sem resposta"])] });
  log.push("encerrado após 3 follow-ups (sem resposta): " + c.id);
}
async function followUps(cfg: Record<string, any>, emp: Record<string, any>, log: string[]) {
  if (cfg.fuAtivo === false) return;
  const est = (await ler("ag_estado", "&id=eq.estado"))[0]?.data || {};
  const { dia } = agoraBR();
  if (est.fuDia !== dia) { est.fuDia = dia; est.fuEnviados = 0; }
  if ((est.fuEnviados || 0) >= Math.max(1, Math.min(60, Number(cfg.fuLimite) || 20))) return log.push("follow-up: limite diário atingido");
  if (est.fuProximo && new Date(est.fuProximo) > new Date()) return log.push("follow-up: aguardando intervalo");
  { const { hm, util } = agoraBR(); if (!util || !((hm >= "09:00" && hm < "11:30") || (hm >= "14:00" && hm < "17:30"))) return log.push("follow-up: fora da janela (dias úteis, 9h–11h30 e 14h–17h30)"); }
  const E = etapasFU(cfg), agora = Date.now();
  const chats = (await ler("wa_chats", "&data->>agente=eq.ativo")).filter((c) => c.data.ultimaDe === "eu" && !c.data.agRasc);
  const cand: { c: Row; n: number; atraso: number }[] = [];
  for (const c of chats) {
    const d = c.data, et: string[] = d.etiquetas || [];
    if (et.some((x) => /Sem interesse|Agendado|Precisa de você|Sem resposta|Possível bloqueio|Não entregue/.test(x))) continue;
    const n = Math.max(Number(d.agFu) || 0, Number(d.agFuN) || 0), base = Date.parse(d.ultimaEm || ""); // agFuN não é zerado por resposta automática (robô)
    if (!base) continue;
    if (n >= 3) { await encerrarSemResposta(c, log); continue; } // 3 follow-ups feitos: encerra
    const ult = Date.parse(d.agFuEm || "");
    if (ult && (agora - ult < 20 * 3600e3 || new Date(ult).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) === agoraBR().dia)) continue; // nunca 2 no mesmo dia
    if (agora - base >= E[n]) cand.push({ c, n, atraso: agora - base - E[n] });
  }
  if (!cand.length) return;
  cand.sort((a, b) => b.atraso - a.atraso);
  const { c, n } = cand[0], d = c.data;
  const base = d.ultimaEm;
  { const st = await checarEntrega(c.id); if (st === "bloqueio" || st === "nao_entregue") { await marcarEntrega(c, st, log); return; } }
  let res: Record<string, any>;
  try { res = await gerarFU(cfg, emp, c, n); } catch (e) { log.push("follow-up: IA falhou " + (e as Error).message); est.fuProximo = new Date(agora + 5 * 60000).toISOString(); await gravar("ag_estado", "estado", est); return; }
  if (res.pular) { await gravar("wa_chats", c.id, { ...d, agFu: 3, agFuBase: base, agFuMotivo: String(res.motivo || "").slice(0, 200) }); log.push(`follow-up pulado ${c.id}: ${res.motivo || ""}`); return; }
  if (res.pularEtapa) { await gravar("wa_chats", c.id, { ...d, agFu: n + 1, agFuBase: base, agFuMotivo: "etapa pulada: " + String(res.motivo || "") }); log.push(`follow-up ${n + 1} pulado (repetiria pergunta): ${c.id}`); return; }
  const partes = quebrar((Array.isArray(res.partes) ? res.partes : [res.partes]).map((x: unknown) => humanizar(String(x || "").trim())).filter(Boolean));
  if (!partes.length) return log.push("follow-up: resposta vazia");
  const resumo = `Follow-up ${n + 1}/3 — ${String(res.motivo || "").slice(0, 120)}`;
  if (cfg.modo !== "auto") {
    await gravar("ag_rasc", c.id, { chatId: c.id, nome: d.nome || "", partes, acao: "continuar", slot: "", slotTxt: "", resumo, lead: "", tipo: "followup", etapa: n + 1, criado: new Date().toISOString() });
    await gravar("wa_chats", c.id, { ...d, agRasc: true, agFu: n + 1, agFuN: n + 1, agFuBase: base, agFuEm: new Date().toISOString() });
    log.push(`follow-up ${n + 1} em rascunho: ${c.id}`);
  } else {
    let em = d.ultimaEm;
    for (let i = 0; i < partes.length; i++) { if (i) await dorme(600 + Math.random() * 1400); em = await enviar(c.id, partes[i]); }
    const nd = { ...d, agFu: n + 1, agFuN: n + 1, agFuBase: base, agFuEm: new Date().toISOString(), agVisto: em, ultima: partes[partes.length - 1], ultimaEm: em, ultimaDe: "eu", naoLidas: 0 };
    await gravar("wa_chats", c.id, nd);
    log.push(`follow-up ${n + 1} enviado: ${c.id}`);
    if (n + 1 >= 3) await encerrarSemResposta({ ...c, data: nd }, log);
  }
  const fMin = Math.max(1, Number(cfg.fuMin) || 8), fMax = Math.max(fMin, Number(cfg.fuMax) || 20);
  est.fuEnviados = (est.fuEnviados || 0) + 1; est.fuProximo = new Date(Date.now() + (fMin + Math.random() * (fMax - fMin)) * 60000).toISOString();
  await gravar("ag_estado", "estado", est);
}
// ---------- primeiro contato ----------
// apaga do Storage as mídias do WhatsApp com mais de 60 dias (1x por dia)
async function limparMidiaAntiga() {
  const { dia } = agoraBR();
  const est = (await ler("ag_estado", "&id=eq.limpeza"))[0]?.data || {};
  if (est.dia === dia) return;
  await gravar("ag_estado", "limpeza", { dia, em: new Date().toISOString() });
  const SBU = Deno.env.get("SUPABASE_URL")!;
  let SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""; try { const nv = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (nv) SRK = String(nv); } catch { /* */ }
  const HH: Record<string, string> = { apikey: SRK, "Content-Type": "application/json", ...(SRK.startsWith("sb_") ? {} : { Authorization: "Bearer " + SRK }) };
  const r = await fetch(`${SBU}/rest/v1/rpc/wa_midia_antigas`, { method: "POST", headers: HH, body: JSON.stringify({ dias: 60, lim: 500 }) });
  const nomes = r.ok ? ((await r.json()) as { nome: string }[]).map((x) => x.nome) : [];
  if (nomes.length) await fetch(`${SBU}/storage/v1/object/wa-midia`, { method: "DELETE", headers: HH, body: JSON.stringify({ prefixes: nomes }) });
}
// Se o servidor do WhatsApp reiniciou e a sessão sumiu, recria sozinho (com login guardado no Postgres volta conectado; sem, fica aguardando QR)
async function garantirSessao(log: string[]) {
  const st = await waha(`/api/sessions/${SESSAO}`);
  if (st.ok && ["WORKING", "STARTING", "SCAN_QR_CODE"].includes(String(st.j?.status))) return String(st.j.status);
  const est = (await ler("ag_estado", "&id=eq.sessao"))[0]?.data || {};
  if (est.em && Date.now() - Date.parse(est.em) < 10 * 60000) return "aguardando";
  await gravar("ag_estado", "sessao", { em: new Date().toISOString(), antes: st.status === 404 ? "NAO_EXISTE" : String(st.j?.status || st.status) });
  const key = Deno.env.get("WAHA_API_KEY") || "";
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("crm-webhook:" + DONO)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const config = { noweb: { store: { enabled: true, fullSync: true } }, webhooks: [{ url: `${SB}/functions/v1/whatsapp-webhook?u=${DONO}`, events: ["message.any", "session.status"], customHeaders: [{ name: "X-CRM-Token", value: sig }] }] };
  if (st.status === 404) await waha(`/api/sessions`, { method: "POST", body: JSON.stringify({ name: SESSAO, start: true, config }) });
  else await waha(`/api/sessions/${SESSAO}/start`, { method: "POST" });
  log.push("WhatsApp: sessão recriada/reiniciada automaticamente");
  return "reiniciada";
}
// ---------- LISTAS DE DISPARO ----------
// ag_listas: { nome, ativo, imagem, semana:{ini,fim,max}, fds:{ini,fim,max}, contexto }
// ag_fila (itens da lista): { listaId, ordem, nome, telefone, nicho, partes:[até 3], status: pronto|enviado|erro|cancelado }
// Ritmo: divide o que falta da janela pelo que falta enviar no dia, com variação aleatória (±35%), para não parecer robô.
const minDe = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
let NOMES: string[] | null = null;
async function nomesConhecidos() { if (!NOMES) { const [a, b] = await Promise.all([ler("ag_fila"), ler("clientes")]); NOMES = [...a, ...b].map((r) => String(r.data.nome || "")).filter(Boolean); } return NOMES; }
const textoPadrao = (emp: Record<string, any>) => `Oi! Tudo bem? Sou o ${String(emp.rep || "Kauan").split(" ")[0]}, da ${emp.razao || "Criar Araújo"}. Tive umas ideias pro digital de vocês, posso te mandar?`;
async function contatoLista(f: Record<string, any>, lista: Record<string, any>, emp: Record<string, any> = {}): Promise<{ chatId: string; em: string; cid: string; num: string }> {
  let num = String(f.telefone || "").replace(/\D/g, "").replace(/^0+/, ""); if (!num.startsWith("55") && (num.length === 10 || num.length === 11)) num = "55" + num;
  if (num.length < 12) throw new Error("telefone incompleto");
  let chatId = "";
  for (const tent of [num, num.length === 12 ? num.slice(0, 4) + "9" + num.slice(4) : num.length === 13 && num[4] === "9" ? num.slice(0, 4) + num.slice(5) : ""].filter(Boolean)) {
    const ex = await waha(`/api/contacts/check-exists?phone=${tent}&session=${SESSAO}`);
    if (!ex.ok) throw new Error("WhatsApp desconectado ou servidor fora do ar");
    if (ex.j.numberExists !== false) { chatId = String(ex.j.chatId || tent + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"); num = tent; break; }
  }
  if (!chatId) throw new Error("número sem WhatsApp (provavelmente fixo)");
  const ja = (await ler("wa_chats", `&id=eq.${encodeURIComponent(chatId)}`))[0];
  if (ja && ja.data.ultimaEm) throw new Error("já existe conversa com este número");
  let cid = f.clienteId || "";
  if (!cid) { cid = "ag_" + uid(); await gravar("clientes", cid, { nome: f.nome, empresa: f.nome, telefone: f.telefone, etapa: "contato", origem: "Lista: " + (lista.nome || "disparo"), tags: "agente" + (f.nicho ? ", " + f.nicho : ""), endereco: f.endereco || "", criado: new Date().toISOString() }); }
  let partes = (Array.isArray(f.partes) && f.partes.length ? f.partes : String(f.texto || "").split(/\n\s*\n/)).map((x: unknown) => String(x || "").trim()).filter(Boolean).slice(0, 3);
  if (citaOutra(partes.join(" "), f.nome, await nomesConhecidos())) partes = [textoPadrao(emp)]; // nunca abre citando outra empresa
  let em = "";
  // 1ª parte vai como legenda da imagem (quando a lista tem imagem); depois as outras, com pausas de quem está digitando
  if (lista.imagem) {
    try { em = await enviarImagem(chatId, lista.imagem, partes[0] || ""); }
    catch (e) { console.error("imagem", (e as Error).message); em = await enviar(chatId, partes[0] || ""); }
  } else em = await enviar(chatId, partes[0] || "");
  for (let i = 1; i < partes.length; i++) { await dorme(800 + Math.random() * 1500); em = await enviar(chatId, partes[i]); }
  await gravar("wa_chats", chatId, { ...(ja?.data || {}), nome: f.nome, numero: num, clienteId: cid, etiquetas: ["Agente", "Lista: " + (lista.nome || "")], naoLidas: 0, ultima: partes[partes.length - 1], ultimaEm: em, ultimaDe: "eu", agente: "ativo", agVisto: em, listaId: f.listaId, criado: ja?.data?.criado || em });
  return { chatId, em, cid, num };
}
// ---------- reativação: volta a chamar quem sumiu há 60+ dias (no máx. 2 vezes; nunca quem recusou) ----------
async function reativar(cfg: Record<string, any>, log: string[]) {
  if (cfg.reativar === false) return;
  const max = Math.max(0, Math.min(15, Number(cfg.reativarMax ?? 5))); if (!max) return;
  const { dia } = agoraBR(); const est = (await ler("ag_estado", "&id=eq.reativar"))[0]?.data || {};
  if (est.dia !== dia) { est.dia = dia; est.n = 0; } if (est.n >= max) return;
  if (est.ultimo && Date.now() - new Date(est.ultimo).getTime() < 20 * 60000) return; // espaça os envios
  const dias = Math.max(30, Number(cfg.reativarDias) || 60), limite = new Date(Date.now() - dias * DIA).toISOString();
  const BLOQ = /sem interesse|bloqueio|não entregue|indicou contato|você assumiu|precisa de você|cliente|20\d\d/i;
  const clientes = await ler("clientes"); const etapa = (id: string) => clientes.find((c) => c.id === id)?.data?.etapa || "";
  const cand = (await ler("wa_chats")).filter((c) => { const d = c.data; const et: string[] = d.etiquetas || [];
    return et.includes("Agente") && d.ultimaEm && d.ultimaEm < limite && Number(d.agFu || 0) >= 3 && !et.some((t) => BLOQ.test(t)) && !["fechado", "perdido"].includes(etapa(d.clienteId)) && Number(d.agReat || 0) < 2 && (!d.agReatEm || d.agReatEm < limite) && d.agente !== "humano"; })
    .sort((a, b) => String(a.data.ultimaEm).localeCompare(String(b.data.ultimaEm)));
  const c = cand[0]; if (!c) return;
  // confere se a pessoa recusou em algum momento
  const msgs = (await ler("wa_msgs", `&data->>chatId=eq.${encodeURIComponent(c.id)}`)).map((r) => r.data);
  if (msgs.some((m) => m.de !== "eu" && PARAR.test(String(m.texto || "")))) { await gravar("wa_chats", c.id, { ...c.data, agReat: 9 }); return; }
  const nome = String(c.data.nome || "").split(/\s[|–-]\s/)[0].trim(); const f = clientes.find((x) => x.id === c.data.clienteId)?.data || {};
  const ideia = valorNicho(String(f.tags || f.nicho || c.data.nicho || ""));
  const v = [
    [`${saudacao()}${nome ? " É da " + nome + "?" : ""}`, `Aqui é o Kauan, da Criar Araújo. Faz um tempinho que a gente se falou e lembrei de vocês 😊`, `Tô com umas ideias novas pra começar o ano: ${ideia}. Faz sentido eu te mostrar?`],
    [`${saudacao()}`, `Kauan aqui, da Criar Araújo! A gente conversou faz uns meses${nome ? " sobre a " + nome : ""}`, `Separei um exemplo que acho que combina muito com vocês. Posso te mandar?`],
    [`Oi${nome ? ", " + nome : ""}! ${saudacao(true)}`, `Passando rapidinho pra saber como andam as coisas aí`, `Se ainda fizer sentido melhorar o Instagram ou os anúncios esse ano, eu tenho uma condição boa pra quem já conversou comigo. Quer saber?`],
  ][Math.floor(Math.random() * 3)];
  let em = ""; for (const t of v) { em = await enviar(c.id, t); await dorme(900 + Math.random() * 1200); }
  await gravar("wa_chats", c.id, { ...c.data, agente: "ativo", agFu: 0, agFuN: 0, agFuEm: "", agFuBase: em, agVisto: em, agReat: Number(c.data.agReat || 0) + 1, agReatEm: em, ultima: v[v.length - 1], ultimaEm: em, ultimaDe: "eu", etiquetas: [...new Set([...(c.data.etiquetas || []), "Reativado"])] });
  est.n = (est.n || 0) + 1; est.ultimo = new Date().toISOString(); await gravar("ag_estado", "reativar", est);
  log.push(`reativou ${c.data.nome || c.id}`);
}
// ---------- teste A/B de mensagens das listas ----------
function abTexto(t: string, f: Record<string, any>) {
  const nome = String(f.nome || "").split(/\s[|–-]\s/)[0].trim() || "tudo bem";
  return String(t || "").replace(/\{nome\}/gi, nome).replace(/\{nicho\}/gi, String(f.nicho || "").toLowerCase()).replace(/\{cidade\}/gi, String(f.cidade || "Campinas"));
}
function abAplicar(f: Record<string, any>, l: Record<string, any>, itensLista: Row[]) {
  const ab = l.ab || {}; if (!ab.ativo || !String(ab.a || "").trim() || !String(ab.b || "").trim()) return f;
  let v = ab.vencedora as string;
  if (v !== "A" && v !== "B") { const nA = itensLista.filter((x) => x.data.variante === "A" && x.data.status === "enviado").length, nB = itensLista.filter((x) => x.data.variante === "B" && x.data.status === "enviado").length; v = nA === nB ? (Math.random() < 0.5 ? "A" : "B") : nA < nB ? "A" : "B"; }
  const txt = abTexto(v === "A" ? ab.a : ab.b, f); const ps = txt.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).slice(0, 3);
  const base = (Array.isArray(f.partes) && f.partes.length ? f.partes : String(f.texto || "").split(/\n\s*\n/)).map((x: unknown) => String(x || "").trim()).filter(Boolean);
  return { ...f, variante: v, partes: ps.length > 1 ? ps : [ps[0], ...base.slice(1)].filter(Boolean) };
}
// marca quem respondeu e escolhe a vencedora sozinho (a cada 30 min)
async function abAvaliar(log: string[]) {
  const est = (await ler("ag_estado", "&id=eq.ab"))[0]?.data || {}; if (est.em && Date.now() - new Date(est.em).getTime() < 30 * 60000) return;
  await gravar("ag_estado", "ab", { em: new Date().toISOString() });
  for (const L of (await ler("ag_listas")).filter((x) => x.data.ab?.ativo)) {
    const l = L.data, ab = l.ab; const itens = await ler("ag_fila", `&data->>listaId=eq.${encodeURIComponent(L.id)}&data->>status=eq.enviado`);
    for (const it of itens.filter((x) => x.data.variante && !x.data.respondeu && x.data.chatId).slice(0, 80)) {
      const ms = (await ler("wa_msgs", `&data->>chatId=eq.${encodeURIComponent(it.data.chatId)}&data->>de=neq.eu&data->>em=gt.${encodeURIComponent(it.data.enviadoEm || "")}`)).map((r) => r.data).filter((m) => m.texto && !eAuto(String(m.texto)));
      if (ms.length) await gravar("ag_fila", it.id, { ...it.data, respondeu: ms.sort((a, b) => String(a.em).localeCompare(String(b.em)))[0].em });
    }
    if (ab.vencedora || !ab.auto) continue;
    const fresh = await ler("ag_fila", `&data->>listaId=eq.${encodeURIComponent(L.id)}&data->>status=eq.enviado`);
    const maduro = (x: Row) => x.data.enviadoEm && Date.now() - new Date(x.data.enviadoEm).getTime() > 6 * 3600000;
    const st = (v: string) => { const e = fresh.filter((x) => x.data.variante === v && maduro(x)); const r = e.filter((x) => x.data.respondeu).length; return { n: e.length, r, p: e.length ? r / e.length : 0 }; };
    const A = st("A"), B = st("B"), min = Math.max(5, Number(ab.min) || 15);
    if (A.n < min || B.n < min) continue;
    const dif = Math.abs(A.p - B.p); if (dif < 0.05 && (A.n < min * 2 || B.n < min * 2)) continue;
    const venc = A.p >= B.p ? "A" : "B";
    await gravar("ag_listas", L.id, { ...l, ab: { ...ab, vencedora: venc, vencidaEm: new Date().toISOString() } });
    log.push(`A/B ${l.nome}: vencedora ${venc}`);
    await avisarDono(`🏆 *Teste A/B da lista "${l.nome}"*\n\nMensagem A: ${A.r}/${A.n} responderam (${Math.round(A.p * 100)}%)\nMensagem B: ${B.r}/${B.n} responderam (${Math.round(B.p * 100)}%)\n\nA mensagem *${venc}* venceu e vai ser usada no resto da lista.`);
  }
}
async function dispararListas(cfg: Record<string, any>, log: string[], emp: Record<string, any> = {}) {
  if (!cfg.ativo) return;
  const listas = (await ler("ag_listas")).filter((l) => l.data.ativo);
  if (!listas.length) return;
  const { dia, hm, util } = agoraBR();
  for (const L of listas) {
    const l = L.data, jan = util ? l.semana : l.fds;
    if (!jan || !(Number(jan.max) > 0)) continue;
    const ini = jan.ini || "09:00", fim = jan.fim || "18:00";
    if (hm < ini || hm >= fim) continue;
    const ek = "lista_" + L.id;
    const est = (await ler("ag_estado", `&id=eq.${ek}`))[0]?.data || {};
    if (est.dia !== dia) { est.dia = dia; est.enviados = 0; est.proximo = ""; }
    const max = Math.min(40, Number(jan.max)), falta = max - (est.enviados || 0);
    if (falta <= 0) { log.push(`lista ${l.nome}: ${max}/${max} hoje`); continue; }
    const restMin = minDe(fim) - minDe(hm), passo = Math.max(4, restMin / falta);
    if (!est.proximo) { est.proximo = new Date(Date.now() + Math.random() * Math.min(passo, 12) * 60000).toISOString(); await gravar("ag_estado", ek, est); log.push(`lista ${l.nome}: começa às ${new Date(est.proximo).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}`); continue; }
    if (new Date(est.proximo) > new Date()) { log.push(`lista ${l.nome}: próximo às ${new Date(est.proximo).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}`); continue; }
    const itens = (await ler("ag_fila", `&data->>listaId=eq.${encodeURIComponent(L.id)}&data->>status=eq.pronto`)).sort((a, b) => (Number(a.data.ordem) || 0) - (Number(b.data.ordem) || 0));
    if (!itens.length) { await gravar("ag_listas", L.id, { ...l, ativo: false, concluida: new Date().toISOString() }); log.push(`lista ${l.nome}: concluída`); await avisarDono(`✅ Lista de disparo "${l.nome}" concluída: todos os contatos foram chamados.`); continue; }
    let enviou = false;
    for (const it of itens.slice(0, 6)) {
      const f = abAplicar(it.data, l, l.ab?.ativo ? await ler("ag_fila", `&data->>listaId=eq.${encodeURIComponent(L.id)}&data->>status=eq.enviado`) : []);
      try {
        const r = await contatoLista(f, l, emp);
        await gravar("ag_fila", it.id, { ...f, status: "enviado", enviadoEm: r.em, chatId: r.chatId, clienteId: r.cid });
        est.enviados = (est.enviados || 0) + 1; enviou = true; log.push(`lista ${l.nome}: enviou p/ ${f.nome} (${est.enviados}/${max})`); break;
      } catch (e) {
        const msg = String((e as Error).message || e).slice(0, 200);
        if (/desconectado|fora do ar/.test(msg)) { log.push("WhatsApp indisponível"); break; }
        await gravar("ag_fila", it.id, { ...f, status: "erro", erro: msg }); log.push(`lista: pulou ${f.nome} (${msg})`);
      }
    }
    const falta2 = max - (est.enviados || 0), resto = minDe(fim) - minDe(agoraBR().hm);
    const p2 = falta2 > 0 ? Math.max(4, resto / falta2) : 60;
    est.proximo = new Date(Date.now() + (enviou ? p2 * (0.65 + Math.random() * 0.7) : 1) * 60000).toISOString();
    await gravar("ag_estado", ek, est);
  }
}
async function primeiroContato(cfg: Record<string, any>, log: string[], cfgEmp: Record<string, any> = {}) {
  const est = (await ler("ag_estado", "&id=eq.estado"))[0]?.data || {};
  const { dia } = agoraBR();
  if (est.dia !== dia) { est.dia = dia; est.enviados = 0; }
  const lim = Math.max(0, Math.min(50, Number(cfg.limite) || 10));
  if (est.enviados >= lim) return log.push("limite diário atingido");
  if (est.proximo && new Date(est.proximo) > new Date()) return log.push("aguardando intervalo");
  const fila = (await ler("ag_fila", "&data->>status=eq.pronto")).filter((x) => !x.data.listaId).sort((a, b) => String(a.data.criado).localeCompare(String(b.data.criado)));
  if (!fila[0]) return log.push("fila vazia");
  const nomesFila = await nomesConhecidos();
  let enviou = false;
  for (const it of fila.slice(0, 5)) {
    const f = it.data;
    try {
      let num = String(f.telefone || "").replace(/\D/g, "").replace(/^0+/, ""); if (!num.startsWith("55") && (num.length === 10 || num.length === 11)) num = "55" + num;
      if (num.length < 12) throw new Error("telefone incompleto");
      let chatId = "";
      for (const tent of [num, num.length === 12 ? num.slice(0, 4) + "9" + num.slice(4) : num.length === 13 && num[4] === "9" ? num.slice(0, 4) + num.slice(5) : ""].filter(Boolean)) {
        const ex = await waha(`/api/contacts/check-exists?phone=${tent}&session=${SESSAO}`);
        if (ex.ok && ex.j.numberExists !== false) { chatId = String(ex.j.chatId || tent + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"); num = tent; break; }
        if (!ex.ok) throw new Error("WhatsApp desconectado ou servidor fora do ar");
      }
      if (!chatId) throw new Error("número sem WhatsApp (provavelmente fixo)");
      const ja = (await ler("wa_chats", `&id=eq.${encodeURIComponent(chatId)}`))[0];
      if (ja && ja.data.ultimaEm) throw new Error("já existe conversa com este número");
      let cid = f.clienteId || "";
      if (!cid) { cid = "ag_" + uid(); await gravar("clientes", cid, { nome: f.nome, empresa: f.nome, telefone: f.telefone, etapa: "contato", origem: "Agente de prospecção", tags: "agente" + (f.nicho ? ", " + f.nicho : ""), criado: new Date().toISOString() }); }
      let partes = String(f.texto || "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).slice(0, 4);
      if (citaOutra(partes.join(" "), f.nome, nomesFila)) { partes = [textoPadrao(cfgEmp)]; log.push("abertura citava outra empresa, usei o texto padrão: " + f.nome); }
      let em = "";
      for (let i = 0; i < partes.length; i++) { if (i) await dorme(600 + Math.random() * 1400); em = await enviar(chatId, partes[i]); }
      await gravar("wa_chats", chatId, { ...(ja?.data || {}), nome: f.nome, numero: num, clienteId: cid, etiquetas: ["Agente"], naoLidas: 0, ultima: partes[partes.length - 1], ultimaEm: em, ultimaDe: "eu", agente: "ativo", agVisto: em, criado: ja?.data?.criado || em });
      await gravar("ag_fila", it.id, { ...f, status: "enviado", enviadoEm: em, chatId, clienteId: cid });
      est.enviados = (est.enviados || 0) + 1;
      log.push("primeiro contato: " + f.nome); enviou = true; break;
    } catch (e) {
      const msg = String((e as Error).message || e).slice(0, 200);
      if (/desconectado|fora do ar/.test(msg)) { log.push("WhatsApp indisponível"); break; }
      await gravar("ag_fila", it.id, { ...f, status: "erro", erro: msg });
      log.push("pulou " + f.nome + ": " + msg);
    }
  }
  if (!enviou) { est.proximo = new Date(Date.now() + 60000).toISOString(); await gravar("ag_estado", "estado", est); return; }
  const dMin = Math.max(1, Number(cfg.dMin) || 3), dMax = Math.max(dMin, Number(cfg.dMax) || 8);
  est.proximo = new Date(Date.now() + (dMin + Math.random() * (dMax - dMin)) * 60000).toISOString();
  await gravar("ag_estado", "estado", est);
}
// ---------- busca de leads (Google, Maps e Instagram via Gemini com Google Search) ----------
async function geminiBusca(prompt: string) {
  const key = Deno.env.get("GEMINI_API_KEY"); if (!key) throw new Error("GEMINI_API_KEY ausente");
  let erro = "";
  for (const m of (Deno.env.get("GEMINI_BUSCA") || "gemini-flash-latest,gemini-2.5-flash,gemini-3-flash,gemini-flash-lite-latest").split(",").map((x) => x.trim())) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(90000),
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.3, maxOutputTokens: 8192 } }) }).catch((e) => { erro = String(e); return null; });
    if (!r) continue;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { erro = m + ": " + (j.error?.message || String(r.status)); continue; }
    const t = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
    const a = t.indexOf("["), b = t.lastIndexOf("]");
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)) as Record<string, any>[]; } catch { erro = "resposta inválida"; } }
  }
  throw new Error("Busca indisponível: " + erro.slice(0, 120));
}
const soDig = (x: unknown) => String(x || "").replace(/\D/g, "");
const normNome = (x: unknown) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
function telBR(t: unknown) { let d = soDig(String(t || "").split(/[;,/]/)[0]); d = d.replace(/^0+/, ""); if (!d.startsWith("55") && (d.length === 10 || d.length === 11)) d = "55" + d; return d.length >= 12 && d.length <= 13 ? d : ""; }

// ---------- alternativa gratuita: mapa (OpenStreetMap) ----------
const OSM_TAGS: Record<string, string[]> = {
  "Hamburguerias": ['["amenity"="fast_food"]', '["amenity"="restaurant"]["cuisine"~"burger"]'], "Lanchonetes": ['["amenity"="fast_food"]'],
  "Imobiliárias": ['["office"="estate_agent"]'], "Barbearias": ['["shop"="hairdresser"]'], "Docerias e confeitarias": ['["shop"="confectionery"]', '["shop"="pastry"]'],
  "Padarias": ['["shop"="bakery"]'], "Clínicas odontológicas": ['["amenity"="dentist"]', '["healthcare"="dentist"]'], "Clínicas de estética": ['["shop"="beauty"]'],
};
async function buscaMapa(nicho: string, cidade: string, qtd: number) {
  const k = Object.keys(OSM_TAGS).find((x) => normNome(nicho).includes(normNome(x).slice(0, 6)) || normNome(x).includes(normNome(nicho).slice(0, 6)));
  if (!k) return [];
  const cid = cidade.split(",").map((x) => x.trim()).filter(Boolean).pop() || cidade;
  const q = `[out:json][timeout:60];area["name"="${cid.replace(/"/g, "")}"]["boundary"="administrative"]["admin_level"~"^(7|8)$"]->.a;(${OSM_TAGS[k].map((t) => `nwr${t}["name"](area.a);`).join("")});out tags 300;`;
  const pede = (u: string) => fetch(u, { method: "POST", body: new URLSearchParams({ data: q }), headers: { Accept: "application/json", "User-Agent": "CriarAraujoCRM/1.0 (contato@criararaujo.com.br)" }, signal: AbortSignal.timeout(80000) })
    .then(async (x) => { const t = await x.text(); if (!x.ok || !t.trim().startsWith("{")) throw u.split("/")[2] + " " + x.status + " " + t.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 80); return JSON.parse(t); });
  const r = await Promise.any(["https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"].map(pede))
    .catch((e) => { throw new Error("mapa indisponível (" + String(e?.errors?.join?.(" | ") || e) + ")"); }) as { elements?: any[] };
  const L = (r.elements || []).map((e: any) => e.tags || {}).filter((t: any) => t.name && (t.phone || t["contact:phone"] || t["contact:whatsapp"] || t["contact:mobile"] || t.mobile))
    .map((t: any) => ({ nome: t.name, telefone: t["contact:whatsapp"] || t["contact:mobile"] || t.mobile || t.phone || t["contact:phone"], instagram: t["contact:instagram"] || "", site: t.website || t["contact:website"] || "", bairro: t["addr:suburb"] || "", observacao: (t.website || t["contact:website"]) ? "" : "sem site no mapa" }));
  const REDES = /habib|mc ?donald|burger king|subway|bob'?s|giraffas|outback|madero|spoleto|china in box|domino|pizza hut|kfc|popeyes|starbucks|cacau show|kopenhagen|ofner|jeronimo|ragazzo|vivenda do camar|the black beef|abbraccio|coco bambu|rei do mate|casa do p[ãa]o de queijo|bauducco|sodi[eé]|o botic[áa]rio|sorridents|odontocompany|oral sin|espa[çc]olaser|botox ?club|remax|lopes|quinto ?andar|loft\b/i;
  for (let i = L.length - 1; i >= 0; i--) if (REDES.test(String(L[i].nome))) L.splice(i, 1);
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  return L.slice(0, qtd * 2);
}
async function buscarLeads(cfgRow: Record<string, any>, nicho: string, cidade: string, qtd: number, soGoogle = false) {
  const cfg = cfgRow.agente || {}, emp = cfgRow.empresa || {};
  const quem = String(emp.rep || "Kauan").split(" ")[0], marca = emp.razao || "Criar Araújo";
  const ref = cfgRow.modelos?.[nicho]?.pros || "";
  const prompt = `Pesquise no Google, no Google Maps e no Instagram empresas REAIS e em funcionamento do nicho "${nicho}" em ${cidade}. Quero ${qtd} empresas pequenas ou médias (evite grandes redes e franquias).
Para cada uma, traga somente dados que você encontrou na pesquisa: nome, telefone (prefira celular/WhatsApp com DDD), Instagram (@), site, bairro, nota no Google e uma observação curta sobre a presença digital (ex.: "sem site", "Instagram parado desde 2024", "poucas avaliações", "anúncios fracos"). NUNCA invente telefone: se não achar, deixe vazio.
Escreva também a "mensagem": primeira mensagem de WhatsApp de ${quem}, da ${marca} (tráfego pago, social media, audiovisual, sites), para essa empresa. Tom humano, simpático, curto, sem cara de vendedor e sem preço; cite algo específico que você viu sobre ESSA empresa e chame-a só pelo próprio nome (NUNCA cite o nome de outra empresa, nem de outra da lista); termine com uma pergunta leve. Separe em 2 ou 3 mensagens curtas com uma linha em branco entre elas. Use {nome} onde iria o nome do contato se não souber.${ref ? `\nUse este modelo como referência de estilo:\n${ref}` : ""}
Responda SÓ com um array JSON: [{"nome":"","telefone":"","instagram":"","site":"","bairro":"","nota":"","observacao":"","mensagem":""}]`;
  let L: Record<string, any>[] = [];
  try { L = await geminiBusca(prompt); } catch (e) {
    if (soGoogle) throw e;
    L = await buscaMapa(nicho, cidade, qtd);
    if (!L.length) throw new Error("Nada com telefone no mapa para esse nicho/cidade.");
    try {
      const msgs = await gemini(`Você escreve primeiras mensagens de WhatsApp de ${quem}, da ${marca} (tráfego pago, social media, audiovisual, sites). Tom humano, simpático, curto, sem cara de vendedor e sem preço; termine com uma pergunta leve; 2 ou 3 mensagens curtas separadas por linha em branco. Cada mensagem é para UMA empresa: se citar nome, cite só o dela; NUNCA cite outra empresa da lista. Você não viu o perfil delas: não diga "vi o perfil", "achei irado o perfil" nem invente detalhes. Responda JSON {"msgs":[{"n":1,"empresa":"nome exato","texto":"..."}]}, um item por empresa, com o número da lista.`, `Nicho: ${nicho}. Cidade: ${cidade}.${ref ? "\nModelo de estilo:\n" + ref : ""}\nEmpresas:\n` + L.map((l, i) => `${i + 1}. ${l.nome}${l.observacao ? " (" + l.observacao + ")" : ""}${l.instagram ? " Instagram " + l.instagram : ""}`).join("\n"), 8192);
      // casa cada texto pela posição informada E pelo nome da empresa (antes ia pela ordem e, se a IA pulava uma, todas as seguintes saíam trocadas)
      for (const m of (msgs.msgs || []) as any[]) { const l = L[Number(m?.n) - 1]; if (l && m?.texto && normNome(m.empresa || l.nome) === normNome(l.nome)) l.mensagem = String(m.texto); }
    } catch { /* usa a mensagem padrão */ }
  }
  const [cli, chats, fila] = await Promise.all([ler("clientes"), ler("wa_chats"), ler("ag_fila")]);
  const telVisto = new Set<string>(), nomeVisto = new Set<string>();
  for (const r of [...cli, ...fila]) { const t = telBR(r.data.telefone); if (t) telVisto.add(t.slice(-8)); nomeVisto.add(normNome(r.data.nome)); }
  for (const r of chats) { telVisto.add(soDig(r.id.split("@")[0]).slice(-8)); }
  const novos: string[] = [];
  const nomesLote = [...L.map((l) => String(l.nome || "")), ...fila.map((f) => String(f.data.nome || "")), ...cli.map((x) => String(x.data.nome || ""))];
  for (const l of L) if (l.mensagem && citaOutra(String(l.mensagem), String(l.nome), nomesLote)) l.mensagem = ""; // texto cita outra empresa: usa o padrão
  const cel = (t: unknown) => { const d = telBR(t); return d.length === 13 && d[4] === "9"; };
  L.sort((a, b) => Number(cel(b.telefone)) - Number(cel(a.telefone)));
  for (const l of L.slice(0, qtd * 2)) {
    const tel = telBR(l.telefone), nn = normNome(l.nome);
    if (!tel || !nn || telVisto.has(tel.slice(-8)) || nomeVisto.has(nn)) continue;
    telVisto.add(tel.slice(-8)); nomeVisto.add(nn);
    const nome = String(l.nome).slice(0, 120);
    const texto = String(l.mensagem || "").replace(/\{nome\}/g, nome).trim() || `Oi! Tudo bem? Sou o ${quem}, da ${marca}. Vi o trabalho de vocês e tive umas ideias pro digital, posso te mandar?`;
    const obs = [l.observacao, l.instagram && "Instagram: " + l.instagram, l.site && "Site: " + l.site, l.bairro && "Bairro: " + l.bairro, l.nota && "Nota Google: " + l.nota].filter(Boolean).join(" · ").slice(0, 600);
    await gravar("ag_fila", "f_" + uid(), { nome, telefone: tel, nicho, cidade, instagram: String(l.instagram || ""), site: String(l.site || ""), obs, texto, origem: "Busca IA (Google/Maps/Instagram)", status: cfg.modo === "auto" ? "pronto" : "aprovar", criado: new Date().toISOString() });
    novos.push(nome);
    if (novos.length >= qtd) break;
  }
  return novos;
}
async function buscaAutomatica(cfgRow: Record<string, any>, log: string[]) {
  const cfg = cfgRow.agente || {};
  if (!cfg.autoBusca) return;
  const nichos = String(cfg.nichos || "Hamburguerias, Barbearias, Clínicas de estética, Clínicas odontológicas, Imobiliárias, Docerias e confeitarias, Padarias, Lanchonetes").split(",").map((x) => x.trim()).filter(Boolean), cidades = String(cfg.cidades || "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!nichos.length || !cidades.length) return;
  const pend = (await ler("ag_fila")).filter((f) => f.data.status === "pronto" || f.data.status === "aprovar").length;
  if (pend >= Math.max(1, Number(cfg.minFila) || 10)) return;
  const est = (await ler("ag_estado", "&id=eq.busca"))[0]?.data || {};
  if (est.ultima && Date.now() - new Date(est.ultima).getTime() < 55 * 60000) return;
  const i = Number(est.idx) || 0, n = nichos[i % nichos.length], c = cidades[Math.floor(i / nichos.length) % cidades.length];
  await gravar("ag_estado", "busca", { ultima: new Date().toISOString(), idx: i + 1 });
  try { const nv = await buscarLeads(cfgRow, n, c, 10); log.push(`busca ${n} em ${c}: ${nv.length} novos`); } catch (e) { log.push("busca falhou: " + (e as Error).message); }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const seg = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
    let ok = seg.length >= 32 && req.headers.get("x-agente") === seg;
    if (!ok) {
      const u = await fetch(`${SB}/auth/v1/user`, { headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" } });
      ok = u.ok && (await u.json()).id === DONO;
    }
    if (!ok) return json({ error: "Não autorizado." }, 401);
    try { CEREBRO = await cerebroTxt(); } catch { CEREBRO = ""; }
    const cfgRow = (await ler("config"))[0]?.data || {};
    const cfg = cfgRow.agente || {}, emp = cfgRow.empresa || {};
    const log: string[] = [];
    const corpo = await req.json().catch(() => ({}));
    if (corpo.acao === "diag") { try { const L = await buscaMapa(String(corpo.nicho || "Barbearias"), String(corpo.cidade || "Campinas"), 3); return json({ ok: true, n: L.length, ex: L.slice(0, 2) }); } catch (e) { return json({ ok: false, erro: String((e as Error).message) }); } }
    if (corpo.acao === "metricas") {
      const [fila, chats, msgsR] = await Promise.all([ler("ag_fila"), ler("wa_chats"), fetch(`${SB}/rest/v1/registros?select=data&user_id=eq.${DONO}&col=eq.wa_msgs&limit=20000`, { headers: H }).then((r) => r.ok ? r.json() : [])]);
      const chatPor: Record<string, any> = {}; for (const c of chats) chatPor[c.id] = c.data;
      const msgs: Record<string, { em: string; texto: string }[]> = {};
      for (const r of msgsR as any[]) { const m = r.data; if (!m || m.de === "eu" || !m.chatId) continue; (msgs[m.chatId] = msgs[m.chatId] || []).push({ em: String(m.em || ""), texto: String(m.texto || "") }); }
      const AUTO = /(bem[- ]?vind|card[aá]pio|menu|fa[çc]a seu pedido|hor[aá]rio de (atendimento|funcionamento)|em breve (retorn|respond)|mensagem autom|whatsmenu|link (de|para) pedido|agradecemos (o|seu) contato)/i;
      const leads = fila.filter((f) => f.data.status === "enviado" || f.data.status === "erro").map((f) => {
        const d = f.data, c = d.chatId ? chatPor[d.chatId] || {} : {}, et: string[] = c.etiquetas || [];
        const resp = (msgs[d.chatId] || []).filter((m) => m.em > String(d.enviadoEm || "")).sort((a, b) => a.em.localeCompare(b.em));
        const humanas = resp.filter((m) => !AUTO.test(m.texto));
        const min = humanas[0] ? Math.round((new Date(humanas[0].em).getTime() - new Date(d.enviadoEm).getTime()) / 60000) : null;
        const etapa = d.status === "erro" ? "erro" : et.includes("Agendado pelo agente") || c.agente === "agendado" ? "reuniao" : et.includes("Sem interesse") || c.agente === "parado" ? "sem_interesse" : et.includes("Precisa de você") || c.agente === "humano" ? "precisa_voce" : humanas.length ? "conversando" : resp.length ? "so_robo" : "sem_resposta";
        return { nome: d.nome || "", nicho: String(d.nicho || "Sem nicho"), cidade: String(d.cidade || ""), enviadoEm: d.enviadoEm || d.criado || "", respondeu: humanas.length > 0, auto: resp.length > 0 && !humanas.length, reuniao: etapa === "reuniao", etapa, minResposta: min, chatId: d.chatId || "", resumo: c.agResumo || "" };
      });
      return json({ ok: true, leads, fila: { pronto: fila.filter((f) => f.data.status === "pronto").length, aprovar: fila.filter((f) => f.data.status === "aprovar").length } });
    }
    if (corpo.acao === "buscar") {
      const nicho = String(corpo.nicho || "").slice(0, 80), cidade = String(corpo.cidade || "").slice(0, 80);
      if (!nicho || !cidade) return json({ error: "Informe nicho e cidade." }, 400);
      const novos = await buscarLeads(cfgRow, nicho, cidade, Math.max(1, Math.min(20, Number(corpo.qtd) || 10)), !!corpo.soGoogle);
      return json({ ok: true, novos });
    }
    // resposta para o Direct do Instagram (chamada pela função instagram)
    if (corpo.acao === "igResposta") {
      const emp = (await ler("config"))[0]?.data?.empresa || {}; const hist = Array.isArray(corpo.historico) ? corpo.historico.slice(-12) : [];
      const sys = `Você é o atendente virtual da ${emp.razao || "Criar Araújo"} (agência de marketing em Campinas/SP do ${String(emp.rep || "Kauan").split(" ")[0]}) respondendo o Direct do Instagram.
Serviços: tráfego pago, social media, captação e edição de vídeo, fotografia, criação de sites e sistemas, identidade visual.
${cfg.sobre ? "Sobre a empresa: " + cfg.sobre : ""}
${CEREBRO ? "CÉREBRO DO NEGÓCIO:\n" + CEREBRO : ""}
REGRAS: escreva como gente, curto (1 a 3 frases), simpático, sem parecer robô, sem listas. Responda o que a pessoa perguntou. Não invente preços: se perguntarem valor, diga que depende do que ela precisa e peça o WhatsApp para o ${String(emp.rep || "Kauan").split(" ")[0]} mandar uma proposta. Se a pessoa quiser conversar/fechar/marcar, peça o número de WhatsApp. Se for mensagem pessoal, elogio, figurinha ou algo que não é sobre serviço, responda de forma leve e curta. Se pedir para falar com humano, ou reclamar, ou o assunto for delicado, marque humano=true.
Responda SÓ em JSON: {"texto":"...","humano":false}`;
      const conv = hist.map((m: any) => `${m.de === "eu" ? "Nós" : "Cliente"}: ${String(m.texto || "").slice(0, 500)}`).join("\n");
      try { const r = await gemini(sys, `Conversa no Direct${corpo.nome ? " com " + corpo.nome : ""}:\n${conv}\n\nEscreva a próxima resposta.`, 400, MODELOS_CONVERSA); return json({ ok: true, texto: humanizar(String(r.texto || "")).slice(0, 900), humano: !!r.humano }); }
      catch (e) { return json({ error: (e as Error).message }, 500); }
    }
    if (!cfg.ativo) return json({ ok: true, log: ["agente desligado"] });
    const J = janelaAgente(cfg);
    if (!corpo.acao) try { const ss = await garantirSessao(log); if (ss !== "WORKING") { await gravar("ag_estado", "ultimo", { em: new Date().toISOString(), log: ["WhatsApp desconectado (" + ss + "): reconecte em WhatsApp → Conectar"] }); return json({ ok: true, log: ["whatsapp " + ss] }); } } catch (e) { console.error("sessão", (e as Error).message); }
    try { await limparMidiaAntiga(); } catch (e) { console.error("limpeza mídia", (e as Error).message); }
    if (!corpo.acao) try { await varrerAno(log); } catch (e) { log.push("ano: " + (e as Error).message); }
    if (corpo.acao === "testeImagem") { await avisarDono("🧪 Teste do disparo: a imagem da lista vai chegar logo abaixo."); const cfgRow2 = (await ler("config"))[0]?.data || {}; let n = String(cfgRow2.zap?.numero || "").replace(/\D/g, ""); if (!n.startsWith("55")) n = "55" + n; const ex = await waha(`/api/contacts/check-exists?phone=${n}&session=${SESSAO}`); const cid = String(ex.j.chatId || n + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"); try { await enviarImagem(cid, String(corpo.url), String(corpo.legenda || "")); return json({ ok: true }); } catch (e) { return json({ ok: false, erro: String((e as Error).message) }); } }
    if (!J.dentro) {
      // listas de disparo têm janela própria (ex.: fim de semana 08–12)
      try { await dispararListas(cfg, log, emp); } catch (e) { log.push("listas: " + (e as Error).message); }
      try { await abAvaliar(log); } catch (e) { log.push("a/b: " + (e as Error).message); }
      await gravar("ag_estado", "ultimo", { em: new Date().toISOString(), log: [...log, "fora do horário de conversa (" + J.ini + "–" + J.fim + (J.util ? ", dias úteis" : ", fim de semana") + ")"].slice(0, 6) }); return json({ ok: true, log: ["fora do horário", ...log] });
    }
    const agenda = (await ler("agenda")).filter((e) => e.data && e.data.data);
    if (corpo.acao === "anoCorrigir" && corpo.chatId) {
      const ch = (await ler("wa_chats", `&id=eq.${encodeURIComponent(String(corpo.chatId))}`))[0]; if (!ch) return json({ error: "chat não encontrado" }, 404);
      const quando = String(corpo.quando || `em ${anoAlvo()}`); const partes = [String(corpo.texto || `Combinado, obrigado pelo retorno! Te retorno ${quando} então 🙏`), ...boasFestas()];
      let em = ch.data.ultimaEm; for (let i = 0; i < partes.length; i++) { if (i) await dorme(900); em = await enviar(ch.id, partes[i]); }
      const novo: Record<string, any> = { ...ch.data, agFu: 0, agFuBase: "", agVisto: em, agResumo: `Pediu para conversar ${quando}`, agRasc: false, ultima: partes[1], ultimaEm: em, ultimaDe: "eu", naoLidas: 0, etiquetas: (ch.data.etiquetas || []).filter((x: string) => x !== "Precisa de você") };
      await finalizar("ano", undefined, cfg, novo, ch.id); await gravar("wa_chats", ch.id, novo); return json({ ok: true, partes });
    }
    if (corpo.acao === "simularFu" && corpo.chatId) { const ch = (await ler("wa_chats", `&id=eq.${encodeURIComponent(String(corpo.chatId))}`))[0]; if (!ch) return json({ error: "chat não encontrado" }, 404); return json(await gerarFU(cfg, emp, ch, Math.max(0, Math.min(2, Number(corpo.etapa) || 0)))); }
    if (corpo.acao === "simular" && corpo.chatId) { const ch = (await ler("wa_chats", `&id=eq.${encodeURIComponent(String(corpo.chatId))}`))[0]; if (!ch) return json({ error: "chat não encontrado" }, 404); return json(await responder(cfg, emp, ch, agenda, log, corpo.ate ? String(corpo.ate) : true)); }
    // Resposta imediata: acionada pelo webhook assim que o lead escreve (espera ~25s para juntar mensagens seguidas)
    if (corpo.acao === "responder" && corpo.chatId) {
      const id = String(corpo.chatId);
      const pega = async () => (await ler("wa_chats", `&id=eq.${encodeURIComponent(id)}`))[0];
      let ch = await pega();
      if (!ch || ch.data.agente !== "ativo" || ch.data.agRasc) return json({ ok: true, log: ["ignorado"] });
      const falta = 25000 - (Date.now() - new Date(ch.data.ultimaEm).getTime());
      if (falta > 0) await dorme(Math.min(falta, 30000));
      const antes = ch.data.ultimaEm; ch = await pega();
      if (!ch || ch.data.ultimaEm !== antes || ch.data.ultimaDe !== "contato" || String(ch.data.ultimaEm || "") <= String(ch.data.agVisto || "")) return json({ ok: true, log: ["outra mensagem chegou ou já respondido"] });
      await gravar("wa_chats", id, { ...ch.data, agVisto: ch.data.ultimaEm }); // trava contra resposta duplicada pelo agendador
      try { await responder(cfg, emp, ch, agenda, log); } catch (e) { log.push("falha " + id + ": " + (e as Error).message); }
      await gravar("ag_estado", "ultimo", { em: new Date().toISOString(), log: log.slice(0, 6) });
      return json({ ok: true, log });
    }
    const chats = (await ler("wa_chats", "&data->>agente=eq.ativo")).filter((c) => c.data.ultimaDe === "contato" && String(c.data.ultimaEm || "") > String(c.data.agVisto || "") && !c.data.agRasc && Date.now() - new Date(c.data.ultimaEm).getTime() > 75000);
    for (const ch of chats.slice(0, 3)) { try { await responder(cfg, emp, ch, agenda, log); } catch (e) { log.push("falha " + ch.id + ": " + (e as Error).message); } }
    try { await dispararListas(cfg, log, emp); } catch (e) { log.push("listas: " + (e as Error).message); }
    try { await abAvaliar(log); } catch (e) { log.push("a/b: " + (e as Error).message); }
    if (J.util) {
      await primeiroContato(cfg, log, emp);
      try { await followUps(cfg, emp, log); } catch (e) { log.push("follow-up: " + (e as Error).message); }
      try { await reativar(cfg, log); } catch (e) { log.push("reativação: " + (e as Error).message); }
      try { await varrerBloqueios(log); } catch (e) { log.push("bloqueio: " + (e as Error).message); }
      await buscaAutomatica(cfgRow, log);
    }
    await gravar("ag_estado", "ultimo", { em: new Date().toISOString(), log: log.slice(0, 6) });
    return json({ ok: true, log });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
