/* ================= WHATSAPP (QR code via WAHA) ================= */
let wa={status:'',me:null,qr:'',configurado:null,chats:[],atual:'',msgs:[],tag:'',busca:'',carregando:false,erro:'',enviando:false};
let waTimer=null;
const waAtivo=()=>rota()==='whatsapp'&&iaServidor();
async function waStatus(){try{const r=await chamarFn('whatsapp',{acao:'status'});const antes=wa.status;wa.configurado=r.configurado!==false;wa.status=r.status||'';wa.me=r.me||null;wa.erro=r.configurado===false?r.error:(r.error||'');if(wa.status==='WORKING'&&antes!=='WORKING')waAuto();if(wa.status==='SCAN_QR_CODE'){const q=await chamarFn('whatsapp',{acao:'qr'}).catch(()=>null);wa.qr=q&&q.imagem||wa.qr}else wa.qr=''}catch(e){wa.erro=e.message||String(e)}}
async function waChats(){const {data}=await sb.from('registros').select('id,data').eq('col','wa_chats');const novos=(data||[]).map(r=>({...r.data,chatId:r.id}));const antes=new Set(wa.chats.map(c=>c.chatId));const temNovo=wa.chats.length&&novos.some(c=>!antes.has(c.chatId));wa.chats=novos.sort((a,b)=>String(b.ultimaEm||'').localeCompare(String(a.ultimaEm||'')));if(temNovo)carregarSupa()}
async function waMsgs(){if(!wa.atual){wa.msgs=[];return}const {data}=await sb.from('registros').select('id,data').eq('col','wa_msgs').filter('data->>chatId','eq',wa.atual).limit(500);wa.msgs=(data||[]).map(r=>({...r.data,id:r.id})).filter(m=>String(m.texto||'').trim()).sort((a,b)=>String(a.em).localeCompare(String(b.em))).filter((m,i,A)=>!(m.de==='eu'&&A.slice(Math.max(0,i-3),i).some(x=>x.de==='eu'&&x.texto===m.texto&&Math.abs(new Date(m.em)-new Date(x.em))<180000))).sort((a,b)=>String(a.em).localeCompare(String(b.em)))}
async function waTick(primeira){
  if(!waAtivo()){clearInterval(waTimer);waTimer=null;return}
  const caixa=$('#waMsgs');const noFim=caixa?caixa.scrollHeight-caixa.scrollTop-caixa.clientHeight<60:true;
  await Promise.all([waStatus(),waChats(),waMsgs(),waAcks()]);
  if(!waAtivo())return;
  const txt=$('#waTxt');const v=txt?txt.value:'';const foco=document.activeElement&&document.activeElement.id==='waTxt';
  const sigAgora=JSON.stringify([wa.status,wa.qr,wa.erro,wa.chats,wa.msgs.map(m=>m.id+(m.reacao||'')),wa.acks]);if(!primeira&&sigAgora===wa.sig)return;wa.sig=sigAgora;
  render();const t2=$('#waTxt');if(t2){t2.value=v;if(foco)t2.focus()}
  const c2=$('#waMsgs');if(c2&&(noFim||primeira))c2.scrollTop=c2.scrollHeight;
}
function waAuto(){if(wa.status==='WORKING'&&S.config&&!S.config.waImportado)setTimeout(()=>waImportar(false),3000)}
function waIniciar(){if(waTimer||!iaServidor())return;waTick(true);waTimer=setInterval(()=>waTick(false),4000)}
window.addEventListener('hashchange',()=>{if(rota()==='whatsapp')waIniciar()});
async function waSalvarChat(chatId,mudar){const {data}=await sb.from('registros').select('data').eq('col','wa_chats').eq('id',chatId).limit(1);const cur=(data&&data[0]&&data[0].data)||wa.chats.find(c=>c.chatId===chatId)||{};const n={...cur,...mudar};delete n.chatId;await sbSet('wa_chats',chatId,n);const i=wa.chats.findIndex(c=>c.chatId===chatId);if(i>=0)wa.chats[i]={...wa.chats[i],...mudar};render()}
const hora=s=>{const d=new Date(s);if(isNaN(d))return '';const h=new Date();return d.toDateString()===h.toDateString()?d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})};
function vWhatsApp(){
  if(!iaServidor())return `<div class="hd"><div><h2>WhatsApp</h2></div></div><div class="empty">O WhatsApp funciona no site/app do CRM, com a sua conta logada.</div>`;
  if(!waTimer)setTimeout(waIniciar,0);
  if(wa.configurado===null)return `<div class="hd"><div><h2>WhatsApp</h2><p>Conectando…</p></div></div><div class="empty">Verificando a conexão com o servidor do WhatsApp…</div>`;
  if(wa.configurado===false)return `<div class="hd"><div><h2>WhatsApp</h2><p>Receba e responda mensagens dentro do CRM.</p></div></div>
    <div class="pn"><h3>Falta ligar o servidor do WhatsApp</h3><p>Para conectar por QR code, o CRM precisa de um servidor <b>WAHA</b> ligado 24 horas (é ele que mantém o WhatsApp Web aberto). Depois de publicar o WAHA, cadastre no Supabase (Edge Functions → Secrets) os segredos <code>WAHA_URL</code> (endereço do servidor) e <code>WAHA_API_KEY</code> (a chave que você definiu no WAHA). Volte aqui e clique em Conectar.</p><p class="sm mu">${esc(wa.erro||'')}</p></div>`;
  const conectado=wa.status==='WORKING';
  const tags=[...new Set(wa.chats.flatMap(c=>c.etiquetas||[]))].sort();
  const q=norm(wa.busca);
  const L=wa.chats.filter(c=>(!wa.tag||(c.etiquetas||[]).includes(wa.tag))&&(!q||norm(c.nome+' '+(c.numero||'')+' '+(c.ultima||'')).includes(q)));
  const at=wa.chats.find(c=>c.chatId===wa.atual);
  const topo=`<div class="hd"><div><h2>WhatsApp</h2><p>${conectado?`Conectado${wa.me?' como '+esc(wa.me.pushName||String(wa.me.id||'').split('@')[0]):''}. Só entram no CRM as conversas que você escolher.`:'Conecte o seu WhatsApp lendo o QR code.'}</p></div><div class="bar">${conectado?`<span class="sm mu" id="waImp"></span><a class="btn g" href="#instagram" data-act="ig-direct-ir">📸 Direct do Instagram${igNaoLidas()?` <span class="tag pri">${igNaoLidas()}</span>`:''}</a><button class="btn g" data-act="wa-importar">Puxar conversas antigas</button><button class="btn g" data-act="wa-sair">Desconectar</button>`:'<button class="btn" data-act="wa-conectar">Conectar</button>'}</div></div>`;
  if(!conectado)return topo+`<div class="pn waqr"><div>${wa.qr?`<img src="${esc(wa.qr)}" alt="QR code do WhatsApp">`:`<div class="empty" style="width:260px;height:260px;display:grid;place-items:center">${wa.status==='SCAN_QR_CODE'?'Carregando QR code…':wa.status==='STARTING'?'Iniciando…':'Clique em Conectar'}</div>`}</div><div><h3>Como conectar</h3><ol><li>Clique em <b>Conectar</b>.</li><li>No celular, abra o WhatsApp → <b>Aparelhos conectados</b> → <b>Conectar um aparelho</b>.</li><li>Aponte a câmera para o QR code.</li></ol><p class="sm mu">Status: ${esc(wa.status||'—')}. ${esc(wa.erro||'')}</p><p class="sm" style="color:var(--wa)">Conexão por QR code não é oficial do WhatsApp e pode levar ao bloqueio do número. Evite disparos em massa.</p></div></div>`;
  if(wa.atual&&!at&&wa.chats.length)wa.atual=null;
  return topo+`<div class="wacx ${wa.atual&&at?'aberto':''} ${wa.det?'det':''}"><aside class="wal">
    <input id="waBusca" data-keep placeholder="Buscar conversa" value="${esc(wa.busca)}">
    ${tags.length?`<div class="watags"><button class="tag${!wa.tag?' pri':''}" data-act="wa-tag" data-t="">Todas</button>${tags.map(t=>`<button class="tag${wa.tag===t?' pri':''}" data-act="wa-tag" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>`:''}
    <div class="walist">${L.length?L.map(c=>`<button class="wac${c.chatId===wa.atual?' on':''}${c.naoLidas?' nl':''}" data-act="wa-abrir" data-id="${esc(c.chatId)}">${waAv(c)}<div class="wacb"><div class="wan"><b>${esc(waNome(c))}${waQuente(c)?' <em class="hot" title="Lead quente">🔥</em>':''}</b><span>${esc(hora(c.ultimaEm))}</span></div><div class="wau"><span>${c.ultimaDe==='eu'?'Você: ':''}${esc(String(c.ultima||'').slice(0,60))}</span>${c.naoLidas?`<i>${c.naoLidas}</i>`:''}</div>${(c.etiquetas||[]).length?`<div class="wat">${c.etiquetas.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>`:''}</div></button>`).join(''):'<p class="mu sm" style="padding:10px">Nenhuma conversa ainda. Quando alguém mandar mensagem, ela aparece aqui.</p>'}</div>
  </aside><section class="wam">${at?`<header class="wah"><button class="ic wavolta" data-act="wa-voltar" aria-label="Voltar">←</button>${waAv(at)}<div style="flex:1;min-width:0"><b>${esc(waNome(at))}</b><div class="sm mu">${esc(at.numero?'+'+at.numero:'')} · ${at.clienteId&&cli(at.clienteId)?'<span style="color:var(--ok)">no CRM</span>':'fora do CRM'}</div></div><button class="btn g s wadbtn" data-act="wa-det">Detalhes</button></header>
    ${waAvisoBloq(at)}<div class="wamsgs" id="waMsgs">${wa.msgs.length?waBolhas(wa.msgs):'<p class="mu sm">Sem mensagens carregadas.</p>'}</div>
    <div id="waFu">${waFuHTML()}</div>${waAgHTML()}${wa.resp?`<div class="waresp"><div><b>Respondendo</b><span>${esc(String(wa.resp.texto||'').slice(0,120))}</span></div><button type="button" class="ic" data-act="wa-resp-x" aria-label="Cancelar resposta">✕</button></div>`:''}${wa.grav?`<div class="wagrav"><span class="rec">●</span> Gravando áudio <b id="waGravT">0:00</b><span style="flex:1"></span><button type="button" class="btn g s" data-act="wa-grav-x">Cancelar</button><button type="button" class="btn s" data-act="wa-grav-ok">Enviar áudio</button></div>`:''}${wa.stk?`<div class="wastkp">${waFigurinhas().map(p=>`<button type="button" data-act="wa-stk" data-p="${esc(p)}"><img data-mp="${esc(p)}" alt=""></button>`).join('')||'<p class="mu sm" style="margin:6px">As figurinhas que você receber aparecem aqui para reenviar.</p>'}</div>`:''}<form id="waForm" class="chatin wacomp"><input type="file" id="waArq" hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.csv"><button type="button" class="ic" data-act="wa-anexo" title="Enviar foto, vídeo ou arquivo" aria-label="Anexar">📎</button><button type="button" class="ic" data-act="wa-stkp" title="Figurinhas" aria-label="Figurinhas">🧩</button><button type="button" class="ic" data-act="wa-ag" title="Agendar mensagem" aria-label="Agendar mensagem">⏰</button><div class="waemo"><button type="button" class="ic" data-act="wa-emo" aria-label="Emojis" title="Emojis">😊</button>${wa.emo?`<div class="emop">${EMOJIS.map(x=>`<button type="button" data-act="wa-emoi" data-e="${x}">${x}</button>`).join('')}</div>`:''}</div><button type="button" class="btn g s" data-act="wa-fu" title="Sugerir follow-up com IA">✨ Follow-up</button><textarea id="waTxt" data-keep rows="2" placeholder="Mensagem…" title="Linha em branco = mensagem separada"></textarea><button type="button" class="ic mic" data-act="voz" data-alvo="waTxt" aria-label="Ditar texto" title="Ditar (vira texto)">🗣️</button><button type="button" class="ic" data-act="wa-grav" aria-label="Gravar áudio" title="Gravar e enviar áudio">🎙️</button><button class="btn" type="submit"${wa.enviando?' disabled':''}>Enviar</button></form>`:'<div class="empty" style="margin:auto">Escolha uma conversa.</div>'}</section>${at?`<aside class="wad">${waDet(at,tags)}</aside>`:''}</div>`;
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='as-abrir'){e.preventDefault();abrirAssinatura(el.dataset.id)}
  if(a==='as-status'){el.disabled=true;el.textContent='Consultando…';await statusAssinatura(el.dataset.id)}
  if(a==='as-copiar'){navigator.clipboard.writeText(el.dataset.t).then(()=>toast('Link copiado.'),()=>toast('Não foi possível copiar.'))}
  if(a==='wa-conectar'){el.disabled=true;el.textContent='Conectando…';try{await chamarFn('whatsapp',{acao:'conectar'});toast('Leia o QR code com o seu WhatsApp.');}catch(err){toast('WhatsApp: '+(err.message||err))}waTick(true)}
  if(a==='wa-sair'){confirmar('Desconectar o WhatsApp do CRM? As conversas salvas continuam aqui.',async()=>{try{await chamarFn('whatsapp',{acao:'sair'});toast('WhatsApp desconectado.')}catch(err){toast(err.message||String(err))}waTick(false)});const b=$('#cfOk');if(b)b.textContent='Desconectar'}
  if(a==='wa-abrir'){wa.atual=el.dataset.id;wa.addOpen=false;const nt=$('#waNota');if(nt)nt.value='';wa.msgs=[];render();await waMsgs();render();const c=$('#waMsgs');if(c)c.scrollTop=c.scrollHeight;const at=wa.chats.find(x=>x.chatId===wa.atual);if(at&&at.naoLidas)waSalvarChat(wa.atual,{naoLidas:0})}
  if(a==='wa-voltar'){wa.atual='';render()}
  if(a==='wa-tag'){wa.tag=el.dataset.t;render()}
  if(a==='wa-rmtag'){const at=wa.chats.find(x=>x.chatId===wa.atual);if(at)waSalvarChat(wa.atual,{etiquetas:(at.etiquetas||[]).filter(t=>t!==el.dataset.t)})}
});
document.addEventListener('submit',async e=>{
  if(e.target.id==='waTagForm'){e.preventDefault();const v=$('#waTagNova').value.trim();const at=wa.chats.find(x=>x.chatId===wa.atual);if(v&&at&&!(at.etiquetas||[]).includes(v))waSalvarChat(wa.atual,{etiquetas:[...(at.etiquetas||[]),v]})}
  if(e.target.id==='waForm'){e.preventDefault();const t=$('#waTxt');const v=t.value.trim();if(!v||!wa.atual||wa.enviando)return;wa.enviando=true;
    v.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean).forEach((x,k)=>wa.msgs.push({de:'eu',texto:x,em:new Date().toISOString(),id:'tmp'+Date.now()+k}));t.value='';render();const c=$('#waMsgs');if(c)c.scrollTop=c.scrollHeight;
    try{const partes=v.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);for(let k=0;k<partes.length;k++){if(k)await new Promise(r=>setTimeout(r,900));const kk=wa.atual+'|'+partes[k];if(Date.now()-(waRecentes.get(kk)||0)<8000)continue;waRecentes.set(kk,Date.now());const rr=await chamarFn('whatsapp',{acao:'enviar',chatId:wa.atual,texto:partes[k],...(wa.resp&&!k?{replyTo:wa.resp.id}:{})});await waRegistrar(wa.atual,partes[k],rr&&rr.id)}}catch(err){toast('Não enviado: '+(err.message||err));const tt=$('#waTxt');if(tt)tt.value=v}
    wa.enviando=false;wa.resp=null;setTimeout(()=>waTick(false),1200)}
});
function waDet(at,tags){
  const c=at.clienteId&&cli(at.clienteId);const t=at.trabalhoId&&trab(at.trabalhoId);
  const linha=(r,v)=>`<div class="wadl"><span>${r}</span><div>${v}</div></div>`;
  const etiq=`<h4>Agente IA</h4><select data-chg="ag-wa" style="margin-bottom:12px">${opts([['','Desligado nesta conversa'],['ativo','Ativo (responde sozinho)'],['pausado','Pausado'],['humano','Você assumiu']],at.agente||'')}</select><h4>Etiquetas</h4><div class="watagbar">${(at.etiquetas||[]).map(x=>`<span class="tag pri">${esc(x)} <button class="tx" data-act="wa-rmtag" data-t="${esc(x)}" aria-label="Remover etiqueta">×</button></span>`).join('')}<form id="waTagForm" class="watagin"><input id="waTagNova" placeholder="+ etiqueta" list="waTagsDl"><datalist id="waTagsDl">${['Novo lead','Orçamento','Negociando','Cliente','Suporte','Urgente'].concat(tags).filter((v,i,a)=>a.indexOf(v)===i).map(x=>`<option value="${esc(x)}">`).join('')}</datalist></form></div>`;
  const notas=c?S.notas.filter(n=>n.clienteId===c.id).sort((a,b)=>String(b.criado).localeCompare(String(a.criado))).map(n=>({id:n.id,txt:n.texto,em:n.criado,cli:1})):(at.notas||[]).slice().reverse();
  const anot=`<h4>Anotações</h4><textarea id="waNota" data-keep rows="2" placeholder="Escreva uma anotação…"></textarea><div class="bar" style="justify-content:flex-end;margin:6px 0 8px"><button class="btn g s" data-act="wa-nota">Salvar anotação</button></div>${notas.length?notas.map(n=>`<div class="nt"><div class="mu"><span>${esc(new Date(n.em).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}))}</span><button class="ic" data-act="wa-rmnota" data-id="${esc(n.id)}" data-cli="${n.cli?1:''}" aria-label="Excluir anotação">✕</button></div>${esc(n.txt)}</div>`).join(''):'<p class="mu sm">Nenhuma anotação.</p>'}`;
  if(!c)return `<div class="wadh"><b>Fora do CRM</b><button class="ic wadfecha" data-act="wa-det" aria-label="Fechar detalhes">✕</button></div>
    ${!wa.addOpen?`<button class="btn" style="width:100%" data-act="wa-addopen">+ Adicionar ao CRM</button>`:`<div class="wadf"><label>Nome<input id="waAddNome" value="${esc(at.nome||'')}"></label>
    <label>Etapa<select id="waAddEtapa">${opts(ETAPAS,'lead')}</select></label>
    <label>Valor<input id="waAddValor" type="number" min="0" step="0.01" placeholder="+ valor"></label>
    <label>Responsável<input id="waAddResp" value="${esc(emp().rep||'')}"></label>
    <label class="ck2"><input type="checkbox" id="waAddCard" checked> Criar cartão no Kanban</label>
    <button class="btn" data-act="wa-add">Adicionar ao CRM</button>
    ${S.clientes.length?`<label style="margin-top:8px">Ou vincular a um cliente que já existe<select id="waVinc"><option value="">Escolher…</option>${S.clientes.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(x=>`<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('')}</select></label>`:''}<button class="btn g s" data-act="wa-addopen">Cancelar</button></div>`}${etiq}${anot}`;
  return `<div class="wadh"><b>${esc(c.nome)}</b><button class="ic wadfecha" data-act="wa-det" aria-label="Fechar detalhes">✕</button></div>
    ${linha('Etapa',`<select data-wacli="etapa">${opts(ETAPAS,c.etapa||'lead')}</select>`)}
    ${linha('Kanban',t?`<select data-watrab="status">${opts(ST,t.status)}</select>`:`<button class="btn g s" data-act="wa-card">+ Criar cartão</button>`)}
    ${linha('Valor',`<input data-wacli="valor" type="number" min="0" step="0.01" placeholder="+ valor" value="${esc(c.valor||'')}">`)}
    ${linha('Responsável',`<input data-wacli="atendente" placeholder="Quem atende" value="${esc(c.atendente||'')}">`)}
    ${linha('Criado',esc(fd(c.criado)||'—'))}
    <p class="sm" style="margin:6px 0 0"><a href="#c-${esc(c.id)}">Abrir ficha do cliente →</a> · <a href="#" data-act="wa-desv">desvincular</a></p>${waContratos(c,at)}${etiq}${anot}`;
}
async function waCriarCard(at,clienteId){const id=uid();await salvar('trabalhos',{id,clienteId,titulo:'WhatsApp – '+(cli(clienteId)?.nome||at.nome),status:'afazer',prioridade:'media',descricao:'Conversa do WhatsApp. Última mensagem: '+String(at.ultima||'').slice(0,400),criado:new Date().toISOString(),origem:'whatsapp',waChat:at.chatId});return id}
document.addEventListener('change',e=>{
  const el=e.target;const at=wa.chats.find(x=>x.chatId===wa.atual);if(!at)return;
  if(el.dataset.wacli){const c=cli(at.clienteId);if(!c)return;const v=el.dataset.wacli==='valor'?(el.value===''?'':Number(el.value)):el.value;salvar('clientes',{...c,[el.dataset.wacli]:v})}
  if(el.dataset.watrab){const t=trab(at.trabalhoId);if(t)salvar('trabalhos',{...t,status:el.value})}
  if(el.id==='waVinc'&&el.value){waSalvarChat(at.chatId,{clienteId:el.value});toast('Conversa vinculada ao cliente.')}
});
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;const at=wa.chats.find(x=>x.chatId===wa.atual);
  if(a==='wa-det'){wa.det=!wa.det;render()}
  if(!at)return;
  if(a==='wa-add'){const nome=$('#waAddNome').value.trim()||at.nome||at.numero;const id=uid();const valor=$('#waAddValor').value;
    await salvar('clientes',{id,nome,telefone:at.numero?'+'+at.numero:'',origem:'WhatsApp',etapa:$('#waAddEtapa').value,valor:valor===''?'':Number(valor),atendente:$('#waAddResp').value.trim(),tags:(at.etiquetas||[]).join(', '),criado:new Date().toISOString()});
    for(const n of (at.notas||[]))await salvar('notas',{id:uid(),clienteId:id,texto:n.txt,criado:n.em});
    const mud={clienteId:id,notas:[]};if($('#waAddCard').checked)mud.trabalhoId=await waCriarCard(at,id);
    await waSalvarChat(at.chatId,mud);['waAddNome','waAddValor','waAddResp'].forEach(k=>{const x=$('#'+k);if(x)x.value=''});toast('Conversa adicionada ao CRM.')}
  if(a==='wa-card'){const id=await waCriarCard(at,at.clienteId);await waSalvarChat(at.chatId,{trabalhoId:id});toast('Cartão criado no Kanban.')}
  if(a==='wa-desv'){e.preventDefault();waSalvarChat(at.chatId,{clienteId:'',trabalhoId:''});toast('Conversa desvinculada. O cliente continua no CRM.')}
  if(a==='wa-nota'){const t=$('#waNota');const v=t.value.trim();if(!v){t.focus();return}t.value='';const c=cli(at.clienteId);
    if(c)salvar('notas',{id:uid(),clienteId:c.id,texto:v,criado:new Date().toISOString()});else waSalvarChat(at.chatId,{notas:[...(at.notas||[]),{id:uid(),txt:v,em:new Date().toISOString()}]})}
  if(a==='wa-rmnota'){if(el.dataset.cli)remover('notas',el.dataset.id);else waSalvarChat(at.chatId,{notas:(at.notas||[]).filter(n=>n.id!==el.dataset.id)})}
});
async function waRegistrar(chatId,texto,idw){const em=new Date().toISOString();
  try{const {data:ja}=await sb.from('registros').select('id').eq('col','wa_msgs').eq('data->>chatId',chatId).eq('data->>de','eu').eq('data->>texto',texto).gte('data->>em',new Date(Date.now()-120000).toISOString()).limit(1);
    if(!(ja&&ja.length))await sbSet('wa_msgs',idw||'crm_'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),{chatId,de:'eu',texto,em,crm:true});
    const cur=wa.chats.find(c=>c.chatId===chatId);if(cur)await waSalvarChat(chatId,{ultima:texto,ultimaEm:em,ultimaDe:'eu',naoLidas:0})}catch(e){console.warn(e)}}
function waChatDo(cid){const c=wa.chats.find(x=>x.clienteId===cid);if(c)return c.chatId;const t=telWa((cli(cid)||{}).telefone);return t?t+'@c.us':''}
const waRecentes=new Map();
async function waMandar(cid,texto){const chatId=waChatDo(cid);if(!chatId)throw new Error('cliente sem WhatsApp cadastrado');
  const kk=chatId+'|'+texto,ag=Date.now();if(ag-(waRecentes.get(kk)||0)<8000)return 'crm';waRecentes.set(kk,ag);
  try{await chamarFn('whatsapp',{acao:'enviar',chatId,texto});await waRegistrar(chatId,texto);return 'crm'}
  catch(e){const t=telWa((cli(cid)||{}).telefone);if(t){window.open('https://wa.me/'+t+'?text='+encodeURIComponent(texto),'_blank','noopener');return 'wa.me'}throw e}}
function waContratos(c,at){const CT=S.contratos.filter(o=>o.clienteId===c.id);
  return `<h4>Contratos</h4>${CT.length?CT.map(o=>{const lk=o.assinatura&&(o.assinatura.signatarios||[]).find(x=>x.papel==='contratante');return `<div class="li" style="padding:6px 0"><div><b class="sm">${esc(MOD[o.modelo]?.curto||MOD[o.modelo]?.nome||'Contrato')}</b> ${tagCt(o.status)}</div><div class="bar">${!o.assinatura?`<button class="btn g s" data-act="as-abrir" data-id="${esc(o.id)}">Assinar</button>`:lk&&lk.link&&!lk.assinado?`<button class="btn s" data-act="wa-ctlink" data-id="${esc(o.id)}">Mandar link aqui</button>`:`<button class="btn g s" data-act="as-abrir" data-id="${esc(o.id)}">Ver</button>`}</div></div>`}).join(''):'<p class="mu sm">Nenhum contrato.</p>'}<p class="sm"><a href="#contratos">+ Novo contrato</a></p>`}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='as-wa'){const o=S.contratos.find(x=>x.id===el.dataset.id);if(!o)return;el.disabled=true;try{const r=await waMandar(o.clienteId,el.dataset.t);toast(r==='crm'?'Link enviado pelo WhatsApp do CRM.':'Abrimos o WhatsApp com a mensagem pronta.')}catch(err){toast('WhatsApp: '+(err.message||err))}el.disabled=false}
  if(a==='wa-ctlink'){const o=S.contratos.find(x=>x.id===el.dataset.id);const at=wa.chats.find(x=>x.chatId===wa.atual);const lk=o&&(o.assinatura?.signatarios||[]).find(x=>x.papel==='contratante');if(!o||!at||!lk)return;el.disabled=true;
    try{const tx=`Olá, ${(lk.nome||'').split(' ')[0]}! Segue o link para assinar o contrato com a Criar Araújo: ${lk.link}`;await chamarFn('whatsapp',{acao:'enviar',chatId:at.chatId,texto:tx});await waRegistrar(at.chatId,tx);toast('Link enviado na conversa.');setTimeout(()=>waTick(false),1200)}catch(err){toast('Não enviado: '+(err.message||err))}el.disabled=false}
});
document.addEventListener('input',e=>{if(e.target.id==='waBusca'){wa.busca=e.target.value;render()}});
document.addEventListener('keydown',e=>{if(e.target.id==='waTxt'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#waForm').requestSubmit()}});

document.addEventListener('click',e=>{if(e.target.closest('[data-act=min-nav]')){const sh=document.querySelector('.shell');sh.classList.toggle('min');try{localStorage.setItem('crm-navmin',sh.classList.contains('min')?'1':'')}catch(x){}}});
try{if(localStorage.getItem('crm-navmin'))document.querySelector('.shell').classList.add('min')}catch(x){}

let kbEd=null;
function kbModal(){if(!kbEd)kbEd=ST.map(x=>x.slice());
  abrir(`<h2>Colunas do Kanban</h2><p class="sm mu" style="margin-top:-6px">Renomeie, reordene, adicione ou remova. Cartões de uma coluna removida vão para a primeira coluna.</p>
  <div id="kbL">${kbEd.map(([k,l],i)=>`<div class="bar" style="margin-bottom:6px;flex-wrap:nowrap"><input data-kbn="${i}" value="${esc(l)}" style="flex:1"><button class="ic" data-act="kb-up" data-i="${i}" aria-label="Subir" ${i?'':'disabled'}>↑</button><button class="ic" data-act="kb-dn" data-i="${i}" aria-label="Descer" ${i<kbEd.length-1?'':'disabled'}>↓</button><button class="ic" data-act="kb-rm" data-i="${i}" aria-label="Remover coluna" ${kbEd.length>1?'':'disabled'}>✕</button></div>`).join('')}</div>
  <div class="bar" style="margin-top:8px;flex-wrap:nowrap"><input id="kbNova" placeholder="Nova coluna" style="flex:1"><button class="btn g" data-act="kb-add">+ Adicionar</button></div>
  <div class="ft"><button class="btn g" data-act="kb-pad">Restaurar padrão</button><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" data-act="kb-salvar">Salvar</button></div>`);}
const kbLer=()=>document.querySelectorAll('[data-kbn]').forEach(x=>{const v=x.value.trim();if(v)kbEd[+x.dataset.kbn][1]=v});
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,i=+el.dataset.i;
  if(a==='kb-cols'){kbEd=null;kbModal()}
  if(!/^kb-/.test(a)||a==='kb-cols'||!kbEd)return;kbLer();
  if(a==='kb-up'&&i>0){[kbEd[i-1],kbEd[i]]=[kbEd[i],kbEd[i-1]];kbModal()}
  if(a==='kb-dn'&&i<kbEd.length-1){[kbEd[i+1],kbEd[i]]=[kbEd[i],kbEd[i+1]];kbModal()}
  if(a==='kb-rm'&&kbEd.length>1){const n=S.trabalhos.filter(t=>stDe(t)===kbEd[i][0]).length;kbEd.splice(i,1);kbModal();if(n)toast(n+' cartão(ões) irão para "'+kbEd[0][1]+'" ao salvar.')}
  if(a==='kb-add'){const v=$('#kbNova').value.trim();if(!v){$('#kbNova').focus();return}kbEd.push(['c'+Date.now().toString(36),v]);kbModal();setTimeout(()=>$('#kbNova')?.focus(),0)}
  if(a==='kb-pad'){kbEd=ST_PAD.map(x=>x.slice());kbModal()}
  if(a==='kb-salvar'){const ks=new Set(kbEd.map(x=>x[0]));
    for(const t of S.trabalhos)if(!ks.has(stDe(t)))await salvar('trabalhos',{...t,status:kbEd[0][0]});
    await salvarConfig({colunas:kbEd});kbEd=null;fechar();render();toast('Colunas salvas.')}
});
document.addEventListener('keydown',e=>{if(e.target.id==='kbNova'&&e.key==='Enter'){e.preventDefault();document.querySelector('[data-act=kb-add]')?.click()}});

let waImportando=false;
async function waImportar(manual){if(waImportando)return;waImportando=true;let off=0,tot=0,msgs=0;const st=t=>{const e=$('#waImp');if(e)e.textContent=t};
  try{for(let i=0;i<20;i++){st(`Puxando conversas… ${tot}`);const r=await chamarFn('whatsapp',{acao:'importar',offset:off});
      if(r.semHistorico){st('');if(manual)abrir(`<h2>Puxar conversas antigas</h2><p>Esta conexão ainda não guarda o histórico. Para trazer as conversas antigas, o CRM reconecta o WhatsApp: você lê o QR code de novo e o celular envia o histórico (pode levar alguns minutos).</p><div class="ft"><button class="btn g" data-act="fechar">Agora não</button><button class="btn" data-act="wa-histon">Reconectar e puxar</button></div>`);return}
      tot+=r.importadas||0;msgs+=r.mensagens||0;if(r.fim)break;off=r.proximo}
    await salvarConfig({waImportado:true});st('');toast(`${tot} conversas e ${msgs} mensagens importadas.`);waTick(true)}
  catch(e){st('');if(manual)toast('Histórico: '+(e.message||e))}finally{waImportando=false}}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;
  if(el.dataset.act==='wa-importar')waImportar(true);
  if(el.dataset.act==='wa-histon'){fechar();try{await chamarFn('whatsapp',{acao:'ativarHistorico'});await salvarConfig({waImportado:false});toast('Leia o QR code de novo para puxar o histórico.')}catch(err){toast(err.message||String(err))}waTick(true)}});

