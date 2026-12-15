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
  if (m.contactMessage) return "[contato]";
  return p.hasMedia ? "[mídia]" : "";
}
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
    const chatId: string = String((p.fromMe ? (p.to || d0.key?.remoteJid || d0.Info?.Chat) : p.from) || "").replace(/@s\.whatsapp\.net$/, "@c.us");
    if (!chatId || /@g\.us$|@newsletter$|broadcast/.test(chatId)) return ok();
    const fromMe = !!p.fromMe;
    const d = p._data || {};
    const nomeContato: string = fromMe ? "" : (d.notifyName || d.pushName || d.PushName || p.notifyName || "");
    const numero = chatId.endsWith("@c.us") ? chatId.split("@")[0] : (String(d.key?.remoteJidAlt || d.Info?.SenderAlt || "").split("@")[0].replace(/\D/g, "") || "");
    const texto: string = textoDe(p);
    if (!texto) return ok(); // reações, edições e avisos do sistema
    const em = new Date((Number(p.timestamp) || Date.now() / 1000) * 1000).toISOString();
    let repetida = false;
    if (fromMe && texto) {
      // Mensagem enviada pelo CRM já foi registrada por ele: não duplica.
      const q = `${SB}/rest/v1/registros?select=id&user_id=eq.${user}&col=eq.wa_msgs&data->>chatId=eq.${encodeURIComponent(chatId)}&data->>de=eq.eu&data->>texto=eq.${encodeURIComponent(texto)}&data->>em=gte.${encodeURIComponent(new Date(Date.now() - 120000).toISOString())}&limit=1`;
      const r = await fetch(q, { headers: H });
      repetida = r.ok && ((await r.json()) as unknown[]).length > 0;
    }
    if (!repetida) await gravar(user, "wa_msgs", String(p.id || uid()), { chatId, de: fromMe ? "eu" : "contato", texto, em, midia: !!p.hasMedia }, true);
    const atual = (await ler(user, "wa_chats", chatId))[0]?.data;
    const chat: Record<string, unknown> = atual ? { ...atual } : { chatId, nome: nomeContato || numero || chatId, numero, etiquetas: [], naoLidas: 0, criado: em };
    if (nomeContato && (!atual || !atual.nomeEditado)) chat.nome = nomeContato;
    if (numero && !chat.numero) chat.numero = numero;
    chat.ultima = texto; chat.ultimaEm = em; chat.ultimaDe = fromMe ? "eu" : "contato";
    chat.naoLidas = fromMe ? 0 : (Number(chat.naoLidas) || 0) + 1;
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
    if (assistente) {
      const tok = (await ler(user, "ag_cron", "token"))[0]?.data?.token;
      if (tok) {
        const tarefa = fetch(`${SB}/functions/v1/avisos`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": String(tok) }, body: JSON.stringify({ acao: "perguntar", texto }), signal: AbortSignal.timeout(90000) }).catch((e) => console.error("assistente", e));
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
