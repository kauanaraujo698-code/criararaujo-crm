// Login do portal do cliente: usuário + senha (PBKDF2), definir senha pelo dono do CRM e trocar senha pelo cliente.
type Deps = { SB: string; q1: (p: string) => Promise<any>; gravar: (u: string, c: string, i: string, d: unknown) => Promise<void>; json: (o: unknown, s?: number) => Response };
const te = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hashSenha(senha: string, salt: string, it = 120000) {
  const k = await crypto.subtle.importKey("raw", te.encode(senha), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: te.encode(salt), iterations: it }, k, 256));
}
const novoToken = () => hex(crypto.getRandomValues(new Uint8Array(18)).buffer);
const MAX_ERROS = 3, BLOQ_MS = 15 * 60000;
// proteção extra por IP (vários usuários tentados do mesmo lugar)
const tentativas = new Map<string, number[]>();
function limiteLogin(k: string, max = 20) { const t = Date.now(), a = (tentativas.get(k) || []).filter((x) => t - x < BLOQ_MS); if (a.length >= max) return false; a.push(t); tentativas.set(k, a); return true; }
async function donoDe(req: Request, SB: string): Promise<string> {
  const u = await fetch(`${SB}/auth/v1/user`, { headers: { Authorization: req.headers.get("Authorization") || "", apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" } });
  if (!u.ok) return ""; const j = await u.json().catch(() => ({})); return String(j.id || "");
}
export async function portalAuth(corpo: any, req: Request, d: Deps): Promise<Response> {
  const { SB, q1, gravar, json } = d;
    if (corpo.acao === "portalLogin") {
      const login = String(corpo.login || "").trim().toLowerCase().slice(0, 120), senha = String(corpo.senha || "");
      const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
      if (!limiteLogin(ip)) return json({ error: "Muitas tentativas. Aguarde 15 minutos." }, 429);
      if (!login || !senha) return json({ error: "Preencha usuário e senha." }, 400);
      const c = await q1(`select=user_id,id,data&col=eq.clientes&data->>portalLogin=eq.${encodeURIComponent(login)}`);
      const ps = c?.data?.portalSenha;
      // bloqueio: 3 senhas erradas seguidas = 15 minutos sem poder entrar
      const fl = c?.data?.portalFalhas || {}, agora = Date.now(), dentro = fl.desde && agora - Date.parse(fl.desde) < BLOQ_MS;
      if (c && dentro && Number(fl.n) >= MAX_ERROS) { const min = Math.max(1, Math.ceil((BLOQ_MS - (agora - Date.parse(fl.desde))) / 60000)); return json({ error: `Acesso bloqueado por 3 tentativas erradas. Tente de novo em ${min} minuto(s).` }, 429); }
      if (!c || !ps || !ps.salt || (await hashSenha(senha, ps.salt, ps.it || 120000)) !== ps.hash) {
        if (c) { const n = dentro ? Number(fl.n || 0) + 1 : 1; await gravar(c.user_id, "clientes", c.id, { ...c.data, portalFalhas: { n, desde: dentro ? fl.desde : new Date().toISOString() } });
          if (n >= MAX_ERROS) return json({ error: "Acesso bloqueado por 3 tentativas erradas. Tente de novo em 15 minutos." }, 429);
          return json({ error: `Usuário ou senha incorretos. Restam ${MAX_ERROS - n} tentativa(s).` }, 401); }
        return json({ error: "Usuário ou senha incorretos." }, 401);
      }
      if (c.data.portalFalhas) delete c.data.portalFalhas;
      let tk = String(c.data.portalToken || "");
      if (!/^[a-f0-9]{36}$/.test(tk)) { tk = novoToken(); await gravar(c.user_id, "clientes", c.id, { ...c.data, portalToken: tk }); }
      await gravar(c.user_id, "clientes", c.id, { ...c.data, portalToken: tk, portalUltimoLogin: new Date().toISOString() });
      return json({ ok: true, t: tk, nome: c.data.nome });
    }
    if (corpo.acao === "portalDefinirSenha") {
      const dono = await donoDe(req, SB); if (!dono) return json({ error: "Entre no CRM para definir a senha." }, 401);
      const cid = String(corpo.cid || ""), login = String(corpo.login || "").trim().toLowerCase().slice(0, 120), senha = String(corpo.senha || "");
      if (!/^[\w.@+-]{3,120}$/.test(login)) return json({ error: "Usuário inválido (use e-mail ou letras e números, sem espaço)." }, 400);
      if (senha.length < 6) return json({ error: "A senha precisa ter pelo menos 6 caracteres." }, 400);
      const c = await q1(`select=user_id,id,data&col=eq.clientes&id=eq.${encodeURIComponent(cid)}&user_id=eq.${dono}`);
      if (!c) return json({ error: "Cliente não encontrado." }, 404);
      const outro = await q1(`select=id&col=eq.clientes&data->>portalLogin=eq.${encodeURIComponent(login)}`);
      if (outro && outro.id !== c.id) return json({ error: "Esse usuário já está em uso por outro cliente." }, 409);
      const salt = novoToken();
      const tk = /^[a-f0-9]{36}$/.test(String(c.data.portalToken || "")) ? c.data.portalToken : novoToken();
      await gravar(c.user_id, "clientes", c.id, { ...c.data, portalLogin: login, portalSenha: { salt, hash: await hashSenha(senha, salt), it: 120000, em: new Date().toISOString() }, portalToken: tk, portalFalhas: undefined });
      return json({ ok: true, login });
    }
    if (corpo.acao === "portalTrocarSenha") {
      const tk = String(corpo.t || ""); if (!/^[a-f0-9]{36}$/.test(tk)) return json({ error: "Sessão inválida." }, 400);
      const c = await q1(`select=user_id,id,data&col=eq.clientes&data->>portalToken=eq.${tk}`);
      const ps = c?.data?.portalSenha; if (!c || !ps) return json({ error: "Sessão inválida." }, 401);
      if (!limiteLogin("troca|" + c.id, MAX_ERROS)) return json({ error: "Muitas tentativas. Aguarde 15 minutos." }, 429);
      if ((await hashSenha(String(corpo.atual || ""), ps.salt, ps.it || 120000)) !== ps.hash) return json({ error: "Senha atual incorreta." }, 401);
      const nova = String(corpo.nova || ""); if (nova.length < 6) return json({ error: "A nova senha precisa ter pelo menos 6 caracteres." }, 400);
      const salt = novoToken();
      await gravar(c.user_id, "clientes", c.id, { ...c.data, portalSenha: { salt, hash: await hashSenha(nova, salt), it: 120000, em: new Date().toISOString() } });
      return json({ ok: true });
    }
  return json({ error: "Ação desconhecida." }, 400);
}
