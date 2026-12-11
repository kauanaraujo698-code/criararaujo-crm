// Edge Function "whatsapp-webhook" – recebe as mensagens do WAHA e grava no CRM.
// Publique com "Verify JWT" DESLIGADO: a segurança é feita pelo cabeçalho X-CRM-Token (HMAC com WAHA_API_KEY).
const SB = Deno.env.get("SUPABASE_URL")!;
const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: SR, Authorization: "Bearer " + SR, "Content-Type": "application/json" };
async function hmac(chave: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function ler(user: string, col: string, id?: string) {
  const q = `${SB}/rest/v1/registros?select=id,data&user_id=eq.${user}&col=eq.${col}` + (id ? `&id=eq.${encodeURIComponent(id)}` : "");
  const r = await fetch(q, { headers: H });
  return r.ok ? (await r.json()) as { id: string; data: Record<string, unknown> }[] : [];
}
async function gravar(user: string, col: string, id: string, data: unknown, ignorar = false) {
  await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, {
    method: "POST",
    headers: { ...H, Prefer: ignorar ? "resolution=ignore-duplicates,return=minimal" : "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: user, col, id, data, atualizado: new Date().toISOString() }),
  });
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
    const chatId: string = p.fromMe ? p.to : p.from;
    if (!chatId || /@g\.us$|@newsletter$|broadcast/.test(chatId)) return ok();
    const fromMe = !!p.fromMe;
    const d = p._data || {};
    const nomeContato: string = fromMe ? "" : (d.notifyName || d.pushName || d.PushName || p.notifyName || "");
    const numero = chatId.endsWith("@c.us") ? chatId.split("@")[0] : (String(d.key?.remoteJidAlt || d.Info?.SenderAlt || "").split("@")[0].replace(/\D/g, "") || "");
    const texto: string = p.body || (p.hasMedia ? "[mídia]" : "");
    const em = new Date((Number(p.timestamp) || Date.now() / 1000) * 1000).toISOString();
    await gravar(user, "wa_msgs", String(p.id || uid()), { chatId, de: fromMe ? "eu" : "contato", texto, em, midia: !!p.hasMedia }, true);
    const atual = (await ler(user, "wa_chats", chatId))[0]?.data;
    const chat: Record<string, unknown> = atual ? { ...atual } : { chatId, nome: nomeContato || numero || chatId, numero, etiquetas: [], naoLidas: 0, criado: em };
    if (nomeContato && (!atual || !atual.nomeEditado)) chat.nome = nomeContato;
    if (numero && !chat.numero) chat.numero = numero;
    chat.ultima = texto; chat.ultimaEm = em; chat.ultimaDe = fromMe ? "eu" : "contato";
    chat.naoLidas = fromMe ? 0 : (Number(chat.naoLidas) || 0) + 1;
    if (!atual && !fromMe) {
      const fim = String(numero).slice(-8);
      let cliente = fim ? (await ler(user, "clientes")).find((c) => String(c.data.telefone || "").replace(/\D/g, "").endsWith(fim)) : undefined;
      let clienteId = cliente?.id;
      if (!clienteId) {
        clienteId = uid();
        await gravar(user, "clientes", clienteId, { nome: chat.nome, telefone: numero ? "+" + numero : "", origem: "WhatsApp", etapa: "lead", tags: "whatsapp", criado: em, obs: "Contato criado automaticamente pela primeira mensagem no WhatsApp." });
      }
      const trabalhoId = uid();
      await gravar(user, "trabalhos", trabalhoId, { clienteId, titulo: "WhatsApp – " + chat.nome, status: "afazer", prioridade: "media", descricao: "Primeira mensagem: " + texto.slice(0, 500), criado: em, origem: "whatsapp", waChat: chatId });
      chat.clienteId = clienteId; chat.trabalhoId = trabalhoId;
    }
    await gravar(user, "wa_chats", chatId, chat);
    return ok();
  } catch (e) {
    return new Response(String((e as Error)?.message || e), { status: 500 });
  }
});
