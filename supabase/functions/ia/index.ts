// Edge Function "ia" – IA gratuita do Criar Araújo CRM via Google Gemini.
// A chave fica no segredo GEMINI_API_KEY do Supabase (nunca no navegador).
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MODELOS = (Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash,gemini-flash-latest,gemini-2.5-flash-lite")
  .split(",").map((s) => s.trim()).filter(Boolean);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) =>
    new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const u = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
      headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" },
    });
    if (!u.ok) return json({ error: "Entre na sua conta do CRM para usar a IA." }, 401);
    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) return json({ error: "A chave GEMINI_API_KEY ainda não foi configurada nos segredos do Supabase." }, 500);
    const { system = "", messages = [], web = false, max = 4000, formato = "" } = await req.json();
    const contents = (messages as { role: string; content: string }[])
      .filter((m) => m && m.content)
      .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content).slice(0, 60000) }] }));
    if (!contents.length) return json({ error: "Mensagem vazia." }, 400);
    const gen = { maxOutputTokens: Math.min(Number(max) || 4000, 8192), temperature: 0.7 };
    let ultimo = "";
    for (const comBusca of web ? [true, false] : [false]) {
      for (const modelo of MODELOS) {
        const body: Record<string, unknown> = { contents, generationConfig: { ...gen } };
        if (system) body.systemInstruction = { parts: [{ text: String(system).slice(0, 120000) }] };
        if (comBusca) body.tools = [{ google_search: {} }];
        else if (formato === "json") body.generationConfig = { ...gen, responseMimeType: "application/json" };
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(body),
        });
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
