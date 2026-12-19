// Edge Function "whatsapp" – liga o CRM ao seu servidor WAHA (WhatsApp por QR code).
// Segredos: WAHA_URL (endereço do servidor WAHA) e WAHA_API_KEY.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const SESSAO = "default";
async function hmac(chave: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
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
const DONOS = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",").map((x) => x.trim());
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const u = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" } });
    if (!u.ok) return json({ error: "Entre na sua conta do CRM." }, 401);
    const user = await u.json();
    if (!DONOS.includes(user.id)) return json({ error: "Acesso não autorizado." }, 403);
    const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, "");
    const key = Deno.env.get("WAHA_API_KEY") || "";
    if (!base || !key) return json({ configurado: false, error: "Configure os segredos WAHA_URL e WAHA_API_KEY no Supabase." });
    const waha = async (path: string, init: RequestInit = {}) => {
      const r = await fetch(base + path, { ...init, headers: { "X-Api-Key": key, "Content-Type": "application/json", Accept: "application/json", ...(init.headers || {}) }, signal: AbortSignal.timeout(25000) });
      const t = await r.text();
      let j: unknown = null; try { j = JSON.parse(t); } catch { j = t; }
      return { ok: r.ok, status: r.status, j: j as Record<string, unknown> };
    };
    const corpo = await req.json();
    const { acao, chatId, texto, offset } = corpo;
    const SBU = Deno.env.get("SUPABASE_URL") || "";
    let SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""; try { const nv = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (nv) SRK = String(nv); } catch { /* chave antiga */ }
    const idDe = (rid: Record<string, any>) => typeof rid.id === "string" ? rid.id : (rid.id?._serialized || rid.key?.id && `${rid.key.fromMe ? "true" : "false"}_${rid.key.remoteJid}_${rid.key.id}` || null);
    // link temporário (1h) de um arquivo do bucket wa-midia, para o WAHA baixar e enviar
    const linkMidia = async (path: string) => {
      if (!path.startsWith(user.id + "/")) throw new Error("arquivo inválido");
      const r = await fetch(`${SBU}/storage/v1/object/sign/wa-midia/${path.split("/").map(encodeURIComponent).join("/")}`, { method: "POST", headers: { ...(SRK.startsWith("sb_") ? {} : { Authorization: "Bearer " + SRK }), apikey: SRK, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 3600 }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.signedURL) throw new Error("não consegui preparar o arquivo");
      return `${SBU}/storage/v1${j.signedURL}`;
    };
    if (acao === "enviarMidia") {
      const { path, tipo, mime, nome, legenda, replyTo } = corpo;
      if (!chatId || !path) return json({ error: "Faltou o contato ou o arquivo." }, 400);
      let url: string; try { url = await linkMidia(String(path)); } catch (e) { return json({ error: String((e as Error).message) }, 400); }
      const file = { mimetype: String(mime || "application/octet-stream"), url, filename: String(nome || path.split("/").pop()) };
      const base: Record<string, unknown> = { session: SESSAO, chatId, file, ...(replyTo ? { reply_to: replyTo } : {}) };
      const rota = tipo === "imagem" ? "/api/sendImage" : tipo === "video" ? "/api/sendVideo" : tipo === "audio" ? "/api/sendVoice" : tipo === "figurinha" ? "/api/sendSticker" : "/api/sendFile";
      if (tipo === "audio" || tipo === "video") base.convert = true;
      if (legenda && tipo !== "audio" && tipo !== "figurinha") base.caption = String(legenda).slice(0, 1000);
      let r = await waha(rota, { method: "POST", body: JSON.stringify(base) });
      if (!r.ok && tipo === "figurinha") r = await waha("/api/sendImage", { method: "POST", body: JSON.stringify({ ...base, file: { ...file, mimetype: file.mimetype || "image/webp" } }) });
      const erro1 = r.ok ? "" : JSON.stringify(r.j).slice(0, 300);
      if (!r.ok && tipo === "audio" && !corpo.semArquivo) r = await waha("/api/sendFile", { method: "POST", body: JSON.stringify({ session: SESSAO, chatId, file }) });
      if (!r.ok) return json({ error: "Não foi possível enviar: " + JSON.stringify(r.j).slice(0, 200) }, 502);
      return json({ ok: true, id: idDe((r.j as Record<string, any>) || {}), ...(erro1 ? { aviso: "enviado como arquivo", erro1 } : {}) });
    }
    if (acao === "reagir") {
      const { messageId, emoji } = corpo;
      if (!messageId) return json({ error: "Faltou a mensagem." }, 400);
      const r = await waha("/api/reaction", { method: "PUT", body: JSON.stringify({ session: SESSAO, messageId, reaction: String(emoji || "") }) });
      if (!r.ok) return json({ error: "Não foi possível reagir: " + JSON.stringify(r.j).slice(0, 160) }, 502);
      return json({ ok: true });
    }
    if (acao === "acks") {
      if (!chatId) return json({ acks: {} });
      const r = await waha(`/api/${SESSAO}/chats/${encodeURIComponent(chatId)}/messages?limit=60&downloadMedia=false`);
      const acks: Record<string, number> = {};
      if (r.ok && Array.isArray(r.j)) for (const m of r.j as Record<string, any>[]) { if (!m.fromMe) continue; const k = String(m.id?._serialized || m.id || "").split("_").pop() || ""; if (k) acks[k] = Number(m.ack) || 0; }
      return json({ acks });
    }
    if (acao === "status") {
      const r = await waha(`/api/sessions/${SESSAO}`);
      if (r.status === 404) return json({ configurado: true, status: "NAO_CRIADA" });
      if (!r.ok) return json({ configurado: true, status: "ERRO", error: `Servidor WAHA respondeu ${r.status}` });
      return json({ configurado: true, status: r.j.status, me: r.j.me || null });
    }
    if (acao === "conectar") {
      const hook = `${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp-webhook?u=${user.id}`;
      const config = { noweb: { store: { enabled: true, fullSync: true } }, webhooks: [{ url: hook, events: ["message.any", "session.status"], customHeaders: [{ name: "X-CRM-Token", value: await hmac(key, "crm-webhook:" + user.id) }] }] };
      const ex = await waha(`/api/sessions/${SESSAO}`);
      if (ex.status === 404) {
        const c = await waha(`/api/sessions`, { method: "POST", body: JSON.stringify({ name: SESSAO, start: true, config }) });
        if (!c.ok) return json({ error: "Não foi possível criar a sessão: " + JSON.stringify(c.j).slice(0, 200) }, 502);
      } else {
        await waha(`/api/sessions/${SESSAO}`, { method: "PUT", body: JSON.stringify({ name: SESSAO, config }) });
        if (ex.j.status === "STOPPED" || ex.j.status === "FAILED") await waha(`/api/sessions/${SESSAO}/start`, { method: "POST" });
      }
      return json({ ok: true });
    }
    if (acao === "qr") {
      const r = await waha(`/api/${SESSAO}/auth/qr?format=image`, { headers: { Accept: "application/json" } });
      if (!r.ok) return json({ error: "QR code indisponível agora." }, 409);
      const d = r.j as { mimetype?: string; data?: string };
      return json({ imagem: d.data ? `data:${d.mimetype || "image/png"};base64,${d.data}` : null });
    }
    if (acao === "enviar") {
      if (!chatId || !texto) return json({ error: "Faltou o contato ou a mensagem." }, 400);
      const r = await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId, text: String(texto).slice(0, 4000), ...(corpo.replyTo ? { reply_to: corpo.replyTo } : {}) }) });
      if (!r.ok) return json({ error: "Não foi possível enviar: " + JSON.stringify(r.j).slice(0, 200) }, 502);
      const rid = (r.j as Record<string, any>) || {};
      const mid = typeof rid.id === "string" ? rid.id : (rid.id?._serialized || rid.key?.id && `${rid.key.fromMe ? "true" : "false"}_${rid.key.remoteJid}_${rid.key.id}` || null);
      return json({ ok: true, id: mid });
    }
    if (acao === "ativarHistorico") {
      // Liga o armazenamento de conversas e reconecta: ao ler o QR de novo, o WhatsApp envia o histórico.
      const ex = await waha(`/api/sessions/${SESSAO}`);
      const cfg = { ...((ex.j as { config?: Record<string, unknown> })?.config || {}), noweb: { store: { enabled: true, fullSync: true } } };
      await waha(`/api/sessions/${SESSAO}`, { method: "PUT", body: JSON.stringify({ name: SESSAO, config: cfg }) });
      await waha(`/api/sessions/${SESSAO}/logout`, { method: "POST" });
      await waha(`/api/sessions/${SESSAO}/start`, { method: "POST" });
      return json({ ok: true });
    }
    if (acao === "importar") {
      const off = Math.max(0, Number(offset) || 0), lim = 15;
      let r = await waha(`/api/${SESSAO}/chats/overview?limit=${lim}&offset=${off}`);
      if (!r.ok || !Array.isArray(r.j)) r = await waha(`/api/${SESSAO}/chats?limit=${lim}&offset=${off}&sortBy=conversationTimestamp&sortOrder=desc`);
      if (!r.ok || !Array.isArray(r.j)) return json({ semHistorico: true, error: "O histórico ainda não está disponível nesta conexão." });
      const sid = (v: unknown): string => typeof v === "string" ? v : (v && typeof v === "object" ? String((v as Record<string, unknown>)._serialized || (v as Record<string, unknown>).id || "") : "");
      const iso = (t: unknown) => new Date((Number(t) || Date.now() / 1000) * (Number(t) > 1e12 ? 1 : 1000)).toISOString();
      const SB = Deno.env.get("SUPABASE_URL");
      const H = { apikey: Deno.env.get("SUPABASE_ANON_KEY") || "", Authorization: req.headers.get("Authorization") || "", "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" };
      const cr = await fetch(`${SB}/rest/v1/registros?select=id,data&col=eq.clientes`, { headers: H });
      const clientes = cr.ok ? (await cr.json()) as { id: string; data: Record<string, unknown> }[] : [];
      const msgsRows: unknown[] = [], chatRows: unknown[] = [];
      const lista = r.j as Record<string, unknown>[];
      let n = 0;
      for (const c of lista) {
        const id = sid(c.id);
        if (!id || /@g\.us$|@newsletter$|broadcast|^status@/.test(id)) continue;
        const m = await waha(`/api/${SESSAO}/chats/${encodeURIComponent(id)}/messages?limit=30&downloadMedia=false`);
        const msgs = (m.ok && Array.isArray(m.j) ? m.j : []) as Record<string, unknown>[];
        msgs.sort((a, b) => Number(a.timestamp) - Number(b.timestamp));
        for (const x of msgs) {
          const mid = sid(x.id);
          if (!mid || !textoDe(x)) continue;
          msgsRows.push({ user_id: user.id, col: "wa_msgs", id: mid, data: { chatId: id, de: x.fromMe ? "eu" : "contato", texto: textoDe(x), em: iso(x.timestamp), midia: !!x.hasMedia, importada: true } });
        }
        const ult = msgs[msgs.length - 1] || (c.lastMessage as Record<string, unknown>) || {};
        const numero = id.endsWith("@c.us") ? id.split("@")[0] : "";
        const fim = numero.slice(-8);
        const cli = fim ? clientes.find((k) => String(k.data.telefone || "").replace(/\D/g, "").endsWith(fim)) : undefined;
        chatRows.push({ user_id: user.id, col: "wa_chats", id, data: { chatId: id, nome: String(c.name || (c as Record<string, unknown>).pushName || numero || id), numero, etiquetas: [], naoLidas: 0, ultima: textoDe(ult as Record<string, any>), ultimaEm: iso(ult.timestamp || c.conversationTimestamp), ultimaDe: ult.fromMe ? "eu" : "contato", criado: new Date().toISOString(), ...(cli ? { clienteId: cli.id } : {}) } });
        n++;
      }
      for (const rows of [msgsRows, chatRows]) {
        if (!rows.length) continue;
        const w = await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, { method: "POST", headers: H, body: JSON.stringify(rows) });
        if (!w.ok) return json({ error: "Falha ao salvar: " + (await w.text()).slice(0, 200) }, 500);
      }
      return json({ importadas: n, mensagens: msgsRows.length, fim: lista.length < lim, proximo: off + lim });
    }
    if (acao === "sair") {
      await waha(`/api/sessions/${SESSAO}/logout`, { method: "POST" });
      return json({ ok: true });
    }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
