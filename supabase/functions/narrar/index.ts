// Narração (texto para fala) com Gemini TTS. Uso interno: token x-agente do CRM.
const SB = Deno.env.get("SUPABASE_URL")!;
const DONO = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",")[0].trim();
function chaveServ(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* antiga */ }
  return Deno.env.get("SUPABASE_" + "SERVICE_ROLE_KEY") || "";
}
const K = chaveServ();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K } : { apikey: K, Authorization: "Bearer " + K };
const te = new TextEncoder(), td = new TextDecoder();
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function aes() { const h = await crypto.subtle.digest("SHA-256", te.encode(K + ":crm-ia-chaves")); return crypto.subtle.importKey("raw", h, "AES-GCM", false, ["decrypt"]); }
async function decifrar(o: { iv: string; c: string }) { return td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, await aes(), unb64(o.c))); }
async function ler(col: string, id: string) { const r = await fetch(`${SB}/rest/v1/registros?select=data&user_id=eq.${DONO}&col=eq.${col}&id=eq.${id}`, { headers: H }); const j = r.ok ? await r.json() : []; return j[0]?.data || {}; }
function wav(pcm: Uint8Array, rate = 24000) {
  const b = new Uint8Array(44 + pcm.length), v = new DataView(b.buffer);
  const s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  s(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, pcm.length, true); b.set(pcm, 44); return b;
}
Deno.serve(async (req) => {
  const json = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "Content-Type": "application/json" } });
  try {
    const xa = req.headers.get("x-agente") || "";
    const seg = String((await ler("ag_cron", "token")).token || "");
    let d = seg.length >= 32 && xa.length === seg.length ? 0 : 1; for (let i = 0; i < seg.length && !d; i++) d |= seg.charCodeAt(i) ^ xa.charCodeAt(i);
    if (d) return json({ error: "Não autorizado." }, 401);
    const corpo = await req.json().catch(() => ({}));
    const texto = String(corpo.texto || "").slice(0, 3000), voz = String(corpo.voz || "Puck"), estilo = String(corpo.estilo || "");
    const priv = await ler("ia_priv", "chaves");
    let chave = Deno.env.get("GEMINI_API_KEY") || ""; if (priv.gemini?.c) chave = await decifrar(priv.gemini);
    if (!chave) return json({ error: "Sem chave do Gemini." }, 400);
    const modelo = String(corpo.modelo || "gemini-2.5-flash-preview-tts");
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
      body: JSON.stringify({ contents: [{ parts: [{ text: (estilo ? estilo + ": " : "") + texto }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } } } }) });
    const j = await r.json();
    const dado = j?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData)?.inlineData?.data;
    if (!dado) return json({ error: "Gemini não devolveu áudio", detalhe: JSON.stringify(j).slice(0, 400) }, 502);
    const arq = wav(unb64(dado)), path = `${DONO}/narracao/${Date.now()}.wav`;
    const up = await fetch(`${SB}/storage/v1/object/arquivos/${path}`, { method: "POST", headers: { ...H, "Content-Type": "audio/wav", "x-upsert": "true" }, body: arq });
    if (!up.ok) return json({ error: "upload " + up.status + " " + (await up.text()).slice(0, 200) }, 500);
    const sg = await fetch(`${SB}/storage/v1/object/sign/arquivos/${path}`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 3600 }) });
    const sj = await sg.json();
    return json({ ok: true, url: SB + "/storage/v1" + sj.signedURL, bytes: arq.length });
  } catch (e) { return json({ error: String((e as Error).message || e) }, 500); }
});
