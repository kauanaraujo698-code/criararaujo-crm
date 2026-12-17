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
// ---------- pesquisa na web gratuita (sem chave): Bing RSS + Google Notícias RSS ----------
const desc = (x: string) => x.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
function itensRss(xml: string, fonte: string) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const g = (t: string) => desc((m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`)) || [])[1] || "");
    return { titulo: g("title"), url: g("link"), resumo: g("description").slice(0, 300), data: g("pubDate"), fonte };
  }).filter((x) => x.titulo && /^https?:/.test(x.url));
}
async function pesquisarWeb(q: string) {
  const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", "Accept-Language": "pt-BR,pt;q=0.9" };
  const pega = (u: string, f: string) => fetch(u, { headers: UA, signal: AbortSignal.timeout(12000) }).then((r) => r.ok ? r.text() : "").then((t) => itensRss(t, f)).catch(() => []);
  const [a, b, c] = await Promise.all([
    pega(`https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:30d")}&hl=pt-BR&gl=BR&ceid=BR:pt-419`, "notícias"),
    pega(`https://www.bing.com/search?format=rss&setlang=pt-BR&cc=BR&q=${encodeURIComponent(q + " conteúdo viral tendência redes sociais")}`, "web"),
    pega(`https://www.bing.com/search?format=rss&setlang=pt-BR&cc=BR&q=${encodeURIComponent(q + " ideias de vídeos reels tiktok que engajam")}`, "web"),
  ]);
  const vistos = new Set<string>(), out: { titulo: string; url: string; resumo: string; data: string; fonte: string }[] = [];
  for (const x of [...a, ...b, ...c]) { const k = x.url.split("?")[0]; if (vistos.has(k)) continue; vistos.add(k); out.push(x); if (out.length >= 18) break; }
  return out;
}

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
    const { system = "", messages = [], web = false, max = 4000, formato = "", busca = "" } = corpo;
    let achados: Awaited<ReturnType<typeof pesquisarWeb>> = [];
    if (web) { const ult = [...(messages as { role: string; content: string }[])].reverse().find((m) => m.role !== "assistant"); achados = await pesquisarWeb(String(busca || ult?.content || "").slice(0, 160)).catch(() => []); }
    const sysWeb = achados.length ? `\n\nRESULTADOS DE PESQUISA NA WEB FEITA AGORA (${new Date().toISOString().slice(0, 10)}) — use como base principal, cite quando relevante e não invente o que não estiver aqui:\n` + achados.map((a, i) => `[${i + 1}] ${a.titulo} (${a.fonte}${a.data ? ", " + a.data.slice(0, 16) : ""}) — ${a.resumo} <${a.url}>`).join("\n") : "";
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
        const sysTxt = String(system || "") + (comBusca ? "" : sysWeb);
        if (sysTxt) body.systemInstruction = { parts: [{ text: sysTxt.slice(0, 120000) }] };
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
          const fontesWeb = !comBusca && achados.length ? achados.map((a, i) => ({ titulo: `[${i + 1}] ` + a.titulo, url: a.url })) : [];
          return json({ text, fontes: fontes.length ? fontes : fontesWeb, modelo, busca: comBusca || achados.length > 0, viaRss: !comBusca && achados.length > 0 });
        }
        ultimo = `${modelo}${comBusca ? " com busca" : ""}: ${j.error?.message || r.status}`;
      }
    }
    return json({ error: "A IA não respondeu agora. " + ultimo }, 502);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
