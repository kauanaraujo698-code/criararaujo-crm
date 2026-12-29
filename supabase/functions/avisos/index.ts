// Edge Function "avisos" – notificações no celular/computador com o CRM fechado (Web Push) e backup semanal.
// Roda a cada 3 minutos pelo pg_cron (cabeçalho x-agente = token em registros col ag_cron) ou pelo dono no CRM.
// Publique com "Verify JWT" DESLIGADO. As chaves VAPID ficam em registros (col push_cfg, id vapid).
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const SB = Deno.env.get("SUPABASE_URL")!;
const DONO = (Deno.env.get("CRM_DONOS") || "3ae26244-1f4c-4b94-998f-bd39fabe914e").split(",")[0].trim();
function chave(): string {
  try { const v = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")).find((x) => typeof x === "string" && x); if (v) return v as string; } catch { /* antiga */ }
  return Deno.env.get("SUPABASE_" + "SERVICE_ROLE_KEY") || "";
}
const K = chave();
const H: Record<string, string> = K.startsWith("sb_") ? { apikey: K, "Content-Type": "application/json" } : { apikey: K, Authorization: "Bearer " + K, "Content-Type": "application/json" };
type Row = { id: string; data: Record<string, any> };
async function ler(col: string, extra = ""): Promise<Row[]> {
  const r = await fetch(`${SB}/rest/v1/registros?select=id,data&user_id=eq.${DONO}&col=eq.${col}${extra}`, { headers: H });
  return r.ok ? await r.json() : [];
}
async function gravar(col: string, id: string, data: unknown) {
  await fetch(`${SB}/rest/v1/registros?on_conflict=user_id,col,id`, { method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: DONO, col, id, data, atualizado: new Date().toISOString() }) });
}
async function apagar(col: string, id: string) { await fetch(`${SB}/rest/v1/registros?user_id=eq.${DONO}&col=eq.${col}&id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: H }); }

// ---------- Web Push (RFC 8291 + VAPID RFC 8292) ----------
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const junta = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const txt = (s: string) => new TextEncoder().encode(s);
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
export async function cifrar(payload: Uint8Array, p256dh: string, auth: string) {
  const ua = deB64u(p256dh), sec = deB64u(auth);
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, par.privateKey, 256));
  const ikm = await hkdf(sec, ecdh, junta(txt("WebPush: info\0"), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, txt("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, txt("Content-Encoding: nonce\0"), 12);
  const ck = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, ck, junta(payload, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return junta(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
async function vapidJwt(aud: string, jwk: JsonWebKey) {
  const k = await crypto.subtle.importKey("jwk", { ...jwk, key_ops: ["sign"], ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const h = b64u(txt(JSON.stringify({ typ: "JWT", alg: "ES256" }))), p = b64u(txt(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:contato@criararaujo.com.br" })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, txt(h + "." + p)));
  return h + "." + p + "." + b64u(sig);
}
async function push(sub: Record<string, any>, msg: Record<string, unknown>, vapid: { jwk: JsonWebKey; pub: string }) {
  const corpo = await cifrar(txt(JSON.stringify(msg)), sub.keys.p256dh, sub.keys.auth);
  const jwt = await vapidJwt(new URL(sub.endpoint).origin, vapid.jwk);
  const r = await fetch(sub.endpoint, { method: "POST", headers: { Authorization: `vapid t=${jwt}, k=${vapid.pub}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" }, body: corpo });
  return r.status;
}
async function enviarTodos(msgs: Record<string, unknown>[], log: string[]) {
  if (!msgs.length) return;
  const vapid = (await ler("push_cfg", "&id=eq.vapid"))[0]?.data as { jwk: JsonWebKey; pub: string } | undefined;
  if (!vapid) return log.push("sem chaves VAPID");
  const subs = await ler("push_subs");
  for (const s of subs) {
    for (const m of msgs.slice(0, 6)) {
      try { const st = await push(s.data, m, vapid); if (st === 404 || st === 410) { await apagar("push_subs", s.id); break; } if (st >= 300) log.push("push " + st); } catch (e) { log.push("push erro " + (e as Error).message); }
    }
    if (msgs.length > 6) try { await push(s.data, { t: `Mais ${msgs.length - 6} avisos no CRM`, b: "Abra o CRM para ver tudo.", u: "#hoje", tag: "mais" }, vapid); } catch { /* ok */ }
  }
  log.push(`${msgs.length} aviso(s) para ${subs.length} aparelho(s)`);
}

// ---------- WhatsApp pessoal (avisos + assistente) ----------
async function waha(path: string, init: RequestInit = {}) {
  const base = (Deno.env.get("WAHA_URL") || "").replace(/\/+$/, ""), key = Deno.env.get("WAHA_API_KEY") || "";
  const r = await fetch(base + path, { ...init, headers: { "X-Api-Key": key, "Content-Type": "application/json", Accept: "application/json" }, signal: AbortSignal.timeout(25000) });
  return { ok: r.ok, j: await r.json().catch(() => ({})) as Record<string, any> };
}
const soDig = (x: unknown) => String(x || "").replace(/\D/g, "");
async function zapChat(cfg: Record<string, any>) {
  let num = soDig(cfg.zap?.numero).replace(/^0+/, ""); if (!num) return "";
  if (!num.startsWith("55")) num = "55" + num;
  const st = (await ler("push_estado", "&id=eq.zap"))[0]?.data || {};
  if (st.numero === num && st.chatId) return st.chatId as string;
  for (const t of [num, num.length === 13 ? num.slice(0, 4) + num.slice(5) : num.slice(0, 4) + "9" + num.slice(4)]) {
    const ex = await waha(`/api/contacts/check-exists?phone=${t}&session=default`);
    if (ex.ok && ex.j.numberExists !== false) { const c = String(ex.j.chatId || t + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"); await gravar("push_estado", "zap", { numero: num, chatId: c }); return c; }
  }
  return "";
}
async function zapEnviar(cfg: Record<string, any>, texto: string) {
  const chatId = await zapChat(cfg); if (!chatId) throw new Error("WhatsApp pessoal não encontrado");
  const r = await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: "default", chatId, text: texto.slice(0, 4000) }) });
  if (!r.ok) throw new Error("WhatsApp: " + JSON.stringify(r.j).slice(0, 120));
  const x = r.j, id = typeof x.id === "string" ? x.id : (x.id?._serialized || (x.key?.id && `true_${x.key.remoteJid}_${x.key.id}`) || "crm_" + Date.now().toString(36));
  await gravar("wa_msgs", String(id).replace(/@s\.whatsapp\.net/, "@c.us"), { chatId, de: "eu", texto, em: new Date().toISOString(), crm: true });
}
const MODELOS = (Deno.env.get("GEMINI_MODEL") || "gemini-flash-lite-latest,gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map((s) => s.trim()).filter(Boolean);
// ---------- Central de IA (orquestrador multi-IA); se falhar, cai no Gemini direto ----------
let TOK_CENTRAL = "";
async function central(system: string, messages: { role: string; content: string }[], opts: Record<string, unknown>): Promise<string> {
  if (!TOK_CENTRAL) TOK_CENTRAL = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
  if (!TOK_CENTRAL) throw new Error("sem token");
  const r = await fetch(`${SB}/functions/v1/ia`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": TOK_CENTRAL }, body: JSON.stringify({ system, messages, ...opts }), signal: AbortSignal.timeout(80000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.text) throw new Error(j.error || "central " + r.status);
  return String(j.text);
}
const jsonDe = (t: string) => { const a = t.indexOf("{"), b = t.lastIndexOf("}"); return JSON.parse(t.slice(a, b + 1)); };
async function gemini(system: string, user: string) {
  try { return (await central(system, [{ role: "user", content: user }], { max: 2048, origem: "assistente WhatsApp" })).trim(); } catch (e) { console.error("central", (e as Error).message); }
  const key = Deno.env.get("GEMINI_API_KEY"); if (!key) throw new Error("sem IA");
  for (const m of MODELOS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(40000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 2048 } }) }).catch(() => null);
    if (!r || !r.ok) continue;
    const j = await r.json().catch(() => ({}));
    const t = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").trim();
    if (t) return t;
  }
  throw new Error("IA indisponível");
}
async function retrato() {
  const { dia } = br(), mes = dia.slice(0, 7);
  const [cfgR, cli, trabs, pags, agenda, desp, posts, avs, fila, chats, contratos, briefs] = await Promise.all(["config", "clientes", "trabalhos", "pagamentos", "agenda", "despesas", "posts", "avaliacoes", "ag_fila", "wa_chats", "contratos", "briefings"].map((c) => ler(c)));
  const tarefas = await ler("tarefas");
  const cerebro = await ler("cerebro");
  const cfg = cfgR[0]?.data || {};
  const cols: string[][] = Array.isArray(cfg.colunas) && cfg.colunas.length ? cfg.colunas : [["afazer", "Pré-produção"], ["andamento", "Gravação / produção"], ["revisao", "Edição / revisão"], ["concluido", "Entregue"]];
  const nome = (id: string) => { const d = cli.find((c) => c.id === id)?.data; if (!d) return "—"; return d.empresa && d.empresa !== d.nome ? `${d.empresa} (${d.nome})` : (d.nome || d.empresa || "—"); };
  const v = (x: unknown) => Number(x) || 0;
  const recMes = pags.filter((p) => p.data.status === "pago" && String(p.data.pagoEm || p.data.vencimento || "").startsWith(mes)).reduce((s, p) => s + v(p.data.valor), 0);
  const despMes = desp.filter((d) => d.data.recorrente === "mensal" ? String(d.data.data || "").slice(0, 7) <= mes : String(d.data.data || "").startsWith(mes)).reduce((s, d) => s + v(d.data.valor), 0);
  const L: string[] = [`HOJE: ${dia} (${br().wd})`, `FINANCEIRO DO MÊS: recebido ${money(recMes)}; despesas ${money(despMes)}; lucro ${money(recMes - despMes)}`];
  L.push("PAGAMENTOS EM ABERTO (cliente | descrição | valor | vencimento):", ...pags.filter((p) => p.data.status !== "pago").sort((a, b) => String(a.data.vencimento).localeCompare(String(b.data.vencimento))).slice(0, 60).map((p) => `- [pag:${p.id}] ${nome(p.data.clienteId)} | ${p.data.descricao || ""} | ${money(p.data.valor)} | ${fd(p.data.vencimento)}${p.data.vencimento && p.data.vencimento < dia ? " (ATRASADO)" : ""}`));
  L.push("PAGAMENTOS RECEBIDOS RECENTES (cliente | descrição | valor | pago em):", ...pags.filter((p) => p.data.status === "pago").sort((a, b) => String(b.data.pagoEm || "").localeCompare(String(a.data.pagoEm || ""))).slice(0, 25).map((p) => `- [pag:${p.id}] ${nome(p.data.clienteId)} | ${p.data.descricao || ""} | ${money(p.data.valor)} | ${fd(p.data.pagoEm)}`));
  L.push("AGENDA (próximos 14 dias e últimos 3):", ...agenda.filter((e) => e.data.data && e.data.data >= addD(dia, -3) && e.data.data <= addD(dia, 14)).sort((a, b) => (a.data.data + (a.data.hora || "")).localeCompare(b.data.data + (b.data.hora || ""))).map((e) => `- ${fd(e.data.data)} ${e.data.hora || ""} | ${e.data.titulo}${e.data.clienteId ? " | " + nome(e.data.clienteId) : ""}${e.data.local ? " | " + e.data.local : ""}`));
  L.push("TRABALHOS (título | cliente | etapa | prazo | valor):", ...trabs.slice(0, 80).map((t) => `- [trab:${t.id}] ${t.data.titulo} | ${nome(t.data.clienteId)} | ${(cols.find((c) => c[0] === t.data.status) || cols[0])[1]} | ${t.data.prazo ? fd(t.data.prazo) : "sem prazo"} | ${money(t.data.valor)}`));
  const ET: Record<string, string> = { lead: "Lead", contato: "Contato feito", proposta: "Proposta enviada", negociacao: "Negociação", fechado: "Cliente ativo", perdido: "Perdido" };
  L.push("CLIENTES (nome | etapa do funil | telefone | origem):", ...cli.slice(0, 120).map((c) => `- [cli:${c.id}] ${nome(c.id)} | ${ET[c.data.etapa] || c.data.etapa || "Lead"} | ${c.data.telefone || ""} | ${c.data.origem || ""}`));
  L.push(`POSTS AGUARDANDO APROVAÇÃO: ${posts.filter((p) => p.data.status === "aprovacao").map((p) => p.data.titulo + " (" + nome(p.data.clienteId) + ")").join("; ") || "nenhum"}`);
  L.push(`POSTS COM AJUSTE PEDIDO: ${posts.filter((p) => p.data.status === "ajustar").map((p) => p.data.titulo + " (" + nome(p.data.clienteId) + "): " + (p.data.comentario || "")).join("; ") || "nenhum"}`);
  L.push(`AVALIAÇÕES: ${avs.map((a) => nome(a.data.clienteId) + " " + a.data.nota + "/10" + (a.data.comentario ? " “" + a.data.comentario + "”" : "")).join("; ") || "nenhuma"}`);
  L.push(`BRIEFINGS RESPONDIDOS: ${briefs.filter((b) => b.data.respondidoEm).map((b) => nome(b.data.clienteId) + " em " + fd(b.data.respondidoEm)).join("; ") || "nenhum"}`);
  if (cerebro.length) L.push("CÉREBRO DO NEGÓCIO (conhecimento do dono, por seção):", ...cerebro.filter((r) => String(r.data.texto || "").trim()).map((r) => `- [${r.id}] ${r.data.titulo || r.id}: ${String(r.data.texto).replace(/\s+/g, " ").slice(0, 600)}`));
  L.push(`CONTRATOS: ${contratos.map((c) => `[ct:${c.id}] ` + (c.data.titulo || c.data.modelo || "Contrato") + " | " + nome(c.data.clienteId) + " | " + (c.data.status || "")).join("; ") || "nenhum"}`);
  const ag = chats.filter((c) => c.data.agente);
  L.push(`AGENTE DE PROSPECÇÃO: ${cfg.agente?.ativo ? "ligado" : "desligado"}; fila aguardando envio ${fila.filter((f) => f.data.status === "pronto").length}; para aprovar ${fila.filter((f) => f.data.status === "aprovar").length}; enviados no total ${fila.filter((f) => f.data.status === "enviado").length}; conversas: ${ag.map((c) => (c.data.nome || c.id.split("@")[0]) + " (" + c.data.agente + ")").join("; ") || "nenhuma"}`);
  L.push(`WHATSAPP COM MENSAGENS NÃO LIDAS: ${chats.filter((c) => c.data.naoLidas > 0 && c.data.ultimaDe === "contato").slice(0, 20).map((c) => (c.data.clienteId ? nome(c.data.clienteId) : c.data.nome || c.id.split("@")[0]) + ": “" + String(c.data.ultima || "").slice(0, 80) + "”").join("; ") || "nenhuma"}`);
  L.push("TAREFAS (pendentes e as dos últimos 3 dias):", ...tarefas.filter((t) => !t.data.feita || String(t.data.data || "") >= addD(dia, -3)).sort((a, b) => (String(a.data.data) + (a.data.hora || "")).localeCompare(String(b.data.data) + (b.data.hora || ""))).slice(0, 80).map((t) => `- [tar:${t.id}] ${fd(t.data.data)}${t.data.hora ? " " + t.data.hora : ""} | ${t.data.titulo} | ${t.data.feita ? "FEITA" : String(t.data.data) < dia ? "PENDENTE (atrasada)" : "pendente"}`));
  L.push("ETAPAS DO KANBAN DE TRABALHOS (chave = nome): " + cols.map((c) => c[0] + " = " + c[1]).join("; "));
  return { txt: L.join("\n").slice(0, 60000), cfg, cli, pags, trabs, cols, tarefas };
}
const addD = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
async function geminiJson(system: string, contents: { role: string; parts: { text: string }[] }[]) {
  try { return jsonDe(await central(system, contents.map((c) => ({ role: c.role === "model" ? "assistant" : "user", content: c.parts.map((p) => p.text).join("\n") })), { formato: "json", max: 2048, tarefa: "conversa", origem: "assistente WhatsApp" })); } catch (e) { console.error("central", (e as Error).message); }
  const key = Deno.env.get("GEMINI_API_KEY"); if (!key) throw new Error("sem IA");
  for (const m of MODELOS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(40000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.75, maxOutputTokens: 2048, responseMimeType: "application/json" } }) }).catch(() => null);
    if (!r || !r.ok) continue;
    const j = await r.json().catch(() => ({}));
    const t = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
    try { const a = t.indexOf("{"), b = t.lastIndexOf("}"); return JSON.parse(t.slice(a, b + 1)); } catch { /* próximo */ }
  }
  throw new Error("IA indisponível");
}
const uidA = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function executar(a: Record<string, any>, ctx: Awaited<ReturnType<typeof retrato>>) {
  const agora = new Date().toISOString(), { dia } = br();
  const sa = (x: unknown) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const bi = (x: string) => { const r: string[] = []; for (let i = 0; i < x.length - 1; i++) r.push(x.slice(i, i + 2)); return r; };
  const dice = (x: string, y: string) => { const A = bi(x), B = bi(y); if (!A.length || !B.length) return 0; let n = 0; const C = [...B]; for (const p of A) { const k = C.indexOf(p); if (k >= 0) { n++; C.splice(k, 1); } } return 2 * n / (A.length + B.length); };
  const cl = (id: string) => {
    const k = String(id || "").replace(/^cli:/, "").trim(); if (!k) return undefined;
    const porId = ctx.cli.find((c) => c.id === k); if (porId) return porId;
    const q = sa(k); let best: any, nota = 0;
    for (const c of ctx.cli) for (const nm of [c.data.nome, c.data.empresa].map(sa).filter(Boolean)) {
      const sc = nm === q ? 1 : nm.includes(q) || q.includes(nm) ? 0.9 : Math.max(dice(q, nm), ...nm.split(" ").filter((w: string) => w.length > 2).map((w: string) => dice(q, w) * 0.95));
      if (sc > nota) { nota = sc; best = c; }
    }
    return nota >= 0.68 ? best : undefined;
  };
  if (!a.clienteId && a.cliente) a.clienteId = a.cliente;
  { const c = cl(a.clienteId); if (c) a.clienteId = c.id; }
  const tipo = String(a.tipo || "");
  if (tipo === "agendar") {
    const c = cl(String(a.clienteId || "").replace(/^cli:/, "")); if (!c) throw new Error("cliente não encontrado");
    let chatId = ""; const fim = soDig(c.data.telefone).slice(-8);
    const ch = fim ? (await ler("wa_chats")).find((x) => x.id.replace(/\D/g, "").endsWith(fim)) : undefined;
    if (ch) chatId = ch.id; else { let n = soDig(c.data.telefone); if (!n) throw new Error("cliente sem telefone"); if (!n.startsWith("55")) n = "55" + n; chatId = n + "@c.us"; }
    const q = String(a.quando || ""); const quando = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(q) ? q : q + ":00-03:00"); if (isNaN(+quando)) throw new Error("horário inválido");
    if (+quando < Date.now()) throw new Error("esse horário já passou");
    await gravar("wa_agendadas", "ag_" + uidA(), { chatId, texto: String(a.texto || "").trim(), quando: quando.toISOString(), status: "pendente", criado: agora, porWhats: true });
    return `⏰ Agendado para ${quando.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} – ${c.data.empresa || c.data.nome} ✅`;
  }
  if (tipo === "mensagem") {
    const c = cl(a.clienteId); if (!c) throw new Error("cliente não encontrado");
    const texto = String(a.texto || "").trim(); if (!texto) throw new Error("mensagem vazia");
    let chatId = ""; const fim = soDig(c.data.telefone).slice(-8);
    const ch = fim ? (await ler("wa_chats")).find((x) => x.id.replace(/\D/g, "").endsWith(fim)) : undefined;
    if (ch) chatId = ch.id; else { let n = soDig(c.data.telefone); if (!n) throw new Error(`*${c.data.nome}* está sem telefone no CRM`); if (!n.startsWith("55")) n = "55" + n; chatId = n + "@c.us"; }
    const id = "ag_" + uidA();
    await gravar("wa_agendadas", id, { chatId, texto, quando: agora, status: "pendente", criado: agora, porWhats: true });
    const lg: string[] = []; await enviarAgendadas(lg);
    const st = (await ler("wa_agendadas", `&id=eq.${id}`))[0]?.data;
    if (st?.status !== "enviada") throw new Error("o WhatsApp não enviou" + (st?.erro ? ` (${String(st.erro).slice(0, 80)})` : ""));
    return `📤 Mandei pro *${c.data.nome || c.data.empresa}*:\n\n${texto}`;
  }
  if (tipo === "cerebro") {
    const SEC: Record<string, string> = { empresa: "Sobre a empresa", servicos: "Serviços e preços", publico: "Público e nichos", tom: "Tom de voz", regras: "Regras do agente", objecoes: "Objeções e respostas", faq: "Perguntas frequentes", processos: "Processos", metas: "Metas e prioridades", notas: "Anotações" };
    const sec = SEC[String(a.secao)] ? String(a.secao) : "notas"; const atual = (await ler("cerebro", `&id=eq.${sec}`))[0]?.data || { titulo: SEC[sec], texto: "" };
    const linha = String(a.texto || "").trim(); if (!linha) throw new Error("nada para anotar");
    await gravar("cerebro", sec, { ...atual, titulo: atual.titulo || SEC[sec], texto: (String(atual.texto || "").trim() + "\n• " + linha).trim(), atualizado: agora, porWhats: true });
    return `🧠 Anotado no Cérebro (${SEC[sec]}) ✅`;
  }
  if (tipo === "documento") {
    const tok = (await ler("ag_cron", "&id=eq.token"))[0]?.data?.token;
    const corpo = { tipo: a.doc || "recibo", pagamentoId: a.pagamentoId ? String(a.pagamentoId).replace(/^pag:/, "") : undefined, clienteId: a.clienteId ? String(a.clienteId).replace(/^cli:/, "") : undefined, cliente: a.cliente, valor: a.valor, descricao: a.descricao, data: a.data, metodo: a.metodo, contratoId: a.contratoId ? String(a.contratoId).replace(/^ct:/, "") : undefined, modelo: a.modelo, vars: a.vars };
    const r = await fetch(`${SB}/functions/v1/documentos`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": String(tok) }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(60000) });
    const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || "não consegui gerar o PDF");
    return `📄 PDF enviado: ${j.nome}`;
  }
  if (tipo === "receber") {
    const p = a.pagamentoId && ctx.pags.find((x) => x.id === a.pagamentoId);
    if (p) { await gravar("pagamentos", p.id, { ...p.data, status: "pago", pagoEm: a.data || dia, metodo: a.metodo || p.data.metodo || "Pix" }); return `Pagamento marcado como recebido ✅`; }
    if (!cl(a.clienteId)) throw new Error("cliente não encontrado");
    await gravar("pagamentos", uidA(), { clienteId: a.clienteId, descricao: a.descricao || "Pagamento", valor: Number(a.valor) || 0, status: "pago", vencimento: a.data || dia, pagoEm: a.data || dia, metodo: a.metodo || "Pix", criado: agora });
    return "Recebimento registrado ✅";
  }
  if (tipo === "cobranca") { if (!cl(a.clienteId)) throw new Error("cliente não encontrado"); await gravar("pagamentos", uidA(), { clienteId: a.clienteId, descricao: a.descricao || "Pagamento", valor: Number(a.valor) || 0, status: "pendente", vencimento: a.data || dia, criado: agora }); return "Lançamento a receber criado ✅"; }
  if (tipo === "compromisso") { await gravar("agenda", uidA(), { titulo: a.titulo || "Compromisso", tipo: a.categoria || "reuniao", data: a.data || dia, hora: /^\d{2}:\d{2}$/.test(a.hora || "") ? a.hora : "", duracao: Number(a.duracao) || 60, clienteId: cl(a.clienteId) ? a.clienteId : "", local: a.local || "", obs: a.obs || "", criado: agora }); return "Compromisso na agenda ✅ (já vai pro Google Agenda)"; }
  if (tipo === "cliente") { await gravar("clientes", uidA(), { nome: a.nome, empresa: a.empresa || a.nome, telefone: a.telefone || "", email: a.email || "", etapa: a.etapa || "lead", origem: a.origem || "WhatsApp", obs: a.obs || "", criado: agora }); return "Cliente cadastrado ✅"; }
  if (tipo === "despesa") { await gravar("despesas", uidA(), { descricao: a.descricao || "Despesa", valor: Number(a.valor) || 0, data: a.data || dia, categoria: a.categoria || "Outros", recorrente: a.recorrente ? "mensal" : "", clienteId: cl(a.clienteId) ? a.clienteId : "", criado: agora }); return "Despesa lançada ✅"; }
  if (tipo === "nota") { if (!cl(a.clienteId)) throw new Error("cliente não encontrado"); await gravar("notas", uidA(), { clienteId: a.clienteId, texto: a.texto || "", criado: agora }); return "Anotação salva no cliente ✅"; }
  if (tipo === "etapa") { const c = cl(a.clienteId); if (!c) throw new Error("cliente não encontrado"); await gravar("clientes", c.id, { ...c.data, etapa: a.etapa }); return "Etapa do funil atualizada ✅"; }
  if (tipo === "trabalho") {
    const t = a.trabalhoId && ctx.trabs.find((x) => x.id === a.trabalhoId);
    if (t) { const d: Record<string, any> = { ...t.data }; if (a.status) { d.status = a.status; d.concluidoEm = a.status === "concluido" ? (d.concluidoEm || dia) : ""; } if (a.prazo) d.prazo = a.prazo; if (a.valor) d.valor = Number(a.valor); await gravar("trabalhos", t.id, d); return "Trabalho atualizado ✅"; }
    if (!cl(a.clienteId)) throw new Error("cliente não encontrado");
    await gravar("trabalhos", uidA(), { clienteId: a.clienteId, titulo: a.titulo || "Trabalho", servico: a.servico || "", status: a.status || ctx.cols[0][0], prazo: a.prazo || "", valor: Number(a.valor) || 0, prioridade: "media", criado: agora }); return "Trabalho criado ✅";
  }
  throw new Error("ação desconhecida");
}
async function perguntar(texto: string, log: string[], voz = false) {
  const ctx = await retrato(); const { txt, cfg } = ctx;
  if (!cfg.zap?.assistente) return;
  const chatId = await zapChat(cfg);
  const pend = (await ler("push_estado", "&id=eq.pendente"))[0]?.data;
  const valida = pend && pend.acao && Date.now() - new Date(pend.em).getTime() < 15 * 60000;
  let resp = "";
  if (valida && /^\s*(sim|s|isso|ok|pode|confirma(do)?|confirmo|manda|bora|fechou|pode sim|isso mesmo|certo)\b/i.test(texto)) {
    try { resp = await executar(pend.acao, ctx); } catch (e) { resp = "Não consegui registrar: " + (e as Error).message + ". Pode me passar de novo?"; }
    await apagar("push_estado", "pendente");
  } else if (valida && /^\s*(n[ãa]o|nao|cancela|esquece|errado|deixa)\b/i.test(texto)) {
    await apagar("push_estado", "pendente"); resp = "Beleza, cancelei. Nada foi registrado.";
  } else {
    const hist = chatId ? (await ler("wa_msgs", `&data->>chatId=eq.${encodeURIComponent(chatId)}&order=data->>em.desc&limit=14`)).map((r) => r.data).filter((m) => m.texto).reverse() : [];
    const contents = hist.slice(-12).map((m) => ({ role: m.de === "eu" ? "model" : "user", parts: [{ text: String(m.texto).slice(0, 1500) }] }));
    if (!contents.length || contents[contents.length - 1].role !== "user" || contents[contents.length - 1].parts[0].text !== texto) contents.push({ role: "user", parts: [{ text: texto }] });
    while (contents.length && contents[0].role !== "user") contents.shift();
    const quem = (cfg.empresa?.rep || "Kauan").split(" ")[0];
    const sys = `Você é o braço direito do ${quem} (dono da ${cfg.empresa?.razao || "Criar Araújo"}) e conversa com ele no WhatsApp pessoal, consultando e registrando coisas no CRM dele.
JEITO DE FALAR: como um assistente esperto e próximo, natural e variado. NÃO cumprimente nem chame pelo nome em toda mensagem (nada de "Fala, ${quem}!" de novo); só responda direto, como numa conversa que já está rolando. Cumprimente apenas se ele cumprimentar. Frases curtas, sem formalidade, sem repetir a pergunta dele, sem frases de enchimento ("segue", "aqui está", "espero ter ajudado"). Use *negrito* (um asterisco) só em números e nomes-chave, listas com • quando houver 3+ itens, e no máximo 1 emoji quando fizer sentido. Datas dd/mm. Se ele pedir opinião ("tô bem esse mês?"), analise os números e dê sua leitura com sinceridade.
REGRAS: responda SOMENTE com base nos DADOS DO CRM; se não estiver lá, diga que não achou. Nunca invente valores, nomes ou datas.
AÇÕES: se ele pedir para criar/registrar/alterar algo e der para deduzir os dados, FAÇA na hora — não pergunte "quer que eu crie?". Só valores em dinheiro (receber, cobranca, despesa) pedem confirmação. Para as demais, preencha "acao" e use "feito" com uma frase curta dizendo o que você fez (ex.: "Criei o trabalho *Pack de posts e stories* da *Dheangellys* em Pré-produção ✅"). Para os de dinheiro, o "texto" é a pergunta de confirmação. Tipos e campos (use os ids entre colchetes dos DADOS):
- receber: {pagamentoId} se existir lançamento em aberto que bate; senão {clienteId, valor, descricao, data, metodo}
- cobranca (novo a receber): {clienteId, valor, descricao, data (vencimento)}
- compromisso: {titulo, data AAAA-MM-DD, hora HH:MM, duracao, clienteId?, local?, obs?, categoria: gravacao|reuniao|entrega|outro}
- cliente: {nome, telefone?, email?, etapa?, origem?, obs?}
- despesa: {descricao, valor, data, categoria (Ferramentas e assinaturas|Verba de anúncio|Freelancer / equipe|Equipamento|Transporte|Impostos e taxas|Outros), recorrente true/false, clienteId?}
- nota: {clienteId, texto}
- etapa: {clienteId, etapa: lead|contato|proposta|negociacao|fechado|perdido}
- trabalho: atualizar {trabalhoId, status? (chave do kanban), prazo?, valor?} ou criar {clienteId, titulo, servico?, prazo?, valor?}
- mensagem (MANDA AGORA uma mensagem de WhatsApp para o cliente, sem pedir confirmação — use quando ele disser "cobra o X", "manda lembrete pro X", "avisa o X", "fala pro X que…"): {clienteId, texto (a mensagem pronta para o CLIENTE, curta, no tom dele, sem assinatura formal; numa cobrança cite valor e vencimento dos DADOS)}. NUNCA escreva a mensagem do cliente só no "texto" para ele: para enviar, preencha a ação. Se ele pedir cobrança/lembrete E ainda não existir o lançamento, crie a cobranca e, depois de confirmada, mande a mensagem quando ele pedir.
- agendar (agenda uma mensagem de WhatsApp para um cliente/lead, sem pedir confirmação): {clienteId, texto (a mensagem pronta, no tom dele), quando: "AAAA-MM-DDTHH:MM" no horário de Brasília}. Se ele não disser a hora, use 09:00.
- cerebro (anota no Cérebro do CRM, sem pedir confirmação, quando ele disser "anota/guarda no cérebro…" ou passar uma regra/preço/informação do negócio para lembrar): {secao: empresa|servicos|publico|tom|regras|objecoes|faq|processos|metas|notas, texto}
- documento (gera o PDF e manda aqui no WhatsApp, sem pedir confirmação): {doc: recibo|comprovante|contrato, pagamentoId? (de PAGAMENTOS RECEBIDOS), clienteId?, valor?, descricao?, data?, metodo?, contratoId?, modelo? (trafego|social|audiovisual|site|marketing|pacote, para contrato NOVO), vars? (ex.: {"v_gestao":"1500","meses":"6","inicio":"2027-01-10"})}. Recibo/comprovante: use o pagamento recebido que bate; se ele disser valor e cliente sem lançamento, mande clienteId+valor+descricao. Contrato: se já existe para o cliente use contratoId; senão modelo + clienteId (+ vars que ele disser). No "texto" diga algo curto tipo "Gerando o recibo… já te mando o PDF".
TAREFAS DO DIA (sem pedir confirmação, grava direto): quando ele listar coisas para fazer ("hoje: ligar pro Lauro, editar vídeo do Jorge às 14h", "amanhã preciso mandar proposta"), devolva em "tarefas" cada item separado {titulo curto no infinitivo, data AAAA-MM-DD (padrão: hoje), hora HH:MM se ele disse}. Para marcar como feita ("feito o vídeo do Jorge", "já liguei pro Lauro") use "concluir" com os ids [tar:...]. Para adiar use "adiar":[{"id":"...","data":"AAAA-MM-DD"}]. Para apagar, "excluir":[ids]. No "texto", confirme de forma curta o que ficou registrado (pode listar).
ENTENDA O CONTEXTO: leia as mensagens anteriores da conversa; respostas curtas como "todos", "tem sim", "e ontem?" se referem ao assunto anterior — nunca responda "não entendi" se dá para deduzir pelo contexto. Se ainda assim for ambíguo, faça UMA pergunta objetiva com as opções.
Se faltar algo essencial (ex.: qual cliente, quando), pergunte em vez de montar a ação. Em clienteId use o id entre colchetes; se não achar o id, coloque o nome do cliente como ele escreveu (o sistema encontra mesmo com erro de digitação). Datas relativas ("quinta", "amanhã") calcule a partir de HOJE.
RESPONDA SÓ EM JSON: {"texto":"mensagem para ele","acao":null,"feito":"","tarefas":[],"concluir":[],"adiar":[],"excluir":[]} ou {"texto":"pedido de confirmação curto, ex.: Registro *R$ 600* recebidos da *Dheangellys* hoje (Pix)? Confirma?","acao":{"tipo":"...", ...campos}}

DADOS DO CRM:
${txt}`;
    try {
      const r = await geminiJson(sys, contents);
      resp = String(r.texto || "").trim();
      const agoraT = new Date().toISOString(), { dia: hj } = br();
      for (const t of (Array.isArray(r.tarefas) ? r.tarefas : []).slice(0, 20)) if (t && t.titulo) await gravar("tarefas", uidA(), { titulo: String(t.titulo).slice(0, 200), data: /^\d{4}-\d{2}-\d{2}$/.test(t.data || "") ? t.data : hj, hora: /^\d{2}:\d{2}$/.test(t.hora || "") ? t.hora : "", feita: false, origem: "WhatsApp", criado: agoraT });
      for (const id of (Array.isArray(r.concluir) ? r.concluir : [])) { const t = ctx.tarefas.find((x) => x.id === String(id).replace(/^tar:/, "")); if (t) await gravar("tarefas", t.id, { ...t.data, feita: true, feitaEm: agoraT }); }
      for (const a of (Array.isArray(r.adiar) ? r.adiar : [])) { const t = ctx.tarefas.find((x) => x.id === String(a?.id || "").replace(/^tar:/, "")); if (t && /^\d{4}-\d{2}-\d{2}$/.test(a.data || "")) await gravar("tarefas", t.id, { ...t.data, data: a.data, feita: false }); }
      for (const id of (Array.isArray(r.excluir) ? r.excluir : [])) { const t = ctx.tarefas.find((x) => x.id === String(id).replace(/^tar:/, "")); if (t) await apagar("tarefas", t.id); }
      if (r.acao && r.acao.tipo) {
        if (["receber", "cobranca", "despesa"].includes(String(r.acao.tipo))) { await gravar("push_estado", "pendente", { acao: r.acao, em: new Date().toISOString() }); if (!/confirm|\?\s*$/i.test(resp)) resp += "\n\nConfirma? (sim / não)"; }
        else { try { const feito = await executar(r.acao, ctx); if (r.acao.tipo === "documento") { resp = feito + " ✅"; } else if (r.acao.tipo === "mensagem") { resp = feito; } else resp = (r.feito ? String(r.feito) : resp.replace(/\s*confirma\??\s*$/i, "")).trim() + (/✅/.test(resp) ? "" : "\n" + feito); } catch (e) { resp = "Não consegui registrar: " + (e as Error).message + ". Me passa de novo?"; } }
      }
    } catch { resp = "A IA não respondeu agora 😕 tenta de novo em 1 minutinho."; }
    if (!resp) resp = "Não entendi bem. Pode falar de outro jeito?";
  }
  if (voz && resp) resp = `🎙️ _"${texto.slice(0, 160)}${texto.length > 160 ? "…" : ""}"_\n\n` + resp;
  resp = resp.replace(/\*\*(.+?)\*\*/g, "*$1*").replace(/^#+\s*/gm, "").replace(/^\s*[-*]\s+/gm, "• ");
  await zapEnviar(cfg, resp);
  log.push("assistente respondeu");
}

// ---------- comandos por voz ----------
async function transcreverAudio(path: string, mime: string) {
  const r = await fetch(`${SB}/storage/v1/object/wa-midia/${path.split("/").map(encodeURIComponent).join("/")}`, { headers: H });
  if (!r.ok) throw new Error("áudio não encontrado");
  const u = new Uint8Array(await r.arrayBuffer()); let b = ""; for (let i = 0; i < u.length; i += 32768) b += String.fromCharCode(...u.subarray(i, i + 32768));
  const tok = (await ler("ag_cron", "&id=eq.token"))[0]?.data?.token;
  const t = await fetch(`${SB}/functions/v1/ia`, { method: "POST", headers: { "Content-Type": "application/json", "x-agente": String(tok) }, body: JSON.stringify({ acao: "transcrever", audio: btoa(b), mime }), signal: AbortSignal.timeout(60000) });
  const j = await t.json().catch(() => ({})); if (!t.ok || j.error) throw new Error(j.error || "transcrição falhou");
  return String(j.texto || "").trim();
}
// ---------- mensagens agendadas ----------
async function enviarAgendadas(log: string[]) {
  const agora = new Date().toISOString();
  const L = (await ler("wa_agendadas", "&data->>status=eq.pendente")).filter((x) => String(x.data.quando) <= agora).slice(0, 5);
  for (const x of L) {
    try {
      const partes = String(x.data.texto || "").split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).slice(0, 4); let em = "";
      for (const [i, texto] of partes.entries()) {
        if (i) await new Promise((r) => setTimeout(r, 1200 + Math.random() * 1200));
        const r = await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: "default", chatId: x.data.chatId, text: texto.slice(0, 4000) }) });
        if (!r.ok) throw new Error("WhatsApp: " + JSON.stringify(r.j).slice(0, 120));
        const j = r.j, id = typeof j.id === "string" ? j.id : (j.id?._serialized || (j.key?.id && `true_${j.key.remoteJid}_${j.key.id}`) || "crm_" + uidA());
        em = new Date().toISOString(); await gravar("wa_msgs", String(id).replace(/@s\.whatsapp\.net/, "@c.us"), { chatId: x.data.chatId, de: "eu", texto, em, crm: true, agendada: true });
      }
      const ch = (await ler("wa_chats", `&id=eq.${encodeURIComponent(x.data.chatId)}`))[0];
      if (ch) await gravar("wa_chats", ch.id, { ...ch.data, ultima: partes[partes.length - 1], ultimaEm: em, ultimaDe: "eu" });
      await gravar("wa_agendadas", x.id, { ...x.data, status: "enviada", enviadaEm: em }); log.push("agendada enviada " + x.id);
    } catch (e) { await gravar("wa_agendadas", x.id, { ...x.data, status: "erro", erro: (e as Error).message }); }
  }
}
// ---------- automações de clientes: boas-vindas (onboarding), datas especiais e renovação de contrato ----------
const ONB_ITENS = "Logo em boa qualidade (PNG ou PDF)\nAcesso ao Instagram e Facebook da empresa\nFotos e vídeos do negócio e dos produtos\nCores e fontes da marca (se tiver)";
const tok36 = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
async function zapCliente(tel: string, partes: string[]) {
  let num = soDig(tel).replace(/^0+/, ""); if (!num.startsWith("55") && num.length >= 10) num = "55" + num; if (num.length < 12) throw new Error("telefone inválido");
  let chatId = "";
  for (const t of [num, num.length === 13 ? num.slice(0, 4) + num.slice(5) : num.slice(0, 4) + "9" + num.slice(4)]) { const ex = await waha(`/api/contacts/check-exists?phone=${t}&session=default`); if (ex.ok && ex.j.numberExists !== false) { chatId = String(ex.j.chatId || t + "@c.us").replace(/@s\.whatsapp\.net$/, "@c.us"); break; } }
  if (!chatId) throw new Error("número sem WhatsApp");
  for (const [i, texto] of partes.entries()) {
    if (i) await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1500));
    const r = await waha(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: "default", chatId, text: texto.slice(0, 4000) }) });
    if (!r.ok) throw new Error("WhatsApp: " + JSON.stringify(r.j).slice(0, 120));
    const x = r.j, id = typeof x.id === "string" ? x.id : (x.id?._serialized || (x.key?.id && `true_${x.key.remoteJid}_${x.key.id}`) || "crm_" + uidA());
    await gravar("wa_msgs", String(id).replace(/@s\.whatsapp\.net/, "@c.us"), { chatId, de: "eu", texto, em: new Date().toISOString(), crm: true });
  }
  return chatId;
}
const pNomeA = (s: string) => String(s || "").trim().split(/\s+/)[0] || "";
async function automacoesClientes(log: string[]) {
  const cfgR = (await ler("config"))[0]?.data || {}; const A = cfgR.autoCli || {}; const { dia, hm } = br();
  if (hm < "09:00" || hm > "19:00") return;
  const est = (await ler("push_estado", "&id=eq.autocli"))[0]?.data || {};
  const clientes = await ler("clientes"); const base = "https://crm.criararaujo.com.br/";
  // 1) boas-vindas: só para quem virou cliente depois que a automação foi ligada (os atuais ficam de fora)
  if (A.onboarding !== false) {
    if (!est.onbBase) { for (const c of clientes.filter((c) => c.data.etapa === "fechado" && !c.data.onb)) await gravar("clientes", c.id, { ...c.data, onb: { ignorado: true } }); est.onbBase = new Date().toISOString(); await gravar("push_estado", "autocli", est); return; }
    for (const c of clientes.filter((c) => c.data.etapa === "fechado" && !c.data.onb && c.data.telefone).slice(0, 2)) {
      const d = { ...c.data }; d.portalToken = d.portalToken || tok36(); d.briefToken = d.briefToken || tok36();
      const itens = String(A.onbItens || ONB_ITENS).split("\n").map((x) => x.trim()).filter(Boolean);
      const nome = pNomeA(d.responsavel || d.nome);
      const msg = String(A.onbMsg || "Oi, {nome}! Seja muito bem-vindo(a) à Criar Araújo 🎉 Que alegria começar esse trabalho com vocês!\n\nPra gente já sair produzindo, preciso de algumas coisinhas:\n{itens}\n\nResponde esse briefing rapidinho (5 min): {briefing}\n\nE aqui fica o seu portal, onde você acompanha tudo e manda os arquivos: {portal}")
        .replace(/\{nome\}/g, nome).replace(/\{empresa\}/g, d.empresa || d.nome).replace(/\{itens\}/g, itens.map((x) => "• " + x).join("\n")).replace(/\{briefing\}/g, base + "briefing.html?t=" + d.briefToken).replace(/\{portal\}/g, base + "portal.html?t=" + d.portalToken);
      try { await zapCliente(d.telefone, msg.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)); d.onb = { enviadoEm: new Date().toISOString(), itens: itens.map((t) => ({ t, ok: false })) }; log.push("boas-vindas: " + d.nome);
        try { await zapEnviar(cfgR, `🎉 *Boas-vindas enviadas para ${d.empresa || d.nome}*\nMandei o briefing, o portal e a lista do que ele precisa enviar. Te aviso se ele demorar.`); } catch { /* sem zap */ } }
      catch (e) { d.onb = { erro: (e as Error).message, em: new Date().toISOString() }; }
      await gravar("clientes", c.id, d);
    }
    // lembrete: 3 dias depois, se faltar coisa
    for (const c of clientes.filter((c) => c.data.onb?.enviadoEm && !c.data.onb.lembrado && !c.data.onb.completo)) {
      const o = c.data.onb; if (Date.now() - new Date(o.enviadoEm).getTime() < 3 * 864e5) continue;
      const falta = (o.itens || []).filter((x: any) => !x.ok).map((x: any) => x.t); const brief = (await ler("briefings", `&data->>clienteId=eq.${encodeURIComponent(c.id)}`)).some((b) => b.data.respondidoEm);
      if (!falta.length && brief) { await gravar("clientes", c.id, { ...c.data, onb: { ...o, completo: new Date().toISOString() } }); continue; }
      try { await zapEnviar(cfgR, `⏰ *${c.data.empresa || c.data.nome}* ainda não mandou tudo do início do trabalho:\n${falta.map((x: string) => "• " + x).join("\n")}${brief ? "" : "\n• Briefing"}\n\nVale dar um toque nele.`); } catch { /* sem zap */ }
      await gravar("clientes", c.id, { ...c.data, onb: { ...o, lembrado: new Date().toISOString() } });
    }
  }
  // 2) datas especiais (uma vez por dia)
  if (A.datas !== false && est.datasDia !== dia) {
    const md = dia.slice(5); const ano = +dia.slice(0, 4);
    for (const c of clientes.filter((c) => c.data.etapa === "fechado" && c.data.telefone)) {
      const d = c.data; const nome = pNomeA(d.responsavel || d.nome);
      if (d.aniversario && String(d.aniversario).slice(5, 10) === md) {
        try { await zapCliente(d.telefone, [String(A.msgAniv || "Feliz aniversário, {nome}! 🎉🎂").replace(/\{nome\}/g, nome), String(A.msgAniv2 || "Que seja um ano incrível, com muita saúde e muitas vendas! Um abraço de toda a equipe da Criar Araújo 🙌")]); log.push("aniversário: " + d.nome); } catch { /* sem whatsapp */ }
        try { await zapEnviar(cfgR, `🎂 Hoje é aniversário de *${d.responsavel || d.nome}* (${d.empresa || d.nome}). Já mandei os parabéns no WhatsApp dele.`); } catch { /* */ }
      }
      if (d.fundacao && String(d.fundacao).slice(5, 10) === md) {
        const anos = ano - +String(d.fundacao).slice(0, 4); const emp = d.empresa || d.nome;
        try { await zapCliente(d.telefone, [`Parabéns, ${nome}! 🎉 Hoje a ${emp} completa ${anos > 0 ? anos + (anos === 1 ? " ano" : " anos") : "mais um ano"}!`, "Que orgulho fazer parte dessa história. Bora comemorar com um post especial? Já tenho umas ideias 😉"]); } catch { /* */ }
        try { await zapEnviar(cfgR, `🏢 Hoje é aniversário da *${emp}* (${anos > 0 ? anos + " anos" : ""}). Mandei os parabéns.\n💡 Ideia de post: vídeo "${anos} anos em 30 segundos" com fotos antigas e atuais + agradecimento aos clientes.`); } catch { /* */ }
      }
    }
    est.datasDia = dia; await gravar("push_estado", "autocli", est);
  }
  // 3) renovação de contrato: avisa X dias antes de acabar o prazo
  if (A.renov !== false && est.renovDia !== dia) {
    const antes = Math.max(7, Number(A.renovDias) || 30);
    for (const ct of (await ler("contratos")).filter((x) => x.data.status !== "cancelado" && x.data.vars?.inicio && Number(x.data.vars?.meses) > 0 && !x.data.renovAvisado)) {
      const ini = new Date(String(ct.data.vars.inicio).slice(0, 10) + "T12:00:00Z"); if (isNaN(+ini)) continue;
      const fim = new Date(ini); fim.setUTCMonth(fim.getUTCMonth() + Number(ct.data.vars.meses)); const faltam = Math.round((+fim - Date.now()) / 864e5);
      if (faltam > antes || faltam < -3) continue;
      const c = clientes.find((x) => x.id === ct.data.clienteId)?.data || {}; const emp = c.empresa || c.nome || "cliente";
      const val = Number(ct.data.vars.v_gestao || ct.data.vars.v_mensal || ct.data.vars.v_total || 0);
      try { await zapEnviar(cfgR, `📑 *Contrato de ${emp} termina em ${fd(fim.toISOString())}* (${faltam} dias).\n\nSugestão: renovar por mais ${ct.data.vars.meses} meses${val ? ` e apresentar um pacote maior (ex.: de ${money(val)} para ${money(Math.round(val * 1.25))}/mês com mais conteúdo)` : " e apresentar um pacote maior"}.\nSe quiser, me peça aqui: "faz o contrato de renovação do ${emp}".`); log.push("renovação: " + emp); } catch { /* */ }
      await gravar("contratos", ct.id, { ...ct.data, renovAvisado: new Date().toISOString() });
    }
    est.renovDia = dia; await gravar("push_estado", "autocli", est);
  }
}

