// Edge Function "ia" – IA gratuita do Criar Araújo CRM via Google Gemini.
// A chave fica no segredo GEMINI_API_KEY do Supabase (nunca no navegador).
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MODELOS = (Deno.env.get("GEMINI_MODEL") || "gemini-flash-lite-latest,gemini-3.5-flash-lite,gemini-3.1-flash-lite")
  .split(",").map((s) => s.trim()).filter(Boolean);

const DONOS = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",").map((x) => x.trim());
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) =>
    new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const u = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
      headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" },
    });
    if (!u.ok) return json({ error: "Entre na sua conta do CRM para usar a IA." }, 401);
    const quem = await u.json();
    if (!DONOS.includes(quem.id)) return json({ error: "Acesso não autorizado." }, 403);
    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) return json({ error: "A chave GEMINI_API_KEY ainda não foi configurada nos segredos do Supabase." }, 500);
    const corpo = await req.json();
    if (corpo.diag) {
      const lista = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } });
      const lj = await lista.json().catch(() => ({}));
      const nomes = (lj.models || []).filter((m: { supportedGenerationMethods?: string[] }) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m: { name: string }) => m.name.replace("models/", ""));
      const testes: Record<string, string> = {};
      for (const m of (corpo.modelos || MODELOS)) {
        const t0 = Date.now();
        const rr = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Responda só: ok" }] }], generationConfig: { maxOutputTokens: 512 } }) });
        const jj = await rr.json().catch(() => ({}));
        testes[m] = `${rr.status} ${Date.now() - t0}ms ${rr.ok ? (jj.candidates?.[0]?.content?.parts?.[0]?.text || "").slice(0, 20) : (jj.error?.message || "").slice(0, 160)}`;
      }
      return json({ nomes, testes, listaStatus: lista.status });
    }
    const { system = "", messages = [], web = false, max = 4000, formato = "" } = corpo;
    const contents = (messages as { role: string; content: string }[])
      .filter((m) => m && m.content)
      .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content).slice(0, 60000) }] }));
    if (!contents.length) return json({ error: "Mensagem vazia." }, 400);
    const gen = { maxOutputTokens: Math.max(1024, Math.min(Number(max) || 4000, 8192)), temperature: 0.7 };
    let ultimo = "";
    for (const comBusca of web ? [true, false] : [false]) {
      for (const modelo of MODELOS) {
        const g2: Record<string, unknown> = { ...gen };
        if (modelo.startsWith("gemini-2.5")) g2.thinkingConfig = { thinkingBudget: modelo.includes("pro") ? 128 : 0 };
        const body: Record<string, unknown> = { contents, generationConfig: g2 };
        if (system) body.systemInstruction = { parts: [{ text: String(system).slice(0, 120000) }] };
        if (comBusca) body.tools = [{ google_search: {} }];
        else if (formato === "json") body.generationConfig = { ...g2, responseMimeType: "application/json" };
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(comBusca ? 45000 : 30000),
        }).catch((e) => new Response(JSON.stringify({ error: { message: "tempo esgotado (" + e.name + ")" } }), { status: 504 }));
        const j = await r.json().catch(() => ({}));
        if (r.ok) {
          const c = j.candidates?.[0];
          const text = (c?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
          if (!text) { ultimo = `${modelo}: resposta vazia (${c?.finishReason || "sem motivo"})`; continue; }
          const fontes = (c?.groundingMetadata?.groundingChunks || [])
            .map((g: { web?: { uri: string; title: string } }) => g.web).filter(Boolean)
            .map((w: { uri: string; title: string }) => ({ titulo: w.title, url: w.uri }));
          return json({ text, fontes, modelo, busca: comBusca });
        }
        ultimo = `${modelo}${comBusca ? " com busca" : ""}: ${j.error?.message || r.status}`;
      }
    }
    return json({ error: "A IA não respondeu agora. " + ultimo }, 502);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