const EMOJIS='😊 😂 🤣 😅 😉 😍 🥰 😎 🤩 🙏 👏 🙌 👍 👊 💪 🔥 ✨ 🚀 💡 📈 🎯 ✅ 📅 📞 💬 👀 🤝 🎉 ❤️ 💛 🍔 🍟 🍕 🍰 🦷 💈 🏠 📸 🎬 💻'.split(' ');
let waFu={chat:'',lista:[],carregando:false,erro:''};
function waFuHTML(){if(waFu.chat!==wa.atual||(!waFu.lista.length&&!waFu.carregando&&!waFu.erro))return '';
  return `<div class="wafu">${waFu.carregando?'<span class="sm mu">Pensando em follow-ups…</span>':waFu.erro?`<span class="sm" style="color:var(--bad)">${esc(waFu.erro)}</span>`:waFu.lista.map((f,i)=>`<button type="button" class="wafuc" data-act="wa-fuuse" data-i="${i}"><span class="tag pri">${esc(f.tom||'')}</span>${f.partes.map(t=>`<span class="wafub">${esc(t)}</span>`).join('')}</button>`).join('')}<button type="button" class="ic" data-act="wa-fux" aria-label="Fechar sugestões">✕</button></div>`}
async function waSugerir(){const at=wa.chats.find(x=>x.chatId===wa.atual);if(!at)return;
  waFu={chat:wa.atual,lista:[],carregando:true,erro:''};render();
  const c=at.clienteId&&cli(at.clienteId);
  const hist=wa.msgs.slice(-25).map(m=>`[${new Date(m.em).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}] ${m.de==='eu'?'EU (Criar Araújo)':'CLIENTE'}: ${m.texto}`).join('\n');
  const ult=wa.msgs[wa.msgs.length-1];const dias=ult?Math.round((Date.now()-new Date(ult.em))/864e5):0;
  const sys=`Você é o Kauan, dono da Criar Araújo (marketing em Campinas: tráfego pago, social media, vídeo, sites). Você escreve no WhatsApp do jeito que uma pessoa real escreve no celular: frases curtas, informal, português do Brasil falado, pode usar "vc", "tá", "blz", "kkk" quando combinar, emoji só às vezes e no lugar certo.
PROIBIDO soar como IA ou robô de vendas: nada de "Espero que esteja bem", "Gostaria de saber", "Fico à disposição", "Atenciosamente", "Não hesite", "solução", "alavancar", "potencializar", travessões, listas, ponto e vírgula ou frases perfeitinhas. Não comece todas com "Oi". Não invente preço, prazo ou promessa que não está na conversa.
Cada follow-up é dividido em 1 a 3 mensagens curtas (como alguém manda em sequência no WhatsApp), cada uma com no máximo ~15 palavras.`;
  const p=`Contato: ${at.nome||''}${c?` (cliente no CRM, etapa: ${lab(ETAPAS,c.etapa||'lead')}${c.valor?', valor '+money(c.valor):''})`:''}.
Última mensagem há ${dias} dia(s), enviada por ${ult?(ult.de==='eu'?'mim':'o cliente'):'—'}.
Etiquetas: ${(at.etiquetas||[]).join(', ')||'nenhuma'}.
Conversa (mais recente no fim):
${hist||'(sem mensagens)'}

Escreva 4 follow-ups para ESTE momento da conversa, um de cada tom: Leve, Engraçado (sem forçar), Objetivo, Direto (com próxima ação clara, ex.: marcar uma call, mandar a proposta). Retome algo específico do que foi falado.
Responda só JSON: {"sugestoes":[{"tom":"Leve","partes":["msg 1","msg 2"]},...]}`;
  try{const raw=await iaChamar([{role:'user',content:p}],{system:sys,max:1200,formato:'json'});
    const j=lerJSON(raw)||{};
    waFu.lista=(j.sugestoes||[]).map(x=>({tom:x.tom,partes:(Array.isArray(x.partes)?x.partes:String(x.texto||'').split(/\n\s*\n/)).map(t=>String(t).trim()).filter(Boolean).slice(0,3)})).filter(x=>x.partes.length).slice(0,5);if(!waFu.lista.length)throw new Error('sem sugestões')}
  catch(e){waFu.erro='Não deu para sugerir agora: '+(e.message||e)}
  waFu.carregando=false;render()}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='wa-fu')waSugerir();
  if(a==='wa-fux'){waFu={chat:'',lista:[],carregando:false,erro:''};render()}
  if(a==='wa-fuuse'){const f=waFu.lista[+el.dataset.i];const t=$('#waTxt');if(f&&t){t.value=f.partes.join('\n\n');waFu={chat:'',lista:[],carregando:false,erro:''};render();const t2=$('#waTxt');if(t2){t2.value=f.partes.join('\n\n');t2.focus()}}}
  if(a==='wa-emo'){wa.emo=!wa.emo;render()}
  if(a==='wa-emoi'){const t=$('#waTxt');if(t){const i=t.selectionStart??t.value.length;t.value=t.value.slice(0,i)+el.dataset.e+t.value.slice(t.selectionEnd??i);t.focus();t.selectionStart=t.selectionEnd=i+el.dataset.e.length}}
});
document.addEventListener('click',e=>{const el=e.target.closest('[data-act=wa-addopen]');if(el){wa.addOpen=!wa.addOpen;render()}});