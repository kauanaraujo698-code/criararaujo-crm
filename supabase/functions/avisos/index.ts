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
  const { dia, hm } = br();
  const [cli, chats, posts, briefs, avs, agenda, rasc, pags, trabs] = await Promise.all(["clientes", "wa_chats", "posts", "briefings", "avaliacoes", "agenda", "ag_rasc", "pagamentos", "trabalhos"].map((c) => ler(c)));
  const nome = (id: string) => cli.find((c) => c.id === id)?.data?.nome || "Cliente";
  const M: Record<string, unknown>[] = [];
  const novo = (iso: unknown) => String(iso || "") > desde && String(iso || "") <= agora;
  for (const c of chats) {
    const d = c.data;
    if (d.agente === "humano" && novo(d.agHumanoEm || d.ultimaEm) && !(est.hum || []).includes(c.id + d.ultimaEm)) { M.push({ t: "🙋 Agente precisa de você", b: `${d.nome || c.id.split("@")[0]}: ${String(d.ultima || "").slice(0, 90)}`, u: "#whatsapp", tag: "wah-" + c.id }); est.hum = [...(est.hum || []), c.id + d.ultimaEm].slice(-100); }
    else if (d.clienteId && d.ultimaDe === "contato" && novo(d.ultimaEm) && d.agente !== "ativo") M.push({ t: "💬 " + (nome(d.clienteId) || d.nome), b: String(d.ultima || "").slice(0, 120), u: "#whatsapp", tag: "wa-" + c.id });
  }
  for (const e of agenda) if (String(e.id).startsWith("ag_") && novo(e.data.criado)) M.push({ t: "🤖 Agente marcou " + (/liga/i.test(e.data.titulo) ? "uma ligação" : "uma reunião"), b: `${e.data.titulo} · ${fd(e.data.data)}${e.data.hora ? " às " + e.data.hora : ""}`, u: "#agenda", tag: "agm-" + e.id });
  for (const r of rasc) if (novo(r.data.criado)) M.push({ t: "🤖 Resposta para aprovar", b: `${r.data.nome || r.id}: “${String(r.data.lead || "").slice(0, 80)}”`, u: "#agente", tag: "rasc-" + r.id });
  for (const p of posts) if (novo(p.data.respondidoEm)) M.push({ t: p.data.status === "aprovado" ? "✅ Post aprovado" : "✏️ Cliente pediu ajuste", b: `${p.data.titulo} · ${nome(p.data.clienteId)}${p.data.status === "ajustar" && p.data.comentario ? " — " + String(p.data.comentario).slice(0, 80) : ""}`, u: "#posts", tag: "post-" + p.id });
  for (const b of briefs) if (novo(b.data.respondidoEm)) M.push({ t: "📝 Briefing respondido", b: nome(b.data.clienteId), u: "#c-" + b.data.clienteId, tag: "br-" + b.id });
  for (const a of avs) if (novo(a.data.em)) M.push({ t: `⭐ Nova avaliação: ${a.data.nota}/10`, b: `${nome(a.data.clienteId)}${a.data.comentario ? " — " + String(a.data.comentario).slice(0, 80) : ""}`, u: "#c-" + a.data.clienteId, tag: "av-" + a.id });
  // compromisso em até 30 minutos
  const [h, m] = hm.split(":").map(Number), min = h * 60 + m;
  for (const e of agenda) {
    const d = e.data; if (d.data !== dia || !/^\d{2}:\d{2}$/.test(d.hora || "")) continue;
    const [eh, em] = d.hora.split(":").map(Number), falta = eh * 60 + em - min;
    if (falta > 0 && falta <= 30 && !(est.lembr || []).includes(e.id + dia)) { M.push({ t: `📅 Em ${falta} min: ${d.titulo}`, b: `${d.hora}${d.local ? " · " + d.local : ""}${d.clienteId ? " · " + nome(d.clienteId) : ""}`, u: "#agenda", tag: "ag-" + e.id }); est.lembr = [...(est.lembr || []), e.id + dia].slice(-100); }
  }
  // resumo do dia às 8h
  if (hm >= "08:00" && est.resumo !== dia) {
    est.resumo = dia;
    const atr = pags.filter((p) => p.data.status !== "pago" && p.data.vencimento && p.data.vencimento < dia), hoje = pags.filter((p) => p.data.status !== "pago" && p.data.vencimento === dia);
    const prazos = trabs.filter((t) => t.data.status !== "concluido" && t.data.prazo && t.data.prazo <= dia), comp = agenda.filter((e) => e.data.data === dia);
    const partes = [comp.length && `${comp.length} compromisso(s)`, hoje.length && `${hoje.length} pagamento(s) vencendo (${money(hoje.reduce((s, p) => s + (Number(p.data.valor) || 0), 0))})`, atr.length && `${atr.length} em atraso (${money(atr.reduce((s, p) => s + (Number(p.data.valor) || 0), 0))})`, prazos.length && `${prazos.length} prazo(s) para hoje ou atrasados`].filter(Boolean);
    if (partes.length) M.push({ t: "☀️ Seu dia no CRM", b: partes.join(" · "), u: "#hoje", tag: "resumo-" + dia });
  }
  est.desde = agora;
  await gravar("push_estado", "estado", est);
  await enviarTodos(M, log);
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
  await gravar("push_estado", "backup", { ultimo: o.criado, lista });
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
    if (dono && corpo.acao === "teste") { await enviarTodos([{ t: "🔔 Teste de notificação", b: "Tudo certo! Os avisos do CRM vão chegar aqui, mesmo com ele fechado.", u: "#hoje", tag: "teste" }], log); return json({ ok: true, log }); }
    if (dono && corpo.acao === "backup") { const lista = await backup(log, true); return json({ ok: true, lista, log }); }
    if (dono && corpo.acao === "backups") {
      const lista = ((await ler("push_estado", "&id=eq.backup"))[0]?.data?.lista || []) as { path: string; em: string; registros: number }[];
      let urls: Record<string, string> = {};
      if (lista.length) { const s = await fetch(`${SB}/storage/v1/object/sign/arquivos`, { method: "POST", headers: H, body: JSON.stringify({ expiresIn: 3600, paths: lista.map((x) => x.path) }) }); if (s.ok) for (const z of await s.json()) if (z.signedURL) urls[z.path] = SB + "/storage/v1" + z.signedURL; }
      return json({ lista: lista.map((x) => ({ ...x, url: urls[x.path] || "" })).reverse() });
    }
    await verificar(log);
    try { await backup(log); } catch (e) { log.push("backup falhou: " + (e as Error).message); }
    return json({ ok: true, log });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
