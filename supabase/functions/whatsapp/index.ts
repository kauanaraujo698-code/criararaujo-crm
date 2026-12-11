// Edge Function "whatsapp" – liga o CRM ao seu servidor WAHA (WhatsApp por QR code).
// Segredos: WAHA_URL (endereço do servidor WAHA) e WAHA_API_KEY.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const SESSAO = "default";
async function hmac(chave: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const u = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" } });
    if (!u.ok) return json({ error: "Entre na sua conta do CRM." }, 401);
    const user = await u.json();
    const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, "");
    const key = Deno.env.get("WAHA_API_KEY") || "";
    if (!base || !key) return json({ configurado: false, error: "Configure os segredos WAHA_URL e WAHA_API_KEY no Supabase." });
    const waha = async (path: string, init: RequestInit = {}) => {
      const r = await fetch(base + path, { ...init, headers: { "X-Api-Key": key, "Content-Type": "application/json", Accept: "application/json", ...(init.headers || {}) }, signal: AbortSignal.timeout(25000) });
      const t = await r.text();
      let j: unknown = null; try { j = JSON.parse(t); } catch { j = t; }
      return { ok: r.ok, status: r.status, j: j as Record<string, unknown> };
    };
    const { acao, chatId, texto } = await req.json();
    if (acao === "status") {
      const r = await waha(`/api/sessions/${SESSAO}`);
      if (r.status === 404) return json({ configurado: true, status: "NAO_CRIADA" });
      if (!r.ok) return json({ configurado: true, status: "ERRO", error: `Servidor WAHA respondeu ${r.status}` });
      return json({ configurado: true, status: r.j.status, me: r.j.me || null });
    }
    if (acao === "conectar") {
      const hook = `${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp-webhook?u=${user.id}`;
      const config = { webhooks: [{ url: hook, events: ["message.any", "session.status"], customHeaders: [{ name: "X-CRM-Token", value: await hmac(key, "crm-webhook:" + user.id) }] }] };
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
      const r = await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: SESSAO, chatId, text: String(texto).slice(0, 4000) }) });
      if (!r.ok) return json({ error: "Não foi possível enviar: " + JSON.stringify(r.j).slice(0, 200) }, 502);
      return json({ ok: true, id: (r.j as { id?: unknown }).id || null });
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
