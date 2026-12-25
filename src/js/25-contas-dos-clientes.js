/* ---------- Contas dos clientes ---------- */
const PLATS=['Instagram','Facebook','Google Meu Negócio','Google Ads','Meta Business / Ads','TikTok','YouTube','LinkedIn','Pinterest','WhatsApp Business','Site / hospedagem','Domínio','E-mail','Outro'].map(x=>[x,x]);
F.conta={t:'conta',campos:()=>[['clienteId','Cliente*','sel',1,1,S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),'Escolha…'],['plataforma','Plataforma*','sel',1,0,PLATS,'Escolha…'],['usuario','Usuário / @'],['link','Link do perfil','url',0,1],['email','E-mail de acesso','email'],['senha','Senha (opcional)','password'],['obs','Observações (2FA, quem tem acesso, ID da conta de anúncios…)','area',0,1]]};
TIT.conta='conta';
const verSenha=new Set();
function listaContas(L,mostrarCli){
  if(!L.length)return vazio('Nenhuma conta cadastrada.');
  return `<div class="pn" style="padding:4px 8px"><table class="stack"><thead><tr>${mostrarCli?'<th>Cliente</th>':''}<th>Plataforma</th><th>Usuário</th><th>Acesso</th><th>Observações</th><th></th></tr></thead><tbody>${L.map(a=>`<tr>${mostrarCli?`<td><a href="#c-${esc(a.clienteId)}">${esc(cliNome(a.clienteId))}</a></td>`:''}<td><span class="tag pri">${esc(a.plataforma)}</span></td><td>${a.link&&/^https:\/\//i.test(a.link)?`<a href="${esc(urlOk(a.link))}" target="_blank" rel="noopener">${esc(a.usuario||a.link)}</a>`:esc(a.usuario||'—')}</td><td class="sm">${esc(a.email||'')}${a.senha?`<div><code>${verSenha.has(a.id)?esc(a.senha):'••••••••'}</code> <button class="ic" data-act="ver-senha" data-id="${esc(a.id)}" aria-label="Mostrar senha">${verSenha.has(a.id)?'ocultar':'ver'}</button>${verSenha.has(a.id)?` <button class="ic" data-act="copiar-senha" data-id="${esc(a.id)}">copiar</button>`:''}</div>`:''}</td><td class="sm mu" style="white-space:pre-wrap">${esc(a.obs||'')}</td><td class="num"><button class="btn g s" data-act="edit-conta" data-id="${esc(a.id)}">Editar</button></td></tr>`).join('')}</tbody></table></div>`;
}
let fPlat='';
function vContas(){
  const q=norm(busca);
  const L=S.contas.filter(a=>(!fCli||a.clienteId===fCli)&&(!fPlat||a.plataforma===fPlat)).sort((a,b)=>cliNome(a.clienteId).localeCompare(cliNome(b.clienteId))||String(a.plataforma).localeCompare(String(b.plataforma)));
  return `<div class="hd"><div><h2>Contas dos clientes</h2><p>Instagram, Facebook, Google, contas de anúncio, site e domínio de cada cliente, num lugar só.</p></div><button class="btn" data-act="nova-conta">+ Conta</button></div>
  <div class="bar" style="margin-bottom:12px"><select id="fCli" style="flex:0 1 260px">${opts(S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),fCli,'Todos os clientes')}</select><select id="fPlat" style="flex:0 1 220px">${opts(PLATS,fPlat,'Todas as plataformas')}</select></div>
  ${!S.clientes.length?vazio('Cadastre um cliente primeiro.','novo-cliente','+ Cadastrar cliente'):listaContas(L,true)}
  <p class="sm mu" style="margin-top:10px">Senhas ficam salvas na sua conta e só aparecem quando você clica em “ver”. Se puder, prefira dar acesso pelo Gerenciador de Negócios em vez de guardar senhas.</p>`;
}
