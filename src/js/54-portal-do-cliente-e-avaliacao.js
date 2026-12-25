/* ================= Portal do cliente e avaliação ================= */
async function cpTxt(l,ok){let feito=false;
  try{const ta=document.createElement('textarea');ta.value=l;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:-1000px;opacity:0';document.body.appendChild(ta);ta.select();feito=document.execCommand('copy');ta.remove()}catch(x){}
  if(!feito&&navigator.clipboard)feito=await Promise.race([navigator.clipboard.writeText(l).then(()=>true,()=>false),new Promise(r=>setTimeout(()=>r(false),1500))]);
  if(feito)toast(ok);else abrir(`<h2>Copie o link</h2><textarea id="cpBox" style="min-height:120px" readonly>${esc(l)}</textarea><div class="ft"><button class="btn g" data-act="fechar">Fechar</button><a class="btn" href="${esc(/^https:/.test(l)?l:'#')}" target="_blank" rel="noopener">Abrir</a></div>`)}
const urlPub=p=>'https://crm.criararaujo.com.br/'+p;
async function tokenCli(c,k){if(c[k])return c[k];const t=tok36();await salvar('clientes',{...cli(c.id),[k]:t});return t}
const linkPortal=async c=>urlPub('portal.html?t='+await tokenCli(c,'portalToken'));
const linkAval=async c=>urlPub('avaliar.html?t='+await tokenCli(c,'avalToken'));
const MSG_NPS_PAD='Oi {nome}! Tudo certo? 😊\n\nAcabamos de entregar {trabalho}. Queria muito saber o que você achou, leva 10 segundos:\n{link}';
async function pedirAval(cid,titulo){const c=cli(cid);if(!c)return;const l=await linkAval(c);
  const txt=(S.config.msgNps||MSG_NPS_PAD).replace(/\{nome\}/g,pNome(c.responsavel||c.nome)).replace(/\{trabalho\}/g,titulo||'o seu trabalho').replace(/\{link\}/g,l);
  try{await mandarPartes(cid,txt.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean));toast('Pedido de avaliação enviado no WhatsApp.')}catch(e){cpTxt(txt,'Sem WhatsApp do cliente: mensagem copiada.')}}
const salvarB=salvar;
salvar=async function(col,obj){const ant=col==='trabalhos'?trab(obj.id):null;const antP=col==='pagamentos'?S.pagamentos.find(x=>x.id===obj.id):null;await salvarB(col,obj);
  if(col==='pagamentos'&&obj.status==='pago'&&(!antP||antP.status!=='pago')&&!obj.reciboEnviado&&S.config.reciboAuto!==false&&modo==='nuvem')reciboAuto(obj);
  if(col==='trabalhos'&&obj.status==='concluido'&&(!ant||ant.status!=='concluido')){
    if(obj.timerIni){const s=tmSeg(obj);await salvarB('trabalhos',{...obj,tempo:Math.round(s),timerIni:''})}
    if(S.config.npsAuto&&!obj.avalPedida&&iaServidor()){await salvarB('trabalhos',{...trab(obj.id),avalPedida:hoje()});pedirAval(obj.clienteId,obj.titulo)}}};
function abaPortal(id){const c=cli(id);const A=S.avaliacoes.filter(a=>a.clienteId===id).sort((a,b)=>(b.em||'').localeCompare(a.em||''));
  return `<div class="g2"><div class="pn"><h3>Portal do cliente</h3><p class="sm mu" style="margin-top:-4px">Página só dele: andamento dos trabalhos, posts para aprovar, arquivos e pagamentos com Pix.</p>
  <div class="bar"><button class="btn" data-act="pt-env" data-id="${esc(id)}">Enviar no WhatsApp</button><button class="btn g" data-act="pt-copy" data-id="${esc(id)}">Copiar link</button><button class="btn g" data-act="pt-abrir" data-id="${esc(id)}">Ver como cliente</button></div>
  <label class="sm mu" style="display:block;margin-top:12px"><input type="checkbox" style="width:auto;min-height:0;margin-right:6px;vertical-align:middle" data-chg="pt-arq" data-id="${esc(id)}"${c.portalArq===false?'':' checked'}> Mostrar arquivos no portal</label>
  <div style="border-top:1px solid var(--ln);margin-top:14px;padding-top:12px"><b>🔐 Login do portal</b><p class="sm mu" style="margin:4px 0 8px">${c.portalLogin?`Usuário: <b>${esc(c.portalLogin)}</b>${c.portalUltimoLogin?' · último acesso '+esc(fd(c.portalUltimoLogin)):' · ainda não entrou'}`:'O cliente ainda não tem usuário e senha. Ele também pode entrar pelo link.'}</p>
  <div class="bar"><button class="btn${c.portalLogin?' g':''}" data-act="pt-login" data-id="${esc(id)}">${c.portalLogin?'Trocar usuário ou senha':'Criar usuário e senha'}</button></div>
  <p class="sm mu" style="margin-top:6px">Endereço para entrar: ${esc(urlPub('portal.html'))}</p></div></div>
  <div class="pn"><h3>Avaliação</h3><p class="sm mu" style="margin-top:-4px">Nota de 0 a 10 e comentário. Quem dá 9 ou 10 é convidado a avaliar no Google.</p>
  <div class="bar"><button class="btn" data-act="av-env" data-id="${esc(id)}">Pedir avaliação no WhatsApp</button><button class="btn g" data-act="av-copy" data-id="${esc(id)}">Copiar link</button></div>
  ${A.length?A.map(a=>`<div class="li"><div><b style="font-family:Oswald,sans-serif;font-size:22px;color:${a.nota>=9?'var(--ok)':a.nota>=7?'var(--pri)':'var(--bad)'}">${esc(a.nota)}</b><span class="sm mu"> · ${esc(fd(a.em))}</span>${a.comentario?`<div class="sm">“${esc(a.comentario)}”</div>`:''}</div></div>`).join(''):'<p class="mu sm">Nenhuma avaliação ainda.</p>'}</div></div>`}
function ajustesNovos(){return `<div class="pn" style="margin-top:14px"><h3>Avaliação de satisfação</h3>
  <label class="sm mu" style="display:block"><input type="checkbox" style="width:auto;min-height:0;margin-right:6px;vertical-align:middle" id="npsAuto"${S.config.npsAuto?' checked':''}> Pedir avaliação no WhatsApp automaticamente quando um trabalho for marcado como entregue</label>
  <label class="sm mu" style="display:block;margin-top:6px"><input type="checkbox" style="width:auto;min-height:0;margin-right:6px;vertical-align:middle" id="reciboAuto"${S.config.reciboAuto===false?'':' checked'}> Mandar o recibo em PDF no WhatsApp do cliente quando um pagamento for marcado como pago</label>
  <label class="sm mu" style="display:block;margin-top:10px">Link de avaliação no Google (aparece para quem der 9 ou 10)<input id="gReview" value="${esc(S.config.googleReview||'')}" placeholder="https://g.page/r/…/review"></label>
  <label class="sm mu" style="display:block;margin-top:10px">Mensagem (use {nome}, {trabalho}, {link}; linha em branco = mensagem separada)<textarea id="msgNps" style="min-height:110px">${esc(S.config.msgNps||MSG_NPS_PAD)}</textarea></label>
  <div class="bar" style="justify-content:flex-end;margin-top:8px"><button class="btn" data-act="nps-salvar">Salvar</button></div></div>`}
