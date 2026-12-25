// Edge Function "aprovacao" – página pública para o cliente aprovar posts e trabalhos (sem login).
// Acesso só com o token do link (gerado no CRM). Publicada com "Verify JWT" desligado.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const SB = Deno.env.get("SUPABASE_URL")!;
function chave(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* chave antiga */ }
  return Deno.env.get("SUPABASE_" + "SERVICE_ROLE_KEY") || "";
}
const K = chave();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K, "Content-Type": "application/json" } : { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };
// aviso no WhatsApp do dono quando o cliente aprova, pede ajuste ou comenta
async function waha(path: string, init: RequestInit = {}) {
  const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, ""), key = Deno.env.get("WAHA_API_KEY") || "";
  const r = await fetch(base + path, { ...init, headers: { "X-Api-Key": key, "Content-Type": "application/json", Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
  return { ok: r.ok, j: (await r.json().catch(() => ({}))) as Record<string, any> };
}
async function avisar(user: string, texto: string) {
  try {
    const cr = await fetch(`${SB}/rest/v1/registros?select=data&user_id=eq.${user}&col=eq.config&limit=1`, { headers: H });
    const cfg = cr.ok ? ((await cr.json())[0]?.data || {}) : {};
    let num = String(cfg.zap?.numero || "").replace(/\D/g, "").replace(/^0+/, ""); if (!num) return; if (!num.startsWith("55")) num = "55" + num;
    for (const t of [num, num.length === 13 ? num.slice(0, 4) + num.slice(5) : num.slice(0, 4) + "9" + num.slice(4)]) {
      const ex = await waha(`/api/contacts/check-exists?phone=${t}&session=default`);
      if (ex.ok && ex.j.numberExists !== false) { await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: "default", chatId: String(ex.j.chatId || t + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"), text: texto.slice(0, 3000) }) }); return; }
    }
  } catch (e) { console.error("avisar", (e as Error).message); }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const { t, acao, id, comentario, tipo } = await req.json();
    const trab = tipo === "trab";
    if (!/^[a-f0-9]{36}$/.test(String(t || ""))) return json({ error: "Link inválido." }, 400);
    const cr = await fetch(`${SB}/rest/v1/registros?select=user_id,id,data&col=eq.clientes&data->>aprovToken=eq.${t}&limit=1`, { headers: H });
    const cl = cr.ok ? (await cr.json())[0] : null;
    if (!cl) return json({ error: "Link inválido ou expirado." }, 404);
    const base = `${SB}/rest/v1/registros?user_id=eq.${cl.user_id}&col=eq.posts`;
    if (acao === "listar") {
      const pr = await fetch(`${base}&data->>clienteId=eq.${encodeURIComponent(cl.id)}&select=id,data`, { headers: H });
      const posts = (pr.ok ? await pr.json() : []) as { id: string; data: Record<string, unknown> }[];
      const vis = posts.filter((p) => ["aprovacao", "ajustar", "aprovado"].includes(String(p.data.status)))
        .map((p) => ({ id: p.id, data: p.data.data, rede: p.data.rede, formato: p.data.formato, titulo: p.data.titulo, legenda: p.data.legenda, link: p.data.link, status: p.data.status, comentario: p.data.comentario, comentarios: Array.isArray(p.data.comentarios) ? p.data.comentarios.slice(-30) : (p.data.comentario ? [{ de: "cliente", texto: p.data.comentario, em: p.data.respondidoEm || "" }] : []) }))
        .sort((a, b) => String(a.data).localeCompare(String(b.data)));
      const tr = await fetch(`${SB}/rest/v1/registros?user_id=eq.${cl.user_id}&col=eq.trabalhos&data->>clienteId=eq.${encodeURIComponent(cl.id)}&select=id,data`, { headers: H });
      const trabs = ((tr.ok ? await tr.json() : []) as { id: string; data: Record<string, any> }[])
        .filter((x) => ["aprovacao", "ajustar", "aprovado"].includes(String(x.data.aprovStatus)) && x.data.aprovLink)
        .map((x) => ({ id: x.id, tipo: "trab", data: String(x.data.aprovEnviadoEm || x.data.prazo || "").slice(0, 10), formato: x.data.servico || "Vídeo", titulo: x.data.titulo, link: x.data.aprovLink, status: x.data.aprovStatus, comentarios: Array.isArray(x.data.aprovComentarios) ? x.data.aprovComentarios.slice(-30) : [] }))
        .sort((a, b) => (a.status === "aprovado" ? 1 : 0) - (b.status === "aprovado" ? 1 : 0));
      return json({ cliente: cl.data.nome, posts: vis, trabalhos: trabs });
    }
    if (acao === "aprovar" || acao === "ajustar" || acao === "comentar") {
      if (!/^[\w-]{3,80}$/.test(String(id || ""))) return json({ error: "Item inválido." }, 400);
      const baseX = trab ? `${SB}/rest/v1/registros?user_id=eq.${cl.user_id}&col=eq.trabalhos` : base;
      const pr = await fetch(`${baseX}&id=eq.${encodeURIComponent(id)}&data->>clienteId=eq.${encodeURIComponent(cl.id)}&select=id,data`, { headers: H });
      const p = pr.ok ? (await pr.json())[0] : null;
      const stAtual = p ? String(trab ? p.data.aprovStatus : p.data.status) : "";
      if (!p || !["aprovacao", "ajustar", "aprovado"].includes(stAtual)) return json({ error: "Este item não está disponível para aprovação." }, 404);
      const txt = String(comentario || "").trim().slice(0, 2000);
      if (acao === "comentar" && !txt) return json({ error: "Escreva o comentário." }, 400);
      const em = new Date().toISOString();
      const fC = trab ? "aprovComentarios" : "comentarios", fc = trab ? "aprovComentario" : "comentario", fS = trab ? "aprovStatus" : "status";
      const hist = Array.isArray(p.data[fC]) ? p.data[fC].slice(-60) : (p.data[fc] ? [{ de: "cliente", texto: p.data[fc], em: p.data.respondidoEm || em }] : []);
      if (txt || acao !== "comentar") hist.push({ de: "cliente", texto: txt || (acao === "aprovar" ? "✅ Aprovado" : ""), em, acao });
      const data = { ...p.data, [fS]: acao === "comentar" ? stAtual : acao === "aprovar" ? "aprovado" : "ajustar", [fc]: txt || p.data[fc] || "", [fC]: hist.filter((x: any) => x.texto), [trab ? "aprovRespondidoEm" : "respondidoEm"]: em };
      const w = await fetch(`${baseX}&id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ data, atualizado: new Date().toISOString() }) });
      if (!w.ok) return json({ error: "Não foi possível salvar." }, 500);
      const ic = acao === "aprovar" ? (trab ? "✅ *Vídeo/trabalho aprovado*" : "✅ *Post aprovado*") : acao === "ajustar" ? "✏️ *Cliente pediu ajuste*" : "💬 *Novo comentário na aprovação*";
      await avisar(cl.user_id, `${ic}\n\n👤 ${cl.data.empresa || cl.data.nome}\n📌 ${p.data.titulo || (trab ? "Trabalho" : "Post")}${txt ? `\n💬 "${txt.slice(0, 500)}"` : ""}`);
      return json({ ok: true, status: data[fS] });
    }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e); return json({ error: "Erro interno. Tente novamente." }, 500);
  }
});