// ---------- tempo ----------
function br() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour === "24" ? "00" : p.hour}:${p.minute}`, wd: p.weekday };
}
const money = (v: unknown) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fd = (s: string) => String(s || "").slice(0, 10).split("-").reverse().join("/");

// ---------- o que avisar ----------
async function verificar(log: string[]) {
  const est = (await ler("push_estado", "&id=eq.estado"))[0]?.data || {};
  const agora = new Date().toISOString(), desde = est.desde || new Date(Date.now() - 10 * 60000).toISOString();
  const { dia, hm } = br(); const cfgAll = (await ler("config"))[0]?.data || {};
  const [cli, chats, posts, briefs, avs, agenda, rasc, pags, trabs, props] = await Promise.all(["clientes", "wa_chats", "posts", "briefings", "avaliacoes", "agenda", "ag_rasc", "pagamentos", "trabalhos", "propostas"].map((c) => ler(c)));
  const nome = (id: string) => cli.find((c) => c.id === id)?.data?.nome || "Cliente";
  const M: Record<string, unknown>[] = [];
  const novo = (iso: unknown) => String(iso || "") > desde && String(iso || "") <= agora;
  for (const c of chats) {
    const d = c.data;
    if (d.agente === "humano" && novo(d.agHumanoEm || d.ultimaEm) && !(est.hum || []).includes(c.id + d.ultimaEm)) { M.push({ t: "🙋 Agente precisa de você", b: `${d.nome || c.id.split("@")[0]}: ${String(d.ultima || "").slice(0, 90)}`, z: `O agente parou de responder *${d.nome || c.id.split("@")[0]}* e passou a conversa para você.\nÚltima mensagem do lead: “${String(d.ultima || "").slice(0, 200)}”\n👉 Responda pelo WhatsApp do CRM.`, u: "#whatsapp", tag: "wah-" + c.id }); est.hum = [...(est.hum || []), c.id + d.ultimaEm].slice(-100); }
    else if (d.clienteId && d.ultimaDe === "contato" && novo(d.ultimaEm) && d.agente !== "ativo") M.push({ t: "💬 Mensagem de " + (nome(d.clienteId) || d.nome), b: String(d.ultima || "").slice(0, 120), z: `“${String(d.ultima || "").slice(0, 300)}”\n👉 Cliente do CRM aguardando resposta.`, u: "#whatsapp", tag: "wa-" + c.id });
  }
  for (const e of agenda) if (String(e.id).startsWith("ag_") && novo(e.data.criado)) M.push({ t: "🤖 Agente marcou " + (/liga/i.test(e.data.titulo) ? "uma ligação" : "uma reunião"), b: `${e.data.titulo} · ${fd(e.data.data)}${e.data.hora ? " às " + e.data.hora : ""}`, z: `*${e.data.titulo}*\n📅 ${fd(e.data.data)}${e.data.hora ? " às " + e.data.hora : ""} (${e.data.duracao || 30} min)\n${e.data.obs ? "Resumo: " + String(e.data.obs).replace(/^Marcado pelo agente\.\s*/, "").slice(0, 300) + "\n" : ""}Já está na sua agenda e no Google Agenda.`, u: "#agenda", tag: "agm-" + e.id });
  for (const r of rasc) if (novo(r.data.criado)) M.push({ t: "🤖 Resposta para aprovar", b: `${r.data.nome || r.id}: “${String(r.data.lead || "").slice(0, 80)}”`, z: `*${r.data.nome || r.id}* escreveu: “${String(r.data.lead || "").slice(0, 200)}”\nO agente sugeriu: “${(r.data.partes || []).join(" / ").slice(0, 300)}”\n👉 Aprove ou edite em CRM → Agente IA.`, u: "#agente", tag: "rasc-" + r.id });
  for (const c of (await ler("ig_conversas")).filter((c) => c.data.ultimaDe === "contato" && Number(c.data.naoLidas) > 0 && novo(c.data.ultimaContatoEm) && (c.data.agente === "humano" || !(cfgAll.agente || {}).igAuto))) M.push({ t: "📸 Direct de @" + (c.data.username || c.data.nome || "Instagram"), b: String(c.data.ultima || "").slice(0, 120), z: `📸 *Direct do Instagram* – @${c.data.username || c.data.nome || ""}: “${String(c.data.ultima || "").slice(0, 300)}”` });
  for (const f of (await ler("arquivos", "&data->>doCliente=eq.true")).filter((f) => novo(f.data.criado))) M.push({ t: "📎 Arquivo do cliente", b: `${nome(f.data.clienteId)} enviou "${f.data.nome}" pelo portal`, z: `📎 *${nome(f.data.clienteId)}* enviou um arquivo pelo portal: ${f.data.nome}` });
  for (const p of posts) if (novo(p.data.respondidoEm)) M.push({ t: p.data.status === "aprovado" ? "✅ Post aprovado" : "✏️ Cliente pediu ajuste", b: `${p.data.titulo} · ${nome(p.data.clienteId)}${p.data.status === "ajustar" && p.data.comentario ? " — " + String(p.data.comentario).slice(0, 80) : ""}`, u: "#posts", tag: "post-" + p.id });
  for (const b of briefs) if (novo(b.data.respondidoEm)) M.push({ t: "📝 Briefing respondido", b: nome(b.data.clienteId), u: "#c-" + b.data.clienteId, tag: "br-" + b.id });
  for (const p of props) {
    const d = p.data, tot = (d.itens || []).reduce((s2: number, i: any) => s2 + (+i.valor || 0), 0);
    if (d.aceite && novo(d.aceite.em)) M.push({ t: "🎉 Proposta aceita!", b: `${nome(d.clienteId)} aceitou “${d.titulo}” (${money(tot)})`, z: `*${nome(d.clienteId)}* aceitou a proposta *${d.titulo}* (${money(tot)}).\nAceite: ${d.aceite.nome}.\nJá criei o trabalho e a cobrança da entrada${d.aceite.entrada ? " de " + money(d.aceite.entrada) : ""} no CRM.`, u: "#propostas", tag: "prop-" + p.id });
    else if (d.vistaEm && novo(d.vistaEm) && d.status !== "aceita") M.push({ t: "👀 Proposta aberta", b: `${nome(d.clienteId)} abriu “${d.titulo}”`, z: `*${nome(d.clienteId)}* acabou de abrir a proposta *${d.titulo}*. Bom momento para mandar uma mensagem. 😉`, u: "#propostas", tag: "propv-" + p.id });
    else if (d.recusa && novo(d.recusa.em)) M.push({ t: "Proposta recusada", b: `${nome(d.clienteId)} recusou “${d.titulo}”${d.recusa.motivo ? ": " + d.recusa.motivo : ""}`, u: "#propostas", tag: "propr-" + p.id });
  }
  for (const a of avs) if (novo(a.data.em)) M.push({ t: `⭐ Nova avaliação: ${a.data.nota}/10`, b: `${nome(a.data.clienteId)}${a.data.comentario ? " — " + String(a.data.comentario).slice(0, 80) : ""}`, u: "#c-" + a.data.clienteId, tag: "av-" + a.id });
  // compromisso em até 30 minutos
  const [h, m] = hm.split(":").map(Number), min = h * 60 + m;
  for (const e of agenda) {
    const d = e.data; if (d.data !== dia || !/^\d{2}:\d{2}$/.test(d.hora || "")) continue;
    const [eh, em] = d.hora.split(":").map(Number), falta = eh * 60 + em - min;
    if (falta > 0 && falta <= 30 && !(est.lembr || []).includes(e.id + dia)) { M.push({ t: `📅 Em ${falta} min: ${d.titulo}`, b: `${d.hora}${d.local ? " · " + d.local : ""}${d.clienteId ? " · " + nome(d.clienteId) : ""}`, z: `Começa às *${d.hora}*${d.clienteId ? " com *" + nome(d.clienteId) + "*" : ""}.${d.local ? "\nLocal/link: " + d.local : ""}${d.obs ? "\nObs.: " + String(d.obs).slice(0, 200) : ""}`, u: "#agenda", tag: "ag-" + e.id }); est.lembr = [...(est.lembr || []), e.id + dia].slice(-100); }
  }
  // tarefas com horário: 15 min antes; fim do dia: o que ficou pendente
  const tarefas = await ler("tarefas");
  for (const t of tarefas) {
    const d = t.data; if (d.feita || d.data !== dia || !/^\d{2}:\d{2}$/.test(d.hora || "")) continue;
    const [th, tm] = d.hora.split(":").map(Number), falta = th * 60 + tm - min;
    if (falta >= 0 && falta <= 15 && !(est.lembr || []).includes("t" + t.id + dia)) { M.push({ t: `📋 Tarefa às ${d.hora}`, b: d.titulo, z: `*${d.titulo}*${falta ? " — daqui a " + falta + " min" : " — agora"}.\nQuando terminar, me manda “feito”.`, u: "#hoje", tag: "tar-" + t.id }); est.lembr = [...(est.lembr || []), "t" + t.id + dia].slice(-150); }
  }
  if (hm >= "17:30" && est.fimDia !== dia) {
    est.fimDia = dia;
    const pend = tarefas.filter((t) => !t.data.feita && t.data.data === dia);
    if (pend.length) M.push({ t: `📋 ${pend.length} tarefa(s) ainda pendente(s) hoje`, b: pend.map((t) => t.data.titulo).join(" · ").slice(0, 160), z: pend.map((t) => `• ${t.data.hora ? t.data.hora + " – " : ""}${t.data.titulo}`).join("\n") + "\n\nMe responde “feito: …” para marcar, ou “passa pra amanhã” para adiar.", u: "#hoje", tag: "fim-" + dia });
  }
  // WhatsApp desconectado: tenta religar; se perdeu o login, avisa para ler o QR de novo
  try {
    const w = await waha(`/api/sessions/default`);
    const stW = w.ok ? String(w.j.status || "") : (w.j && Object.keys(w.j).length ? "NAO_CRIADA" : "ERRO");
    if (stW === "STOPPED" || stW === "FAILED") await waha(`/api/sessions/default/start`, { method: "POST" });
    if (stW !== "WORKING" && stW !== "STARTING") {
      if (!est.waAviso || Date.now() - new Date(est.waAviso).getTime() > 2 * 3600e3) { est.waAviso = agora; M.push({ t: "⚠️ WhatsApp do CRM desconectado", b: "O agente e o assistente pararam. Abra o CRM → WhatsApp → Conectar e leia o QR code.", u: "#whatsapp", tag: "wa-off", soPush: true }); }
    } else est.waAviso = "";
  } catch { /* servidor acordando */ }
  // resumo do dia às 8h
  if (hm >= "08:00" && est.resumo !== dia) {
    est.resumo = dia;
    const atr = pags.filter((p) => p.data.status !== "pago" && p.data.vencimento && p.data.vencimento < dia), hoje = pags.filter((p) => p.data.status !== "pago" && p.data.vencimento === dia);
    const prazos = trabs.filter((t) => t.data.status !== "concluido" && t.data.prazo && t.data.prazo <= dia), comp = agenda.filter((e) => e.data.data === dia);
    const tHoje = tarefas.filter((t) => !t.data.feita && t.data.data === dia).sort((a, b) => String(a.data.hora || "99").localeCompare(String(b.data.hora || "99"))), tAtr = tarefas.filter((t) => !t.data.feita && t.data.data < dia);
    const partes = [comp.length && `${comp.length} compromisso(s)`, hoje.length && `${hoje.length} pagamento(s) vencendo (${money(hoje.reduce((s, p) => s + (Number(p.data.valor) || 0), 0))})`, atr.length && `${atr.length} em atraso (${money(atr.reduce((s, p) => s + (Number(p.data.valor) || 0), 0))})`, prazos.length && `${prazos.length} prazo(s) para hoje ou atrasados`, (tHoje.length + tAtr.length) && `${tHoje.length + tAtr.length} tarefa(s)`].filter(Boolean);
    if (partes.length) M.push({ t: "☀️ Seu dia no CRM", b: partes.join(" · "), u: "#hoje", tag: "resumo-" + dia,
      z: [(tHoje.length || tAtr.length) && "*Tarefas:*\n" + [...tHoje.map((t) => `• ${t.data.hora ? t.data.hora + " – " : ""}${t.data.titulo}`), ...tAtr.slice(0, 8).map((t) => `• ${t.data.titulo} (ficou de ${fd(t.data.data)})`)].join("\n"),
        comp.length && "*Compromissos:*\n" + comp.sort((a, b) => String(a.data.hora).localeCompare(String(b.data.hora))).map((e) => `• ${e.data.hora || "dia todo"} – ${e.data.titulo}${e.data.clienteId ? " (" + nome(e.data.clienteId) + ")" : ""}`).join("\n"),
        hoje.length && "*Vencem hoje:*\n" + hoje.map((p) => `• ${nome(p.data.clienteId)} – ${money(p.data.valor)}`).join("\n"),
        atr.length && "*Em atraso:*\n" + atr.slice(0, 10).map((p) => `• ${nome(p.data.clienteId)} – ${money(p.data.valor)} (venceu ${fd(p.data.vencimento)})`).join("\n"),
        prazos.length && "*Prazos:*\n" + prazos.slice(0, 10).map((t) => `• ${t.data.titulo} (${nome(t.data.clienteId)}) – ${t.data.prazo < dia ? "atrasado desde " + fd(t.data.prazo) : "hoje"}`).join("\n")].filter(Boolean).join("\n\n") + "\n\nBom trabalho! 💪" });
  }
  try { await checarSaude(M, log); } catch (e) { log.push("saúde: " + (e as Error).message); }
  est.desde = agora;
  await gravar("push_estado", "estado", est);
  await enviarTodos(M, log);
  const cfg = (await ler("config"))[0]?.data || {};
  const MZ = M.filter((x) => !x.soPush);
  if (cfg.zap?.avisos && MZ.length) {
    const Z = MZ.map((x) => `*${x.t}*\n${x.z || x.b}`);
    try { await zapEnviar(cfg, `🔔 *Avisos do CRM*\n\n${Z.join("\n\n")}`); log.push("avisos no WhatsApp pessoal"); } catch (e) { log.push("whatsapp pessoal: " + (e as Error).message); }
  }
}


// ---------- saúde do sistema ----------
type Item = { k: string; nome: string; status: "ok" | "aviso" | "erro" | "off"; det: string; acao?: string };
async function saude(): Promise<{ itens: Item[]; em: string }> {
  const it: Item[] = [], agora = Date.now(), { dia, hm } = br();
  const cfg = (await ler("config"))[0]?.data || {};
  // WhatsApp (WAHA)
  try {
    const w = await waha(`/api/sessions/default`);
    const st = w.ok ? String(w.j.status || "") : (w.j && Object.keys(w.j).length ? "NAO_CRIADA" : "ERRO");
    it.push(st === "WORKING" ? { k: "whatsapp", nome: "WhatsApp do CRM", status: "ok", det: "Conectado" }
      : st === "STARTING" ? { k: "whatsapp", nome: "WhatsApp do CRM", status: "aviso", det: "Iniciando…" }
      : { k: "whatsapp", nome: "WhatsApp do CRM", status: "erro", det: st === "SCAN_QR_CODE" || st === "NAO_CRIADA" ? "Desconectado: precisa ler o QR code" : "Servidor do WhatsApp fora do ar (" + st + ")", acao: "Abra CRM → WhatsApp → Conectar e leia o QR code." });
  } catch { it.push({ k: "whatsapp", nome: "WhatsApp do CRM", status: "erro", det: "Servidor do WhatsApp não respondeu", acao: "O servidor no Render pode estar acordando; se continuar, verifique o serviço no Render." }); }
  // Agente de prospecção
  const ag = cfg.agente || {}, ult = (await ler("ag_estado", "&id=eq.ultimo"))[0]?.data;
  const util = new Date(agora - 3 * 3600e3).getUTCDay() % 6 !== 0, noHorario = util && hm >= (ag.hIni || "09:00") && hm < (ag.hFim || "18:00");
  if (!ag.ativo) it.push({ k: "agente", nome: "Agente de prospecção", status: "off", det: "Desligado" });
  else { const min = ult?.em ? Math.round((agora - new Date(ult.em).getTime()) / 60000) : 9999; it.push(min > 20 && noHorario ? { k: "agente", nome: "Agente de prospecção", status: "erro", det: `Não roda há ${min > 1440 ? Math.round(min / 1440) + " dia(s)" : min + " min"}`, acao: "Verifique o agendamento no Supabase (cron agente-sdr) ou clique em Rodar agora." } : { k: "agente", nome: "Agente de prospecção", status: "ok", det: ult?.em ? `Última execução há ${min} min` : "Aguardando" }); }
  // Instagram
  const ig = (await ler("ig_priv", "&id=eq.conta"))[0]?.data;
  if (!ig) it.push({ k: "instagram", nome: "Instagram", status: "off", det: "Não conectado" });
  else { const d = ig.expira ? Math.round((new Date(ig.expira).getTime() - agora) / 864e5) : 99; it.push(d < 0 ? { k: "instagram", nome: "Instagram", status: "erro", det: "Acesso expirou", acao: "CRM → Instagram → Conta → Reconectar." } : d < 7 ? { k: "instagram", nome: "Instagram", status: "aviso", det: `Acesso expira em ${d} dia(s); renovação automática pendente`, acao: "Se não renovar sozinho, reconecte em Instagram → Conta." } : { k: "instagram", nome: "Instagram", status: "ok", det: `Conectado · acesso válido por ${d} dias` }); }
  // Central de IA
  const uso = (await ler("ia_uso", `&id=eq.d_${dia}`))[0]?.data || {}, iaEst = (await ler("ia_estado", "&id=eq.estado"))[0]?.data || {};
  const pausas = Object.entries(iaEst.cooldown || {}).filter(([, v]: any) => new Date(v.ate).getTime() > agora).length;
  const taxa = uso.req ? (uso.erros || 0) / uso.req : 0;
  it.push(uso.req >= 5 && taxa > 0.3 ? { k: "ia", nome: "Central de IA", status: "erro", det: `${Math.round(taxa * 100)}% dos pedidos falharam hoje (${uso.erros}/${uso.req})`, acao: "Veja Criar IA → Central de IA → Histórico." } : pausas ? { k: "ia", nome: "Central de IA", status: "aviso", det: `${uso.req || 0} pedidos hoje · ${pausas} modelo(s) pausado(s) automaticamente` } : { k: "ia", nome: "Central de IA", status: "ok", det: `${uso.req || 0} pedidos hoje · ${uso.erros || 0} erro(s)` });
  // Backup
  const bk = (await ler("push_estado", "&id=eq.backup"))[0]?.data || {};
  const dias = bk.ultimo ? Math.floor((agora - new Date(bk.ultimo).getTime()) / 864e5) : 999;
  const drive = bk.drive || null;
  it.push(dias > 8 ? { k: "backup", nome: "Backup", status: "erro", det: bk.ultimo ? `Último backup há ${dias} dias` : "Nenhum backup feito", acao: "Ajustes → Backup → Fazer backup agora." }
    : drive && drive.erro ? { k: "backup", nome: "Backup", status: "aviso", det: `Backup no CRM ok (há ${dias} dia(s)); cópia no Google Drive falhou`, acao: "Veja Ajustes → Backup." }
    : { k: "backup", nome: "Backup", status: "ok", det: `Último há ${dias} dia(s)${drive?.em ? " · cópia no Google Drive ok" : ""}` });
  // Notificações
  const subs = (await ler("push_subs")).length;
  it.push(subs ? { k: "push", nome: "Notificações no celular", status: "ok", det: `${subs} aparelho(s)` } : { k: "push", nome: "Notificações no celular", status: "aviso", det: "Nenhum aparelho ativado", acao: "Ajustes → Notificações → Ativar neste aparelho." });
  return { itens: it, em: new Date().toISOString() };
}
async function checarSaude(M: Record<string, unknown>[], log: string[]) {
  const s = await saude(), est = (await ler("push_estado", "&id=eq.saude"))[0]?.data || {}, ab: Record<string, any> = est.abertos || {};
  for (const i of s.itens) {
    if (i.k === "whatsapp") continue; // já tratado acima (com aviso por push)
    const aberto = ab[i.k];
    if (i.status === "erro") {
      if (!aberto) ab[i.k] = { desde: s.em, avisadoEm: "" };
      const a = ab[i.k];
      if (!a.avisadoEm || Date.now() - new Date(a.avisadoEm).getTime() > 6 * 3600e3) { a.avisadoEm = s.em; M.push({ t: `⚠️ Problema: ${i.nome}`, b: i.det, z: `${i.det}.${i.acao ? "\n👉 " + i.acao : ""}`, u: "#ajustes", tag: "saude-" + i.k }); }
    } else if (aberto) { if (aberto.avisadoEm) M.push({ t: `✅ ${i.nome} voltou ao normal`, b: i.det, u: "#ajustes", tag: "saude-" + i.k }); delete ab[i.k]; }
  }
  await gravar("push_estado", "saude", { ...s, abertos: ab });
  log.push("saúde: " + s.itens.map((i) => i.k + "=" + i.status).join(","));
}
// ---------- backup semanal ----------
async function backup(log: string[], forcar = false) {
  const est = (await ler("push_estado", "&id=eq.backup"))[0]?.data || {};
  if (!forcar && est.ultimo && Date.now() - new Date(est.ultimo).getTime() < 7 * 864e5) return null;
  const r = await fetch(`${SB}/rest/v1/registros?select=col,id,data&user_id=eq.${DONO}&col=not.in.(push_cfg,push_subs,push_estado,ag_cron,wa_msgs)`, { headers: H });
  if (!r.ok) throw new Error("leitura " + r.status);
  const rows = await r.json() as { col: string; id: string; data: Record<string, any> }[];
  const o: Record<string, any> = { versao: 2, criado: new Date().toISOString() };
  for (const x of rows) { if (x.col === "config") { o.config = x.data; continue; } (o[x.col] ||= []).push({ ...x.data, id: x.id }); }
  const nomeArq = `${DONO}/backups/backup-${br().dia}-${Date.now().toString(36)}.json`;
  const up = await fetch(`${SB}/storage/v1/object/arquivos/${nomeArq}`, { method: "POST", headers: { ...H, "Content-Type": "application/json", "x-upsert": "true" }, body: JSON.stringify(o) });
  if (!up.ok) throw new Error("upload " + up.status + " " + (await up.text()).slice(0, 120));
  const lista = [...(est.lista || []), { path: nomeArq, em: o.criado, registros: rows.length }];
  while (lista.length > 8) { const v = lista.shift(); await fetch(`${SB}/storage/v1/object/arquivos`, { method: "DELETE", headers: H, body: JSON.stringify({ prefixes: [v.path] }) }); }
  // cópia fora do Supabase: Google Drive do dono (via Apps Script dele)
  let drive: Record<string, unknown> | null = est.drive || null;
  const dcfg = (await ler("push_cfg", "&id=eq.drive"))[0]?.data;
  if (dcfg?.url && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(String(dcfg.url))) {
    try {
      const r = await fetch(String(dcfg.url), { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ nome: nomeArq.split("/").pop(), conteudo: JSON.stringify(o) }), signal: AbortSignal.timeout(60000) });
      const j = await r.json().catch(() => ({}));
      drive = j.ok ? { em: new Date().toISOString(), url: j.url || "", erro: "" } : { ...(drive || {}), erro: String(j.erro || "HTTP " + r.status).slice(0, 160), falhouEm: new Date().toISOString() };
      log.push(j.ok ? "cópia no Google Drive ok" : "Google Drive falhou: " + drive.erro);
    } catch (e) { drive = { ...(drive || {}), erro: (e as Error).message.slice(0, 160), falhouEm: new Date().toISOString() }; log.push("Google Drive falhou"); }
  }
  await gravar("push_estado", "backup", { ultimo: o.criado, lista, drive });
  log.push(`backup salvo (${rows.length} registros)`);
  return lista;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const seg = String((await ler("ag_cron", "&id=eq.token"))[0]?.data?.token || "");
    const cron = seg.length >= 32 && req.headers.get("x-agente") === seg;
    let dono = false;
    if (!cron) {
      const u = await fetch(`${SB}/auth/v1/user`, { headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" } });
      dono = u.ok && (await u.json()).id === DONO;
      if (!dono) return json({ error: "Não autorizado." }, 401);
    }
    const corpo = await req.json().catch(() => ({}));
    const log: string[] = [];
    if (dono && corpo.acao === "chave") return json({ pub: (await ler("push_cfg", "&id=eq.vapid"))[0]?.data?.pub || "" });
    if ((cron || dono) && corpo.acao === "perguntar") {
      let texto = String(corpo.texto || "").slice(0, 1000);
      if (corpo.audio) { // comando por voz: transcreve o áudio do dono
        try { texto = await transcreverAudio(String(corpo.audio), String(corpo.mime || "audio/ogg")); } catch (e) { const cfgV = (await ler("config"))[0]?.data || {}; await zapEnviar(cfgV, "Não consegui entender o áudio 😕 (" + (e as Error).message + "). Pode mandar de novo ou escrever?"); return json({ ok: false }); }
        if (!texto) { const cfgV = (await ler("config"))[0]?.data || {}; await zapEnviar(cfgV, "O áudio veio sem fala 🤔 Pode repetir?"); return json({ ok: false }); }
        log.push("voz: " + texto.slice(0, 60));
      }
      await perguntar(texto, log, !!corpo.audio); return json({ ok: true, log });
    }
    if (dono && corpo.acao === "zapteste") { const cfg = (await ler("config"))[0]?.data || {}; await zapEnviar(cfg, "✅ *Teste do CRM*\n\nPronto! Os avisos importantes do CRM vão chegar aqui, explicados.\n\n" + (cfg.zap?.assistente ? "Você também pode me perguntar qualquer coisa do CRM por esta conversa. Mande *ajuda* para ver exemplos." : "")); return json({ ok: true }); }
    if (dono && corpo.acao === "teste") { await enviarTodos([{ t: "🔔 Teste de notificação", b: "Tudo certo! Os avisos do CRM vão chegar aqui, mesmo com ele fechado.", u: "#hoje", tag: "teste" }], log); return json({ ok: true, log }); }
    if (dono && corpo.acao === "saude") { const s2 = await saude(); const ant = (await ler("push_estado", "&id=eq.saude"))[0]?.data || {}; return json({ ...s2, ciclo: ant.em || "" }); }
    if (dono && corpo.acao === "backup") { const lista = await backup(log, true); return json({ ok: true, lista, log }); }
    if (dono && corpo.acao === "backups") {
      const lista = ((await ler("push_estado", "&id=eq.backup"))[0]?.data?.lista || []) as { path: string; em: string; registros: number }[];
      let urls: Record<string, string> = {};
      if (lista.length) { const s = await fetch(`${SB}/storage/v1/object/sign/arquivos`, { method: "POST", headers: H, body: JSON.stringify({ expiresIn: 3600, paths: lista.map((x) => x.path) }) }); if (s.ok) for (const z of await s.json()) if (z.signedURL) urls[z.path] = SB + "/storage/v1" + z.signedURL; }
      const bk = (await ler("push_estado", "&id=eq.backup"))[0]?.data || {}, dc = (await ler("push_cfg", "&id=eq.drive"))[0]?.data;
      return json({ lista: lista.map((x) => ({ ...x, url: urls[x.path] || "" })).reverse(), drive: { configurado: !!(dc?.url), ...(bk.drive || {}) } });
    }
    await verificar(log);
    try { await backup(log); } catch (e) { log.push("backup falhou: " + (e as Error).message); }
    try { await automacoesClientes(log); } catch (e) { log.push("automações: " + (e as Error).message); }
    try { await enviarAgendadas(log); } catch (e) { log.push("agendadas: " + (e as Error).message); }
    return json({ ok: true, log });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
