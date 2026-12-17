// Edge Function "aprovacao" – página pública para o cliente aprovar posts (sem login).
// Acesso só com o token do link (gerado no CRM). Publicada com "Verify JWT" desligado.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const SB = Deno.env.get("SUPABASE_URL")!;
function chave(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* chave antiga */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
const K = chave();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K, "Content-Type": "application/json" } : { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const { t, acao, id, comentario } = await req.json();
    if (!/^[a-f0-9]{36}$/.test(String(t || ""))) return json({ error: "Link inválido." }, 400);
    const cr = await fetch(`${SB}/rest/v1/registros?select=user_id,id,data&col=eq.clientes&data->>aprovToken=eq.${t}&limit=1`, { headers: H });
    const cl = cr.ok ? (await cr.json())[0] : null;
    if (!cl) return json({ error: "Link inválido ou expirado." }, 404);
    const base = `${SB}/rest/v1/registros?user_id=eq.${cl.user_id}&col=eq.posts`;
    if (acao === "listar") {
      const pr = await fetch(`${base}&data->>clienteId=eq.${encodeURIComponent(cl.id)}&select=id,data`, { headers: H });
      const posts = (pr.ok ? await pr.json() : []) as { id: string; data: Record<string, unknown> }[];
      const vis = posts.filter((p) => ["aprovacao", "ajustar", "aprovado"].includes(String(p.data.status)))
        .map((p) => ({ id: p.id, data: p.data.data, rede: p.data.rede, formato: p.data.formato, titulo: p.data.titulo, legenda: p.data.legenda, link: p.data.link, status: p.data.status, comentario: p.data.comentario }))
        .sort((a, b) => String(a.data).localeCompare(String(b.data)));
      return json({ cliente: cl.data.nome, posts: vis });
    }
    if (acao === "aprovar" || acao === "ajustar") {
      if (!/^[\w-]{3,80}$/.test(String(id || ""))) return json({ error: "Post inválido." }, 400);
      const pr = await fetch(`${base}&id=eq.${encodeURIComponent(id)}&data->>clienteId=eq.${encodeURIComponent(cl.id)}&select=id,data`, { headers: H });
      const p = pr.ok ? (await pr.json())[0] : null;
      if (!p || !["aprovacao", "ajustar", "aprovado"].includes(String(p.data.status))) return json({ error: "Este post não está disponível para aprovação." }, 404);
      const data = { ...p.data, status: acao === "aprovar" ? "aprovado" : "ajustar", comentario: String(comentario || "").slice(0, 2000) || p.data.comentario || "", respondidoEm: new Date().toISOString() };
      const w = await fetch(`${base}&id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ data, atualizado: new Date().toISOString() }) });
      if (!w.ok) return json({ error: "Não foi possível salvar." }, 500);
      return json({ ok: true, status: data.status });
    }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e); return json({ error: "Erro interno. Tente novamente." }, 500);
  }
});
