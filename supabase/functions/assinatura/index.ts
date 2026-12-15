// Edge Function "assinatura" – envia contratos para assinatura no Autentique e consulta o status.
// Chave no segredo AUTENTIQUE_TOKEN do Supabase.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const API = "https://api.autentique.com.br/v2/graphql";
const SIG = "public_id name email action { name } link { short_link } signed { created_at } rejected { created_at } viewed { created_at }";
const DONOS = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",").map((x) => x.trim());
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const u = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" } });
    if (!u.ok) return json({ error: "Entre na sua conta do CRM." }, 401);
    const quem = await u.json();
    if (!DONOS.includes(quem.id)) return json({ error: "Acesso não autorizado." }, 403);
    const token = Deno.env.get("AUTENTIQUE_TOKEN");
    if (!token) return json({ error: "Configure o segredo AUTENTIQUE_TOKEN no Supabase (chave da API do Autentique).", semChave: true }, 400);
    const corpo = await req.json();
    const gql = async (body: BodyInit, headers: Record<string, string> = {}) => {
      const r = await fetch(API, { method: "POST", headers: { Authorization: "Bearer " + token, ...headers }, body });
      const j = await r.json().catch(() => ({}));
      if (j.errors?.length) throw new Error(j.errors.map((e: { message: string }) => e.message).join("; "));
      if (!r.ok) throw new Error("Autentique respondeu " + r.status);
      return j.data;
    };
    if (corpo.acao === "criar") {
      const nome = String(corpo.nome || "Contrato").slice(0, 180);
      const signers = (corpo.signatarios || []).map((s: { nome?: string; email?: string; acao?: string }) => {
        const action = s.acao === "testemunha" ? "SIGN_AS_A_WITNESS" : "SIGN";
        return s.email ? { email: String(s.email).trim(), action } : { name: String(s.nome || "Signatário").trim(), action };
      });
      if (!signers.length) return json({ error: "Informe ao menos um signatário." }, 400);
      const bin = Uint8Array.from(atob(String(corpo.pdf || "")), (c) => c.charCodeAt(0));
      if (bin.length < 500) return json({ error: "PDF inválido." }, 400);
      if (bin.length > 5 * 1024 * 1024) return json({ error: "O PDF passou de 5 MB (limite do plano grátis do Autentique)." }, 400);
      const query = `mutation ($document: DocumentInput!, $signers: [SignerInput!]!, $file: Upload!) { createDocument(document: $document, signers: $signers, file: $file) { id name signatures { ${SIG} } } }`;
      const fd = new FormData();
      fd.append("operations", JSON.stringify({ query, variables: { document: { name: nome }, signers, file: null } }));
      fd.append("map", JSON.stringify({ "0": ["variables.file"] }));
      fd.append("0", new Blob([bin], { type: "application/pdf" }), nome.replace(/[^\w .-]+/g, "") + ".pdf");
      const d = await gql(fd);
      return json({ documento: d.createDocument });
    }
    if (corpo.acao === "status") {
      const id = String(corpo.id || "");
      if (!/^[A-Za-z0-9-]{8,80}$/.test(id)) return json({ error: "Documento inválido." }, 400);
      const d = await gql(JSON.stringify({ query: `query { document(id: "${id}") { id name files { original signed } signatures { ${SIG} } } }` }), { "Content-Type": "application/json" });
      return json({ documento: d.document });
    }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
