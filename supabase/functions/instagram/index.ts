// Edge Function "instagram" – integração oficial da Meta (API do Instagram com login unificado / Login do Facebook para Empresas).
// Publique com "Verify JWT" DESLIGADO. Segredo obrigatório: IG_APP_SECRET (Configurações do app → Básico → Chave secreta). IG_APP_ID e IG_CONFIG_ID têm valor padrão.
// A mesma URL serve para: retorno do login (OAuth), Webhook (verificação + eventos), ações do CRM (dono logado) e rotina do cron.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const SB = Deno.env.get("SUPABASE_URL")!;
const DONO = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",")[0].trim();
const APP_ID = Deno.env.get("IG_APP_ID") || "1683931826609035", APP_SECRET = Deno.env.get("IG_APP_SECRET") || "", CONFIG_ID = Deno.env.get("IG_CONFIG_ID") || "1826314801753837";
const GV = "v23.0", G = `https://graph.facebook.com/${GV}`;
const CRM_URL = "https://kauanaraujo698-code.github.io/criararaujo-crm/";
const REDIRECT = `${SB}/functions/v1/instagram`;
const ESCOPOS = "instagram_basic,instagram_manage_insights,instagram_manage_messages,instagram_manage_comments,instagram_content_publish,pages_show_list,pages_manage_metadata,business_management";
function chave(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* antiga */ }
  return Deno.env.get("SUPABASE_" + "SERVICE_ROLE_KEY") || "";
}
const K = chave();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K, "Content-Type": "application/json" } : { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };
type Row = { id: string; data: Record<string, any> };
async function ler(col: string, extra = ""): Promise<Row[]> { const r = await fetch(`${SB}/rest/v1/registros?select=id,data&user_id=eq.${DONO}&col=eq.${col}${extra}`, { headers: H }); return r.ok ? await r.json() : []; }
async function gravar(col: string, id: string, data: unknown) { await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: DONO, col, id, data, atualizado: new Date().toISOString() }) }); }
async function apagar(col: string, id: string) { await fetch(`${SB}/rest/v1/registros?user_id=eq.${DONO}&col=eq.${col}&id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: H }); }
const te = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hmac(seg: string, msg: string | Uint8Array) { const k = await crypto.subtle.importKey("raw", te.encode(seg), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hex(await crypto.subtle.sign("HMAC", k, typeof msg === "string" ? te.encode(msg) : msg)); }
const verifyToken = async () => (await hmac(K, "crm-ig-verify:" + DONO)).slice(0, 32);

// ---------- token guardado cifrado (AES-GCM com chave derivada do App Secret) ----------
async function chaveCifra() { const d = await crypto.subtle.digest("SHA-256", te.encode("crm-ig-token:" + APP_SECRET)); return crypto.subtle.importKey("raw", d, "AES-GCM", false, ["encrypt", "decrypt"]); }
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)), deb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function cifrar(t: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chaveCifra(), te.encode(t))); return b64(iv) + "." + b64(c); }
async function decifrar(s: string) { const [iv, c] = s.split("."); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(iv) }, await chaveCifra(), deb64(c))); }
type Tk = { t: string; uid: string; page: string; pt: string };
async function token(): Promise<Tk | null> {
  const p = (await ler("ig_priv", "&id=eq.conta"))[0]?.data; if (!p?.tok) return null;
  try { const t = await decifrar(p.tok); return { t, uid: p.uid, page: p.page || "", pt: p.ptok ? await decifrar(p.ptok) : t }; } catch { return null; }
}
const caixa = (k: Tk) => k.page || k.uid; // onde ficam as conversas do Direct
async function ig(path: string, t: string, init: RequestInit = {}) {
  const r = await fetch((path.startsWith("http") ? path : G + path), { ...init, headers: { Authorization: "Bearer " + t, "Content-Type": "application/json", ...(init.headers || {}) }, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({})) as Record<string, any>;
  if (!r.ok || j.error) throw new Error(traduz(j.error) || "Instagram respondeu " + r.status);
  return j;
}
function traduz(e: any) {
  if (!e) return ""; const m = String(e.message || ""), c = Number(e.code), s = Number(e.error_subcode);
  if (c === 190) return "A conexão com o Instagram expirou. Conecte de novo em Instagram → Conta.";
  if (c === 10 && s === 2534022) return "Fora da janela de 24h: o Instagram só permite responder até 24h depois da última mensagem da pessoa.";
  if (c === 10 || c === 200) return "Permissão negada pela Meta: " + m;
  if (c === 4 || c === 32 || c === 613) return "Limite de uso da API do Instagram atingido. Tente em alguns minutos.";
  return m;
}
async function log(tipo: string, txt: string) { await gravar("ig_eventos", Date.now().toString(36) + Math.random().toString(36).slice(2, 5), { tipo, txt: txt.slice(0, 300), em: new Date().toISOString() }); }

// ---------- contatos e mensagens ----------
async function perfil(igsid: string, t: string) {
  try { const p = await ig(`/${igsid}?fields=name,username,profile_pic`, t); return { nome: p.name || p.username || "", username: p.username || "", foto: p.profile_pic || "" }; } catch { return { nome: "", username: "", foto: "" }; }
}
async function salvarMsg(conta: string, m: { mid: string; de: string; texto: string; anexos?: unknown[]; em: string; contato: string }, t: string | null) {
  await gravar("ig_msgs", m.mid, { conversa: m.contato, de: m.de, texto: m.texto, anexos: m.anexos || [], em: m.em });
  const atual = (await ler("ig_conversas", `&id=eq.${encodeURIComponent(m.contato)}`))[0]?.data || {};
  const c: Record<string, any> = { ...atual, contato: m.contato, conta, ultima: m.texto || (m.anexos?.length ? "[anexo]" : ""), ultimaEm: m.em, ultimaDe: m.de };
  if (m.de === "contato") { c.naoLidas = (Number(atual.naoLidas) || 0) + 1; c.ultimaContatoEm = m.em; if (!atual.status || atual.status === "respondida") c.status = "aberta"; if (atual.status === "arquivada") c.status = "aberta"; }
  else { c.naoLidas = 0; if (atual.status !== "arquivada") c.status = "respondida"; }
  if (!atual.username && t) Object.assign(c, await perfil(m.contato, t));
  if (!c.primeiroEm) c.primeiroEm = m.em;
  await gravar("ig_conversas", m.contato, c);
}
async function sincronizar(k: Tk) {
  const t = k.pt, uid = k.uid;
  const r = await ig(`/${caixa(k)}/conversations?platform=instagram&fields=participants,updated_time,messages.limit(25){id,message,from,to,created_time,attachments}&limit=25`, t);
  let n = 0;
  for (const conv of r.data || []) {
    const outro = (conv.participants?.data || []).find((p: any) => String(p.id) !== String(uid));
    if (!outro) continue;
    for (const m of (conv.messages?.data || []).reverse()) {
      const de = String(m.from?.id) === String(uid) ? "eu" : "contato";
      await salvarMsg(uid, { mid: m.id, de, texto: m.message || "", anexos: (m.attachments?.data || []).map((a: any) => ({ tipo: a.mime_type || "", url: a.image_data?.url || a.video_data?.url || a.file_url || "" })), em: new Date(m.created_time).toISOString(), contato: String(outro.id) }, t);
      n++;
    }
    const c = (await ler("ig_conversas", `&id=eq.${outro.id}`))[0];
    if (c && !c.data.username && outro.username) await gravar("ig_conversas", c.id, { ...c.data, username: outro.username });
  }
  return n;
}
async function sincComentarios(k: Tk) {
  const t = k.t;
  const media = await ig(`/${k.uid}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,comments_count,like_count&limit=12`, t);
  let n = 0;
  for (const md of media.data || []) {
    await gravar("ig_midias", md.id, { legenda: md.caption || "", tipo: md.media_type, url: md.thumbnail_url || md.media_url || "", link: md.permalink, em: md.timestamp, comentarios: md.comments_count || 0, curtidas: md.like_count || 0 });
    if (!md.comments_count) continue;
    const cs = await ig(`/${md.id}/comments?fields=id,text,timestamp,username,from,like_count,replies{id,text,timestamp,username}&limit=50`, t).catch(() => ({ data: [] }));
    for (const c of cs.data || []) {
      const atual = (await ler("ig_coments", `&id=eq.${c.id}`))[0]?.data || {};
      const respostas = (c.replies?.data || []).map((x: any) => ({ id: x.id, texto: x.text, username: x.username, em: x.timestamp }));
      await gravar("ig_coments", c.id, { ...atual, midia: md.id, link: md.permalink, legenda: String(md.caption || "").slice(0, 120), username: c.username || c.from?.username || "", deId: c.from?.id || "", texto: c.text, em: c.timestamp, respostas, respondido: atual.respondido || respostas.length > 0 });
      n++;
    }
  }
  return n;
}
// ---------- publicação ----------
async function urlPublica(p: Record<string, any>) {
  if (p.url && /^https:\/\//.test(p.url)) return p.url;
  if (!p.path) throw new Error("Escolha a imagem ou o vídeo da publicação.");
  const s = await fetch(`${SB}/storage/v1/object/sign/arquivos/${p.path}`, { method: "POST", headers: H, body: JSON.stringify({ expiresIn: 7200 }) });
  const j = await s.json().catch(() => ({})); if (!s.ok || !j.signedURL) throw new Error("Não consegui gerar o link do arquivo.");
  return SB + "/storage/v1" + j.signedURL;
}
async function publicar(id: string, k: Tk) {
  const t = k.t;
  const row = (await ler("ig_posts", `&id=eq.${id}`))[0]; if (!row) throw new Error("Publicação não encontrada.");
  const p = row.data;
  await gravar("ig_posts", id, { ...p, status: "publicando", erro: "" });
  try {
    const url = await urlPublica(p), video = p.tipo === "REELS" || p.tipo === "VIDEO" || /\.(mp4|mov)(\?|$)/i.test(p.path || p.url || "");
    const legenda = [p.legenda || "", p.hashtags || ""].filter(Boolean).join("\n\n").slice(0, 2200);
    const body: Record<string, unknown> = video ? { media_type: "REELS", video_url: url, caption: legenda, share_to_feed: true } : { image_url: url, caption: legenda };
    if (p.tipo === "STORIES") { body.media_type = "STORIES"; delete body.caption; }
    const c = await ig(`/${k.uid}/media`, t, { method: "POST", body: JSON.stringify(body) });
    for (let i = 0; i < (video ? 24 : 6); i++) {
      const st = await ig(`/${c.id}?fields=status_code,status`, t);
      if (st.status_code === "FINISHED") break;
      if (st.status_code === "ERROR" || st.status_code === "EXPIRED") throw new Error("O Instagram não aceitou o arquivo: " + (st.status || st.status_code));
      await new Promise((r) => setTimeout(r, 5000));
    }
    const pub = await ig(`/${k.uid}/media_publish`, t, { method: "POST", body: JSON.stringify({ creation_id: c.id }) });
    const info = await ig(`/${pub.id}?fields=permalink,timestamp`, t).catch(() => ({} as Record<string, any>));
    await gravar("ig_posts", id, { ...p, status: "publicado", igId: pub.id, link: info.permalink || "", publicadoEm: new Date().toISOString(), erro: "" });
    await log("publicacao", "Publicado: " + (p.legenda || "").slice(0, 60));
    return info.permalink || "";
  } catch (e) {
    await gravar("ig_posts", id, { ...p, status: "erro", erro: String((e as Error).message).slice(0, 300) });
    await log("erro", "Publicação falhou: " + (e as Error).message);
    throw e;
  }
}

// ---------- análise (insights) ----------
async function insights(k: Tk, dias: number) {
  const t = k.t, ate = Math.floor(Date.now() / 1000), desde = ate - dias * 86400;
  const tot: Record<string, number> = {}, aviso: string[] = [];
  const pega = async (q: string) => { try { return await ig(`/${k.uid}/insights?${q}`, t); } catch (e) { aviso.push((e as Error).message); return { data: [] }; } };
  const r1 = await pega(`metric=views,reach,accounts_engaged,total_interactions,likes,comments,shares,saves,profile_views,profile_links_taps&period=day&metric_type=total_value&since=${desde}&until=${ate}`);
  for (const m of r1.data || []) tot[m.name] = Number(m.total_value?.value) || 0;
  const r2 = await pega(`metric=follows_and_unfollows&period=day&metric_type=total_value&breakdown=follow_type&since=${desde}&until=${ate}`);
  for (const b of r2.data?.[0]?.total_value?.breakdowns?.[0]?.results || []) { const tipo = String(b.dimension_values?.[0] || ""); if (/^FOLLOWER/.test(tipo)) tot.novos = Number(b.value) || 0; if (/NON_FOLLOWER/.test(tipo)) tot.sairam = Number(b.value) || 0; }
  const s30 = Math.max(desde, ate - 30 * 86400);
  const r3 = await pega(`metric=follower_count&period=day&since=${s30}&until=${ate}`);
  const seguidoresDia = (r3.data?.[0]?.values || []).map((v: any) => ({ d: String(v.end_time).slice(0, 10), v: Number(v.value) || 0 }));
  const r4 = await pega(`metric=reach&period=day&since=${s30}&until=${ate}`);
  const alcanceDia = (r4.data?.[0]?.values || []).map((v: any) => ({ d: String(v.end_time).slice(0, 10), v: Number(v.value) || 0 }));
  if (tot.novos === undefined && seguidoresDia.length) tot.novos = seguidoresDia.reduce((a: number, x: any) => a + x.v, 0);
  const me = await ig(`/${k.uid}?fields=followers_count,media_count`, t).catch(() => ({} as Record<string, any>));
  const midias = await ig(`/${k.uid}/media?fields=id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp,like_count,comments_count&limit=30`, t).catch(() => ({ data: [] }));
  const conteudos: Record<string, unknown>[] = [];
  for (const m of (midias.data || []).filter((x: any) => new Date(x.timestamp).getTime() / 1000 >= desde - 60 * 86400).slice(0, 25)) {
    const reels = m.media_product_type === "REELS";
    const met = reels ? "views,reach,likes,comments,shares,saved,total_interactions,ig_reels_avg_watch_time" : m.media_product_type === "STORY" ? "views,reach,replies,shares,total_interactions" : "views,reach,likes,comments,shares,saved,total_interactions";
    const mi = await ig(`/${m.id}/insights?metric=${met}`, t).catch(() => ({ data: [] }));
    const v: Record<string, number> = {}; for (const x of mi.data || []) v[x.name] = Number(x.values?.[0]?.value ?? x.total_value?.value) || 0;
    conteudos.push({ id: m.id, legenda: String(m.caption || "").slice(0, 140), tipo: reels ? "Reels" : m.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : m.media_type === "VIDEO" ? "Vídeo" : "Foto", thumb: m.thumbnail_url || m.media_url || "", link: m.permalink, em: m.timestamp, views: v.views || 0, alcance: v.reach || 0, curtidas: v.likes ?? m.like_count ?? 0, comentarios: v.comments ?? m.comments_count ?? 0, compart: v.shares || 0, salvos: v.saved || 0, interacoes: v.total_interactions || 0, tempoMedio: v.ig_reels_avg_watch_time ? Math.round(v.ig_reels_avg_watch_time / 1000) : 0 });
  }
  const out = { dias, tot, seguidores: me.followers_count || 0, seguidoresDia, alcanceDia, conteudos, aviso: [...new Set(aviso)].slice(0, 3), em: new Date().toISOString() };
  await gravar("ig_insights", "ult_" + dias, out);
  return out;
}

// ---------- pesquisa no Instagram (contas de referência e hashtags) ----------
const CAMPOS_M = "id,caption,media_type,media_product_type,like_count,comments_count,permalink,timestamp,media_url,thumbnail_url";
async function referencias(k: Tk, nomes: string[]) {
  const out: Record<string, unknown>[] = [], erros: string[] = [];
  for (const n of nomes.slice(0, 10)) {
    const u = n.replace(/^@/, "").trim().toLowerCase(); if (!/^[a-z0-9._]{1,30}$/.test(u)) continue;
    let r: Record<string, any> | null = null;
    for (const campos of [CAMPOS_M + ",view_count", CAMPOS_M]) {
      try { r = await ig(`/${k.uid}?fields=business_discovery.username(${u}){username,name,profile_picture_url,followers_count,media_count,media.limit(25){${campos}}}`, k.t); break; } catch (e) { if (campos === CAMPOS_M) erros.push("@" + u + ": " + ((e as Error).message.includes("Invalid user id") || (e as Error).message.includes("Cannot find") ? "não encontrado ou conta pessoal" : (e as Error).message)); }
    }
    const b = r?.business_discovery; if (!b) continue;
    for (const m of b.media?.data || []) out.push({ conta: b.username, seguidores: b.followers_count || 0, id: m.id, legenda: String(m.caption || "").slice(0, 600), tipo: m.media_product_type === "REELS" ? "Reels" : m.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : m.media_type === "VIDEO" ? "Vídeo" : "Foto", curtidas: m.like_count ?? null, comentarios: m.comments_count || 0, views: m.view_count ?? null, link: m.permalink, em: m.timestamp, thumb: m.thumbnail_url || m.media_url || "" });
  }
  return { posts: out, erros };
}
async function hashtag(k: Tk, tag: string) {
  const t = tag.replace(/^#/, "").trim().toLowerCase().replace(/\s+/g, ""); if (!t) throw new Error("Informe a hashtag.");
  const h = await ig(`/ig_hashtag_search?user_id=${k.uid}&q=${encodeURIComponent(t)}`, k.t);
  const id = h.data?.[0]?.id; if (!id) throw new Error("Hashtag não encontrada.");
  const campos = "id,caption,media_type,like_count,comments_count,permalink,timestamp,media_url";
  const [top, rec] = await Promise.all([ig(`/${id}/top_media?user_id=${k.uid}&fields=${campos}&limit=30`, k.t).catch(() => ({ data: [] })), ig(`/${id}/recent_media?user_id=${k.uid}&fields=${campos}&limit=30`, k.t).catch(() => ({ data: [] }))]);
  const vis = new Set<string>(), posts: Record<string, unknown>[] = [];
  for (const [lista, origem] of [[top.data || [], "top"], [rec.data || [], "recente"]] as [any[], string][]) for (const m of lista) { if (vis.has(m.id)) continue; vis.add(m.id); posts.push({ conta: "#" + t, origem, id: m.id, legenda: String(m.caption || "").slice(0, 600), tipo: m.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : m.media_type === "VIDEO" ? "Vídeo" : "Foto", curtidas: m.like_count ?? null, comentarios: m.comments_count || 0, link: m.permalink, em: m.timestamp, thumb: m.media_url || "" }); }
  return { posts, erros: [] as string[] };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const url = new URL(req.url);
  try {
    // 1) Verificação do Webhook pela Meta
    if (req.method === "GET" && url.searchParams.get("hub.mode") === "subscribe") {
      return url.searchParams.get("hub.verify_token") === await verifyToken() ? new Response(url.searchParams.get("hub.challenge") || "", { status: 200 }) : new Response("token inválido", { status: 403 });
    }
    // 2) Retorno do login do Instagram (OAuth)
    if (req.method === "GET" && (url.searchParams.has("code") || url.searchParams.has("error"))) {
      const volta = async (q: string) => { if (q.startsWith("erro=")) await log("erro", "Conexão: " + decodeURIComponent(q.slice(5))); return Response.redirect(CRM_URL + "#instagram?" + q, 302); };
      if (url.searchParams.has("error")) return await volta("erro=" + encodeURIComponent(url.searchParams.get("error_description") || "login cancelado"));
      const st = (await ler("ig_priv", "&id=eq.state"))[0]?.data;
      if (!st || st.state !== url.searchParams.get("state") || Date.now() - new Date(st.em).getTime() > 15 * 60000) return await volta("erro=" + encodeURIComponent("link de conexão expirado, tente de novo"));
      await apagar("ig_priv", "state");
      const r1 = await fetch(`${G}/oauth/access_token?client_id=${APP_ID}&client_secret=${APP_SECRET}&redirect_uri=${encodeURIComponent(REDIRECT)}&code=${encodeURIComponent(String(url.searchParams.get("code")))}`);
      const j1 = await r1.json().catch(() => ({})) as Record<string, any>;
      let tok = j1.access_token as string;
      if (!tok) return await volta("erro=" + encodeURIComponent(j1.error?.message || "falha ao trocar o código"));
      const r2 = await fetch(`${G}/oauth/access_token?grant_type=fb_exchange_token&client_id=${APP_ID}&client_secret=${APP_SECRET}&fb_exchange_token=${tok}`);
      const j2 = await r2.json().catch(() => ({})) as Record<string, any>;
      if (j2.access_token) tok = j2.access_token;
      const exp = j2.expires_in ? new Date(Date.now() + Number(j2.expires_in) * 1000).toISOString() : "";
      // Descobre a conta do Instagram e a Página ligada a ela
      let igId = "", page = "", ptok = "";
      const contas = await ig(`/me/accounts?fields=id,name,access_token,instagram_business_account&limit=50`, tok).catch(() => ({ data: [] }));
      const comIg = (contas.data || []).find((p: any) => p.instagram_business_account?.id);
      if (comIg) { igId = comIg.instagram_business_account.id; page = comIg.id; ptok = comIg.access_token || ""; }
      if (!igId) {
        const dbg = await fetch(`${G}/debug_token?input_token=${tok}&access_token=${APP_ID}|${APP_SECRET}`).then((r) => r.json()).catch(() => ({})) as Record<string, any>;
        const esc = (n: string) => (dbg.data?.granular_scopes || []).find((g: any) => g.scope === n)?.target_ids || [];
        igId = String(esc("instagram_basic")[0] || esc("instagram_manage_messages")[0] || "");
        page = String(esc("pages_show_list")[0] || esc("pages_manage_metadata")[0] || "");
        if (page) { const pg = await ig(`/${page}?fields=access_token,instagram_business_account`, tok).catch(() => ({} as Record<string, any>)); ptok = pg.access_token || ""; if (!igId) igId = pg.instagram_business_account?.id || ""; }
      }
      if (!igId) { const dbg2 = await fetch(`${G}/debug_token?input_token=${tok}&access_token=${APP_ID}|${APP_SECRET}`).then((r) => r.json()).catch(() => ({})) as Record<string, any>; await log("diag", "escopos: " + JSON.stringify((dbg2.data?.granular_scopes || []).map((g: any) => g.scope + ":" + (g.target_ids || []).length)) + " tipo:" + (dbg2.data?.type || "") + " contas:" + JSON.stringify((contas.data || []).map((p: any) => p.name))); return await volta("erro=" + encodeURIComponent("não encontrei uma conta profissional do Instagram nas permissões concedidas")); }
      const me = await ig(`/${igId}?fields=id,username,name,profile_picture_url,followers_count,follows_count,media_count`, tok);
      await gravar("ig_priv", "conta", { tok: await cifrar(tok), ptok: ptok ? await cifrar(ptok) : "", uid: igId, page, expira: exp });
      await gravar("ig_conta", "conta", { uid: igId, page, username: me.username, nome: me.name || "", foto: me.profile_picture_url || "", seguidores: me.followers_count || 0, seguindo: me.follows_count || 0, posts: me.media_count || 0, conectadoEm: new Date().toISOString(), expira: exp });
      if (page && ptok) await fetch(`${G}/${page}/subscribed_apps?subscribed_fields=messages,messaging_postbacks,message_reactions,message_echoes`, { method: "POST", headers: { Authorization: "Bearer " + ptok } }).catch(() => null);
      await log("conexao", "Conta @" + me.username + " conectada");
      return await volta("ok=1");
    }
    // 3) Eventos do Webhook (assinados pela Meta)
    const assin = req.headers.get("x-hub-signature-256");
    if (req.method === "POST" && assin) {
      const raw = new Uint8Array(await req.arrayBuffer());
      if (!APP_SECRET || assin !== "sha256=" + await hmac(APP_SECRET, raw)) return new Response("assinatura inválida", { status: 401 });
      const ev = JSON.parse(new TextDecoder().decode(raw));
      const tk = await token();
      for (const e of ev.entry || []) {
        const conta = String(e.id);
        for (const m of e.messaging || []) {
          if (!m.message || m.message.is_deleted) continue;
          const eu = String(m.sender?.id) === conta || m.message.is_echo;
          const contato = String(eu ? m.recipient?.id : m.sender?.id);
          await salvarMsg(conta, { mid: m.message.mid, de: eu ? "eu" : "contato", texto: m.message.text || "", anexos: (m.message.attachments || []).map((a: any) => ({ tipo: a.type, url: a.payload?.url || "" })), em: new Date(Number(m.timestamp) || Date.now()).toISOString(), contato }, tk?.pt || null);
        }
        for (const ch of e.changes || []) {
          if (ch.field !== "comments" && ch.field !== "live_comments") continue;
          const v = ch.value || {};
          if (String(v.from?.id) === conta) continue;
          await gravar("ig_coments", v.id, { midia: v.media?.id || "", username: v.from?.username || "", deId: v.from?.id || "", texto: v.text || "", em: new Date().toISOString(), respostas: [], respondido: false, paiId: v.parent_id || "" });
        }
      }
      await log("webhook", `${(ev.entry || []).length} evento(s)`);
      return new Response("ok");
    }
    // 4) Rotina do cron (publicações agendadas e renovação do token)
    const seg = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
    const cron = req.method === "POST" && seg.length >= 32 && req.headers.get("x-agente") === seg;
    if (cron) {
      const tk = await token(); if (!tk) return json({ ok: true, log: ["sem conta conectada"] });
      const saida: string[] = [];
      const priv = (await ler("ig_priv", "&id=eq.conta"))[0]?.data || {};
      if (priv.expira && new Date(priv.expira).getTime() - Date.now() < 10 * 864e5) {
        const r = await fetch(`${G}/oauth/access_token?grant_type=fb_exchange_token&client_id=${APP_ID}&client_secret=${APP_SECRET}&fb_exchange_token=${tk.t}`); const j = await r.json().catch(() => ({})) as Record<string, any>;
        if (j.access_token) { const exp = new Date(Date.now() + (Number(j.expires_in) || 5184000) * 1000).toISOString(); await gravar("ig_priv", "conta", { ...priv, tok: await cifrar(j.access_token), expira: exp }); const c = (await ler("ig_conta", "&id=eq.conta"))[0]; if (c) await gravar("ig_conta", "conta", { ...c.data, expira: exp }); saida.push("token renovado"); }
      }
      const hoje = new Date().toISOString().slice(0, 10);
      if (!(await ler("ig_seg", `&id=eq.${hoje}`)).length) { const me = await ig(`/${tk.uid}?fields=followers_count,media_count`, tk.t).catch(() => null); if (me) { await gravar("ig_seg", hoje, { seguidores: me.followers_count || 0, posts: me.media_count || 0 }); saida.push("seguidores registrados"); } }
      // Direct: sincroniza a cada ~6 min (funciona mesmo sem webhook) e responde sozinho se ligado
      const est = (await ler("ig_estado", "&id=eq.sync"))[0]?.data || {};
      if (!est.em || Date.now() - new Date(est.em).getTime() > 6 * 60000) { try { await sincronizar(tk); saida.push("direct sincronizado"); } catch (e) { saida.push("sync: " + (e as Error).message); } await gravar("ig_estado", "sync", { em: new Date().toISOString() }); }
      try {
        const cfgA = (await ler("config"))[0]?.data?.agente || {};
        if (cfgA.igAuto) {
          const conv = (await ler("ig_conversas")).filter((c) => { const d = c.data; return d.ultimaDe === "contato" && d.ultimaContatoEm && Date.now() - new Date(d.ultimaContatoEm).getTime() < 20 * 3600e3 && Date.now() - new Date(d.ultimaContatoEm).getTime() > 45e3 && d.agente !== "humano" && d.status !== "arquivada" && (!d.agRespEm || d.agRespEm < d.ultimaContatoEm); });
          for (const c of conv.slice(0, 3)) {
            const hist = (await ler("ig_msgs", `&data->>conversa=eq.${encodeURIComponent(c.id)}`)).map((r) => r.data).sort((a, b) => String(a.em).localeCompare(String(b.em))).slice(-12);
            const r = await fetch(`${SB}/functions/v1/agente`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": seg }, body: JSON.stringify({ acao: "igResposta", nome: c.data.nome || c.data.username || "", historico: hist }) });
            const j = await r.json().catch(() => ({})) as Record<string, any>;
            if (j.humano || !j.texto) { await gravar("ig_conversas", c.id, { ...c.data, agente: "humano", status: "atendimento", agRespEm: new Date().toISOString() }); saida.push("direct: passou p/ você " + c.id); continue; }
            const mr = await ig(`/${caixa(tk)}/messages`, tk.pt, { method: "POST", body: JSON.stringify({ recipient: { id: c.id }, message: { text: String(j.texto) } }) });
            await salvarMsg(tk.uid, { mid: mr.message_id || "crm_" + Date.now(), de: "eu", texto: String(j.texto), em: new Date().toISOString(), contato: c.id }, null);
            const at = (await ler("ig_conversas", `&id=eq.${encodeURIComponent(c.id)}`))[0]?.data || c.data; await gravar("ig_conversas", c.id, { ...at, agRespEm: new Date().toISOString(), agente: at.agente || "ativo" });
            saida.push("direct respondido " + c.id);
          }
        }
      } catch (e) { saida.push("direct auto: " + (e as Error).message); }
      const ag = (await ler("ig_posts", "&data->>status=eq.agendado")).filter((p) => p.data.quando && new Date(p.data.quando) <= new Date());
      for (const p of ag.slice(0, 2)) { try { await publicar(p.id, tk); saida.push("publicado " + p.id); } catch (e) { saida.push("erro " + (e as Error).message); } }
      return json({ ok: true, log: saida });
    }
    // 5) Ações do CRM (somente o dono logado)
    const u = await fetch(`${SB}/auth/v1/user`, { headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" } });
    if (!u.ok || (await u.json()).id !== DONO) return json({ error: "Não autorizado." }, 401);
    const c = await req.json().catch(() => ({})) as Record<string, any>;
    const acao = String(c.acao || "");
    if (acao === "config") return json({ configurado: !!APP_SECRET, appId: APP_ID, configId: CONFIG_ID, redirect: REDIRECT, webhook: REDIRECT, verifyToken: await verifyToken(), escopos: ESCOPOS.split(",") });
    if (acao === "login") {
      if (!APP_SECRET) return json({ error: "Falta colocar a Chave Secreta do app (IG_APP_SECRET) nos segredos do Supabase." }, 400);
      const state = crypto.randomUUID().replace(/-/g, "");
      await gravar("ig_priv", "state", { state, em: new Date().toISOString() });
      return json({ url: `https://www.facebook.com/${GV}/dialog/oauth?client_id=${APP_ID}&config_id=${CONFIG_ID}&redirect_uri=${encodeURIComponent(REDIRECT)}&response_type=code&override_default_response_type=true&auth_type=rerequest&state=${state}` });
    }
    if (acao === "desconectar") { await apagar("ig_priv", "conta"); await apagar("ig_conta", "conta"); await log("conexao", "Conta desconectada"); return json({ ok: true }); }
    const tk = await token(); if (!tk) return json({ error: "Nenhuma conta do Instagram conectada." }, 400);
    if (acao === "sincronizar") {
      const r: Record<string, unknown> = {};
      try { r.mensagens = await sincronizar(tk); } catch (e) { r.erroMensagens = (e as Error).message; }
      try { r.comentarios = await sincComentarios(tk); } catch (e) { r.erroComentarios = (e as Error).message; }
      const me = await ig(`/${tk.uid}?fields=username,name,profile_picture_url,followers_count,follows_count,media_count`, tk.t).catch(() => null);
      if (me) { const ca = (await ler("ig_conta", "&id=eq.conta"))[0]?.data || {}; await gravar("ig_conta", "conta", { ...ca, username: me.username, nome: me.name || ca.nome, foto: me.profile_picture_url || ca.foto, seguidores: me.followers_count || 0, seguindo: me.follows_count || 0, posts: me.media_count || 0, sincEm: new Date().toISOString() }); }
      return json({ ok: true, ...r });
    }
    if (acao === "enviar") {
      const conv = (await ler("ig_conversas", `&id=eq.${encodeURIComponent(c.contato)}`))[0]?.data;
      if (!conv) return json({ error: "Conversa não encontrada." }, 404);
      if (!conv.ultimaContatoEm || Date.now() - new Date(conv.ultimaContatoEm).getTime() > 24 * 3600e3) return json({ error: "Fora da janela de 24h: pelas regras da Meta, só dá para responder até 24h depois da última mensagem da pessoa." }, 400);
      const texto = String(c.texto || "").trim().slice(0, 1000); if (!texto) return json({ error: "Mensagem vazia." }, 400);
      const r = await ig(`/${caixa(tk)}/messages`, tk.pt, { method: "POST", body: JSON.stringify({ recipient: { id: c.contato }, message: { text: texto } }) });
      await salvarMsg(tk.uid, { mid: r.message_id || "crm_" + Date.now(), de: "eu", texto, em: new Date().toISOString(), contato: c.contato }, null);
      return json({ ok: true });
    }
    if (acao === "responderComentario") {
      const texto = String(c.texto || "").trim().slice(0, 2200); if (!texto) return json({ error: "Resposta vazia." }, 400);
      const r = await ig(`/${c.id}/replies`, tk.t, { method: "POST", body: JSON.stringify({ message: texto }) });
      const cm = (await ler("ig_coments", `&id=eq.${c.id}`))[0]?.data || {};
      await gravar("ig_coments", c.id, { ...cm, respondido: true, respostas: [...(cm.respostas || []), { id: r.id, texto, username: "você", em: new Date().toISOString() }] });
      return json({ ok: true });
    }
    if (acao === "privadoComentario") {
      const texto = String(c.texto || "").trim().slice(0, 1000);
      await ig(`/${caixa(tk)}/messages`, tk.pt, { method: "POST", body: JSON.stringify({ recipient: { comment_id: c.id }, message: { text: texto } }) });
      return json({ ok: true });
    }
    if (acao === "referencias") return json(await referencias(tk, Array.isArray(c.contas) ? c.contas.map(String) : String(c.contas || "").split(/[\s,;]+/)));
    if (acao === "hashtag") { try { return json(await hashtag(tk, String(c.tag || ""))); } catch (e) { const m = (e as Error).message; return json({ posts: [], erros: [/permiss|#10|200/i.test(m) ? "A Meta ainda não liberou a busca por hashtag para este app (recurso Instagram Public Content Access)." : m] }); } }
    if (acao === "insights") return json(await insights(tk, Math.max(7, Math.min(90, Number(c.dias) || 30))));
    if (acao === "publicar") { const link = await publicar(String(c.id), tk); return json({ ok: true, link }); }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
