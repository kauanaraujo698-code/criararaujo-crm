// Edge Function "whatsapp-webhook" – recebe as mensagens do WAHA e grava no CRM.
// Publique com "Verify JWT" DESLIGADO: a segurança é feita pelo cabeçalho X-CRM-Token (HMAC com WAHA_API_KEY).
const SB = Deno.env.get("SUPABASE_URL")!;
function chaveServidor(): string {
  try {
    const novas = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const v = Object.values(novas).find((x) => typeof x === "string" && x);
    if (v) return v as string;
  } catch { /* usa a chave antiga */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
const SR = chaveServidor();
// Chaves novas (sb_secret_...) vão só no apikey; as antigas (JWT) também no Authorization.
const H: Record<string, string> = SR.startsWith("sb_") ? { apikey: SR, "Content-Type": "application/json" } : { apikey: SR, Authorization: "Bearer " + SR, "Content-Type": "application/json" };
async function hmac(chave: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// baixa a mídia do WAHA e guarda no Storage (bucket wa-midia, pasta do usuário) para mostrar no CRM
function tipoMidia(p: Record<string, any>, texto: string): string {
  const d = p._data || {}; let m = d.message || d.Message || {};
  if (m.ephemeralMessage?.message) m = m.ephemeralMessage.message; if (m.viewOnceMessage?.message) m = m.viewOnceMessage.message;
  const mime = String(p.media?.mimetype || "");
  if (m.stickerMessage || texto === "[figurinha]" || mime === "image/webp") return "figurinha";
  if (m.audioMessage || mime.startsWith("audio/") || texto.startsWith("🎤")) return "audio";
  if (m.imageMessage || mime.startsWith("image/")) return "imagem";
  if (m.videoMessage || mime.startsWith("video/")) return "video";
  return "documento";
}
async function guardarMidia(user: string, chatId: string, idMsg: string, p: Record<string, any>, texto: string) {
  const url = p.media?.url; if (!url) return null;
  try {
    const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, "");
    const u = /^https?:/.test(url) ? url.replace(/^https?:\/\/[^/]+/, base || "$&") : base + url;
    const r = await fetch(u, { headers: { "X-Api-Key": Deno.env.get("WAHA_API_KEY") || "" }, signal: AbortSignal.timeout(25000) });
    if (!r.ok) return null;
    const buf = new Uint8Array(await r.arrayBuffer()); if (!buf.length || buf.length > 16e6) return null;
    const mime = String(p.media?.mimetype || r.headers.get("content-type") || "application/octet-stream").split(";")[0];
    const tipo = tipoMidia(p, texto);
    const nomeOrig = String(p.media?.filename || p._data?.message?.documentMessage?.fileName || "");
    const ext = (nomeOrig.match(/\.([a-z0-9]{2,5})$/i) || [])[1] || (mime.split("/")[1] || "bin").replace("jpeg", "jpg").replace(/[^a-z0-9].*$/, "");
    const path = `${user}/${chatId.replace(/[^0-9a-z._-]/gi, "_")}/${idMsg.replace(/[^0-9a-zA-Z_-]/g, "").slice(-40)}.${ext}`;
    const up = await fetch(`${SB}/storage/v1/object/wa-midia/${path.split("/").map(encodeURIComponent).join("/")}`, { method: "POST", headers: { ...H, "Content-Type": mime, "x-upsert": "true" }, body: buf });
    if (!up.ok) { console.error("upload mídia", up.status, await up.text()); return null; }
    return { path, mime, tipo, nome: nomeOrig, tam: buf.length };
  } catch (e) { console.error("mídia", (e as Error).message); return null; }
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function ler(user: string, col: string, id?: string) {
  const q = `${SB}/rest/v1/registros?select=id,data&user_id=eq.${user}&col=eq.${col}` + (id ? `&id=eq.${encodeURIComponent(id)}` : "");
  const r = await fetch(q, { headers: H });
  if (!r.ok) console.error("ler", col, r.status, await r.clone().text());
  return r.ok ? (await r.json()) as { id: string; data: Record<string, unknown> }[] : [];
}
async function gravar(user: string, col: string, id: string, data: unknown, ignorar = false) {
  const r = await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, {
    method: "POST",
    headers: { ...H, Prefer: ignorar ? "resolution=ignore-duplicates,return=minimal" : "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: user, col, id, data, atualizado: new Date().toISOString() }),
  });
  if (!r.ok) {
    const t = await r.text();
    console.error("gravar", col, r.status, t);
    throw new Error("Falha ao gravar " + col + ": " + r.status + " " + t.slice(0, 200));
  }
}
function textoDe(p: Record<string, any>): string {
  if (p.body) return String(p.body);
  const d = p._data || {};
  let m = d.message || d.Message || {};
  if (m.ephemeralMessage?.message) m = m.ephemeralMessage.message;
  if (m.viewOnceMessage?.message) m = m.viewOnceMessage.message;
  const t = m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || m.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedDisplayText || m.listResponseMessage?.title || m.templateButtonReplyMessage?.selectedDisplayText || m.editedMessage?.message?.protocolMessage?.editedMessage?.conversation;
  if (t) return String(t);
  if (m.reactionMessage || m.protocolMessage || m.senderKeyDistributionMessage || m.messageContextInfo && Object.keys(m).length === 1) return "";
  if (m.audioMessage) return "[áudio]";
  if (m.imageMessage) return "[imagem]";
  if (m.videoMessage) return "[vídeo]";
  if (m.stickerMessage) return "[figurinha]";
  if (m.documentMessage) return "[documento]";
  if (m.locationMessage) return "[localização]";
  const cards = [m.contactMessage, ...((m.contactsArrayMessage?.contacts) || [])].filter(Boolean).map((c: any) => String(c.vcard || "")).concat((p.vCards || []).map((v: unknown) => String(v)));
  if (cards.length || m.contactMessage) {
    const itens = cards.map((v) => { const nome = (v.match(/\nFN:([^\n\r]+)/) || [])[1] || ""; const tel = (v.match(/waid=(\d+)/) || [])[1] || ((v.match(/TEL[^:]*:([+\d\s().-]+)/) || [])[1] || "").replace(/\D/g, ""); return [nome.trim(), tel].filter(Boolean).join(" – "); }).filter(Boolean);
    return "[contato] " + (itens.join("; ") || "cartão de contato");
  }
  return p.hasMedia ? "[mídia]" : "";
}
// Áudio recebido → texto (Gemini). Precisa do arquivo de mídia que o WAHA disponibiliza em payload.media.url.
async function transcrever(p: Record<string, any>): Promise<string> {
  const url = p.media?.url, key = Deno.env.get("GEMINI_API_KEY");
  if (!url || !key) return "";
  const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, "");
  const u = /^https?:/.test(url) ? url.replace(/^https?:\/\/[^/]+/, base || "$&") : base + url;
  const r = await fetch(u, { headers: { "X-Api-Key": Deno.env.get("WAHA_API_KEY") || "" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) return "";
  const buf = new Uint8Array(await r.arrayBuffer()); if (buf.length > 15e6) return "";
  let bin = ""; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode(...buf.subarray(i, i + 32768));
  const mime = String(p.media?.mimetype || "audio/ogg").split(";")[0];
  for (const m of (Deno.env.get("GEMINI_MODEL") || "gemini-flash-lite-latest,gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map((x) => x.trim())) {
    const g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: btoa(bin) } }, { text: "Transcreva este áudio em português exatamente como foi falado, sem comentários. Se não houver fala, responda apenas: (sem fala)" }] }], generationConfig: { temperature: 0 } }) }).catch(() => null);
    if (!g || !g.ok) continue;
    const j = await g.json().catch(() => ({}));
    const t = (j.candidates?.[0]?.content?.parts || []).map((x: any) => x.text || "").join("").trim();
    if (t) return "🎤 " + t;
  }
  return "";
}
// respostas automáticas (robô do lead) não contam como resposta para o ciclo de follow-up
const AUTO_RE = /(bem[- ]?vind|card[aá]pio|\bmenu\b|fa[çc]a seu pedido|hor[aá]rios? de (atendimento|funcionamento)|em breve (retorn|respond)|mensagem autom|whatsmenu|cardapioweb|link (de|para) pedido|agradece(mos)? (o |seu )?contato|agende seu hor[aá]rio|selecione uma op[çc][aã]o|op[çc][aã]o inv[aá]lida|digite o n[uú]mero|n[aã]o estamos dispon[ií]veis|assistente virtual|atendimento autom|recebemos sua mensagem|responda com o n[uú]mero|escolha uma op|\b[0-9]\uFE0F?\u20E3|novo contato \*?clica)/i;
Deno.serve(async (req) => {
  const ok = () => new Response("ok");
  try {
    const user = new URL(req.url).searchParams.get("u") || "";
    if (!/^[0-9a-f-]{36}$/.test(user)) return new Response("usuário inválido", { status: 400 });
    const key = Deno.env.get("WAHA_API_KEY") || "";
    if (!key || req.headers.get("x-crm-token") !== await hmac(key, "crm-webhook:" + user)) return new Response("não autorizado", { status: 401 });
    const ev = await req.json();
    if (ev.event === "session.status") { await gravar(user, "wa_status", "atual", { status: ev.payload?.status, me: ev.me || null, em: new Date().toISOString() }); return ok(); }
    if (ev.event !== "message.any" && ev.event !== "message") return ok();
    const p = ev.payload || {};
    const d0 = p._data || {};
    let chatId: string = String((p.fromMe ? (p.to || d0.key?.remoteJid || d0.Info?.Chat) : p.from) || "").replace(/@s\.whatsapp\.net$/, "@c.us");
    if (!chatId || /@g\.us$|@newsletter$|broadcast/.test(chatId)) return ok();
    const fromMe = !!p.fromMe;
    const d = p._data || {};
    const nomeContato: string = fromMe ? "" : (d.notifyName || d.pushName || d.PushName || p.notifyName || "");
    const numero = chatId.endsWith("@c.us") ? chatId.split("@")[0] : (String(d.key?.remoteJidAlt || d.Info?.SenderAlt || d.Info?.RecipientAlt || "").split("@")[0].replace(/\D/g, "") || "");
    // O WhatsApp às vezes identifica o contato por um código (@lid). Junta tudo na conversa do número (@c.us) para não dividir o histórico.
    if (chatId.endsWith("@lid") && numero.length >= 10) {
      const r = await fetch(`${SB}/rest/v1/registros?select=id&user_id=eq.${user}&col=eq.wa_chats&id=like.*${numero.slice(-8)}@c.us&limit=1`, { headers: H });
      const achou = r.ok ? ((await r.json()) as { id: string }[])[0]?.id : "";
      chatId = achou || numero + "@c.us";
    }
    let texto: string = textoDe(p);
    if (!fromMe && texto === "[áudio]") texto = await transcrever(p).catch((e) => { console.error("transcrição", e); return ""; }) || texto;
    if (!texto) return ok(); // reações, edições e avisos do sistema
    const em = new Date((Number(p.timestamp) || Date.now() / 1000) * 1000).toISOString();
    let repetida = false;
    if (fromMe && texto) await new Promise((r) => setTimeout(r, 4000)); // dá tempo do CRM/agente registrar a própria mensagem
    if (fromMe && texto) {
      // Mensagem enviada pelo CRM já foi registrada por ele: não duplica.
      const q = `${SB}/rest/v1/registros?select=id&user_id=eq.${user}&col=eq.wa_msgs&data->>chatId=eq.${encodeURIComponent(chatId)}&data->>de=eq.eu&data->>texto=eq.${encodeURIComponent(texto)}&data->>em=gte.${encodeURIComponent(new Date(Date.now() - 120000).toISOString())}&limit=1`;
      const r = await fetch(q, { headers: H });
      repetida = r.ok && ((await r.json()) as unknown[]).length > 0;
    }
    const chave0 = String(p.id || "").split("_").pop() || "";
    if (fromMe && !repetida && chave0.length >= 8) {
      const r2 = await fetch(`${SB}/rest/v1/registros?select=id&user_id=eq.${user}&col=eq.wa_msgs&id=like.*${encodeURIComponent(chave0)}&limit=1`, { headers: H });
      repetida = r2.ok && ((await r2.json()) as unknown[]).length > 0;
    }
    const manual = fromMe && !repetida; // você escreveu direto do celular
    // id padronizado (mesma chave usada pelo CRM/agente ao enviar): evita a mesma mensagem duas vezes quando o eco vem com @lid
    const chave = String(p.id || "").split("_").pop() || "";
    const idMsg = chave && chave.length >= 8 ? `${fromMe ? "true" : "false"}_${chatId}_${chave}` : String(p.id || uid());
    const midia = !repetida && p.hasMedia ? await guardarMidia(user, chatId, idMsg, p, texto) : null;
    const rt = p.replyTo || p._data?.message?.extendedTextMessage?.contextInfo || null;
    const cita = rt && (rt.body || rt.quotedMessage) ? { id: String(rt.id || rt.stanzaId || ""), texto: String(rt.body || rt.quotedMessage?.conversation || rt.quotedMessage?.extendedTextMessage?.text || "[mídia]").slice(0, 200) } : null;
    if (!repetida) await gravar(user, "wa_msgs", idMsg, { chatId, de: fromMe ? "eu" : "contato", texto, em, midia: midia || !!p.hasMedia, ...(cita ? { cita } : {}) }, true);
    const atual = (await ler(user, "wa_chats", chatId))[0]?.data;
    const chat: Record<string, unknown> = atual ? { ...atual } : { chatId, nome: nomeContato || numero || chatId, numero, etiquetas: [], naoLidas: 0, criado: em };
    if (nomeContato && (!atual || !atual.nomeEditado)) chat.nome = nomeContato;
    if (numero && !chat.numero) chat.numero = numero;
    chat.ultima = texto; chat.ultimaEm = em; chat.ultimaDe = fromMe ? "eu" : "contato";
    chat.naoLidas = fromMe ? 0 : (Number(chat.naoLidas) || 0) + 1;
    if (!fromMe && !AUTO_RE.test(String(texto || ""))) { chat.agFu = 0; chat.agFuBase = ""; chat.agFuEm = ""; } // lead respondeu de verdade (não robô): zera o ciclo de follow-ups
    // você assumiu a conversa pelo celular: o agente para de responder e de fazer follow-up nesse contato
    if (manual && atual && ["ativo", "humano"].includes(String(atual.agente || ""))) {
      chat.agente = "pausado"; chat.agManual = em; chat.agFu = 3;
      chat.etiquetas = [...new Set([...((chat.etiquetas as string[]) || []), "Você assumiu"])];
    }
    if (!atual && numero) {
      // Só vincula a um cliente que JÁ existe com o mesmo telefone. Nunca cria cliente nem cartão sozinho.
      const fim = String(numero).slice(-8);
      const cliente = (await ler(user, "clientes")).find((c) => String(c.data.telefone || "").replace(/\D/g, "").endsWith(fim));
      if (cliente) chat.clienteId = cliente.id;
    }
    // Mensagem do WhatsApp pessoal do dono para o número do CRM → assistente responde com dados do CRM.
    let assistente = false;
    if (!fromMe && numero) {
      const cfg = (await ler(user, "config"))[0]?.data as Record<string, any> | undefined;
      const z = cfg?.zap;
      if (z?.assistente && String(z.numero || "").replace(/\D/g, "").slice(-8) === String(numero).slice(-8)) {
        assistente = true; chat.naoLidas = 0; chat.etiquetas = [...new Set([...((chat.etiquetas as string[]) || []), "Assistente"])];
      }
    }
    await gravar(user, "wa_chats", chatId, chat);
    // Lead conversando com o agente IA → aciona a resposta na hora (sem esperar o agendador de 3 min)
    if (!fromMe && !assistente && chat.agente === "ativo") {
      const tok = (await ler(user, "ag_cron", "token"))[0]?.data?.token;
      if (tok) {
        const t2 = fetch(`${SB}/functions/v1/agente`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": String(tok) }, body: JSON.stringify({ acao: "responder", chatId }), signal: AbortSignal.timeout(140000) }).catch((e) => console.error("agente", e));
        const ER = (globalThis as any).EdgeRuntime;
        if (ER?.waitUntil) ER.waitUntil(t2);
      }
    }
    if (assistente) {
      const tok = (await ler(user, "ag_cron", "token"))[0]?.data?.token;
      if (tok) {
        const tarefa = fetch(`${SB}/functions/v1/avisos`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": String(tok) }, body: JSON.stringify({ acao: "perguntar", texto, audio: midia && typeof midia === "object" && (midia as any).tipo === "audio" ? (midia as any).path : "", mime: midia && typeof midia === "object" ? (midia as any).mime : "" }), signal: AbortSignal.timeout(90000) }).catch((e) => console.error("assistente", e));
        const ER = (globalThis as any).EdgeRuntime;
        if (ER?.waitUntil) ER.waitUntil(tarefa); else await tarefa;
      }
    }
    return ok();
  } catch (e) {
    console.error("webhook", e);
    return new Response(String((e as Error)?.message || e), { status: 500 });
  }
});
