/* ================= Notificações ================= */
const NT={aberto:false,lista:[],rasc:[]};
const ntLidas=()=>new Set(S.config.notifLidas||[]);
const ntGet=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const ntSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
function ntGerar(){const h=hoje(),am=addDias(1),lim=addDias(-7),L=[];const add=(id,ic,t,x,q,go,urg)=>L.push({id,ic,t,x,q:q||'',go,urg:!!urg});
  S.pagamentos.filter(p=>p.status!=='pago'&&p.vencimento).forEach(p=>{if(p.vencimento<h)add('pag-atr-'+p.id+'-'+p.vencimento,'💸','Pagamento em atraso',`${cliNome(p.clienteId)} · ${money(p.valor)} · venceu ${fd(p.vencimento)}`,p.vencimento,'#pagamentos',1);else if(p.vencimento===h)add('pag-hj-'+p.id+'-'+h,'💰','Pagamento vence hoje',`${cliNome(p.clienteId)} · ${money(p.valor)}`,h,'#pagamentos')});
  S.trabalhos.filter(t=>t.status!=='concluido'&&t.prazo&&t.prazo<=am).forEach(t=>add('trab-'+t.id+'-'+t.prazo+(t.prazo<h?'-atr':''),'⏰',t.prazo<h?'Prazo estourado':t.prazo===h?'Prazo hoje':'Prazo amanhã',`${t.titulo} · ${cliNome(t.clienteId)}`,t.prazo,'#kanban',t.prazo<=h));
  S.agenda.filter(e=>e.data===h).forEach(e=>add('ag-'+e.id+'-'+h,'📅','Compromisso hoje'+(e.hora?' às '+e.hora:''),`${e.titulo}${e.clienteId?' · '+cliNome(e.clienteId):''}`,h+'T'+(e.hora||'00:00'),'#agenda'));
  S.agenda.filter(e=>String(e.id).startsWith('ag_')&&(e.criado||'')>=lim).forEach(e=>add('agnovo-'+e.id,'🤖','Agente marcou '+(/liga/i.test(e.titulo)?'uma ligação':'uma reunião'),`${e.titulo} · ${fd(e.data)}${e.hora?' às '+e.hora:''}`,e.criado,'#agenda',1));
  S.posts.filter(p=>p.respondidoEm&&p.respondidoEm.slice(0,10)>=lim&&(p.status==='aprovado'||p.status==='ajustar')).forEach(p=>add('post-'+p.id+'-'+p.respondidoEm,p.status==='aprovado'?'✅':'✏️',p.status==='aprovado'?'Post aprovado':'Cliente pediu ajuste',`${p.titulo} · ${cliNome(p.clienteId)}${p.comentario&&p.status==='ajustar'?' — “'+String(p.comentario).slice(0,60)+'”':''}`,p.respondidoEm,'#posts',p.status==='ajustar'));
  S.briefings.filter(b=>b.respondidoEm&&b.respondidoEm.slice(0,10)>=lim).forEach(b=>add('br-'+b.id+'-'+b.respondidoEm,'📝','Briefing respondido',cliNome(b.clienteId),b.respondidoEm,'#c-'+b.clienteId));
  S.avaliacoes.filter(a=>(a.em||'').slice(0,10)>=lim).forEach(a=>add('av-'+a.id+'-'+a.em,'⭐','Nova avaliação: '+a.nota+'/10',`${cliNome(a.clienteId)}${a.comentario?' — “'+String(a.comentario).slice(0,60)+'”':''}`,a.em,'#c-'+a.clienteId,a.nota<7));
  wa.chats.forEach(c=>{if(c.agente==='humano'&&(c.ultimaEm||'').slice(0,10)>=lim)add('wah-'+c.chatId+'-'+(c.ultimaEm||''),'🙋','Agente precisa de você',waNome(c)+' · '+String(c.ultima||'').slice(0,60),c.ultimaEm,'#whatsapp',1);
    else if(c.clienteId&&c.naoLidas>0&&c.ultimaDe==='contato')add('wa-'+c.chatId+'-'+(c.ultimaEm||''),'💬','Mensagem de '+waNome(c),String(c.ultima||'').slice(0,80),c.ultimaEm,'#whatsapp')});
  S.tarefas.filter(t=>!t.feita&&t.data===hoje()&&t.hora&&t.hora<=new Date().toTimeString().slice(0,5)).forEach(t=>add('tar-'+t.id+'-'+t.data,'📋','Tarefa: '+t.titulo,'Era para '+t.hora+' de hoje',t.data+'T'+t.hora,'#hoje',1));
  NT.rasc.forEach(r=>add('rasc-'+r.id+'-'+(r.criado||''),'🤖','Resposta do agente para aprovar',(r.nome||r.id)+' · “'+String(r.lead||'').slice(0,50)+'”',r.criado,'#agente'));
  const ag=new Date().toISOString(),k=n=>{const q=String(n.q||'');return q>ag?ag:q};return L.sort((a,b)=>(b.urg-a.urg)||k(b).localeCompare(k(a)))}
function ntAtualizar(avisar){if(!sbUser)return;NT.lista=ntGerar();const lidas=ntLidas(),nl=NT.lista.filter(n=>!lidas.has(n.id));
  const b=$('#ntBadge');if(b){b.textContent=nl.length>99?'99+':nl.length;b.hidden=!nl.length}
  document.title=(nl.length?'('+nl.length+') ':'')+document.title.replace(/^\(\d+\+?\) /,'');
  if(NT.aberto)ntDesenhar();
  if(avisar){const vis=new Set(ntGet('crm-nt-avisados',[]));const novos=nl.filter(n=>!vis.has(n.id));
    if(novos.length&&ntGet('crm-nt-desk',false)&&!ntGet('crm-nt-push',false)&&'Notification' in window&&Notification.permission==='granted'&&document.visibilityState!=='visible'){novos.slice(0,3).forEach(n=>{try{const x=new Notification(n.t,{body:n.x,icon:'icon-192.png',tag:n.id});x.onclick=()=>{window.focus();location.hash=n.go;ntLer([n.id]);x.close()}}catch(e){}});if(novos.length>3)try{new Notification('Mais '+(novos.length-3)+' avisos no CRM',{icon:'icon-192.png'})}catch(e){}}
    if(novos.length&&ntGet('crm-nt-som',true))ntSom();
    ntSet('crm-nt-avisados',[...new Set([...vis,...nl.map(n=>n.id)])].slice(-600))}}
function ntSom(){try{const a=new (window.AudioContext||window.webkitAudioContext)(),o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.value=880;g.gain.setValueAtTime(.0001,a.currentTime);g.gain.exponentialRampToValueAtTime(.15,a.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+.35);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.4)}catch(e){}}
function ntDesenhar(){let p=$('#ntPainel');if(!NT.aberto){if(p)p.remove();return}
  if(!p){p=document.createElement('div');p.id='ntPainel';document.body.appendChild(p)}
  const lidas=ntLidas(),nl=NT.lista.filter(n=>!lidas.has(n.id)).length;
  p.innerHTML=`<div class="nth"><b>Notificações</b>${nl?`<button class="tx" data-act="nt-todas">Marcar todas como lidas</button>`:''}</div><div class="ntl">${NT.lista.length?NT.lista.slice(0,60).map(n=>`<a href="${esc(/^[\w#./-]*$/.test(String(n.go||''))?n.go:'#')}" class="nti${lidas.has(n.id)?'':' nova'}${n.urg?' urg':''}" data-act="nt-ir" data-id="${esc(n.id)}"><span class="ntic">${n.ic}</span><span class="ntt"><b>${esc(n.t)}</b><small>${esc(n.x)}</small></span>${lidas.has(n.id)?'':'<i class="ntp"></i>'}</a>`).join(''):'<p class="mu sm" style="padding:18px;text-align:center">Nenhuma notificação. Tudo em dia ✨</p>'}</div>
  <div class="ntf"><a href="#ajustes" data-act="nt-cfg">Configurar avisos</a></div>`}
async function ntLer(ids){const L=[...new Set([...(S.config.notifLidas||[]),...ids])];const vivos=new Set(NT.lista.map(n=>n.id));await salvarConfig({notifLidas:L.filter(x=>vivos.has(x)).slice(-500)});ntAtualizar()}
async function ntBuscar(){if(!sb||!sbUser||document.hidden&&!ntGet('crm-nt-desk',false))return;
  try{const {data}=await sb.from('registros').select('col,id,data').in('col',['avaliacoes','briefings','posts','agenda','ag_rasc','tarefas']);if(data){const by={avaliacoes:[],briefings:[],posts:[],agenda:[],tarefas:[]};NT.rasc=[];data.forEach(r=>{if(r.col==='ag_rasc')NT.rasc.push({...r.data,id:r.id});else by[r.col].push({...r.data,id:r.id})});const mud=JSON.stringify(by.tarefas)!==JSON.stringify(S.tarefas);for(const k in by)S[k]=by[k];if(mud&&rota()==='hoje')render()}
    await waChats();ntAtualizar(true)}catch(e){}}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');
  if(NT.aberto&&!e.target.closest('#ntPainel')&&!e.target.closest('#ntSino')){NT.aberto=false;ntDesenhar()}
  if(!el)return;const a=el.dataset.act;
  if(a==='nt-abrir'){NT.aberto=!NT.aberto;ntAtualizar();ntDesenhar()}
  if(a==='nt-ir'){e.preventDefault();NT.aberto=false;ntDesenhar();location.hash=el.getAttribute('href');ntLer([el.dataset.id])}
  if(a==='nt-todas'){ntLer(NT.lista.map(n=>n.id))}
  if(a==='nt-cfg'){NT.aberto=false;ntDesenhar()}
  if(a==='nt-desk'){if(!('Notification' in window)){toast('Este navegador não tem notificações. No iPhone, instale o CRM na tela inicial primeiro.');return}
    const r=await Notification.requestPermission();ntSet('crm-nt-desk',r==='granted');render();toast(r==='granted'?'Avisos ativados neste aparelho.':'Permissão negada. Libere as notificações nas configurações do navegador.');if(r==='granted')try{new Notification('Notificações ativadas ✅',{body:'Você vai receber os avisos do CRM aqui.',icon:'icon-192.png'})}catch(x){}}
  if(a==='nt-desk-off'){ntSet('crm-nt-desk',false);render()}
  if(a==='nt-som'){ntSet('crm-nt-som',!ntGet('crm-nt-som',true));render()}
});
function ajustesNotif(){const push=ntGet('crm-nt-push',false)&&'Notification' in window&&Notification.permission==='granted',som=ntGet('crm-nt-som',true);
  if(!BK.ok&&!BK.busy&&iaServidor()){BK.busy=true;chamarFn('avisos',{acao:'backups'}).then(r=>{BK.lista=r.lista||[];BK.drive=r.drive||null;BK.ok=true;render()}).catch(()=>{BK.ok=true}).finally(()=>BK.busy=false)}
  return `<div class="pn" style="margin-top:14px"><h3>Notificações</h3><p class="sm mu" style="margin-top:-4px">Avisos no celular ou computador <b>mesmo com o CRM fechado</b>: mensagens de clientes, agente (reunião marcada, precisa de você, resposta para aprovar), posts aprovados, briefings, avaliações, compromisso 30 min antes e um resumo do dia às 8h. Ative em cada aparelho. No iPhone, instale o CRM na tela inicial antes (Compartilhar → Adicionar à Tela de Início).</p>
  <div class="bar">${push?`<span class="tag ok">Ativado neste aparelho</span><button class="btn g" data-act="nt-teste">Enviar teste</button><button class="btn g" data-act="nt-push-off">Desativar neste aparelho</button>`:`<button class="btn" data-act="nt-push">Ativar avisos neste aparelho</button>`}<button class="btn g" data-act="nt-som">Som com o CRM aberto: ${som?'ligado':'desligado'}</button></div></div>
  <div class="pn" style="margin-top:14px"><h3>Seu WhatsApp pessoal</h3><p class="sm mu" style="margin-top:-4px">O número do CRM manda para o seu WhatsApp pessoal os avisos importantes, explicados (o que aconteceu e o que fazer), e responde suas perguntas sobre o CRM nessa conversa — só nela.</p>
  <div class="fm"><label>Número<input id="zapNum" value="${esc((S.config.zap||{}).numero||'')}" placeholder="(19) 99999-9999" inputmode="tel"></label></div>
  <label class="sm" style="display:block;margin-top:8px"><input type="checkbox" id="zapAv" style="width:auto;min-height:0;margin-right:6px;vertical-align:middle"${(S.config.zap||{}).avisos?' checked':''}> Enviar avisos importantes (agente, reuniões, mensagens de clientes, aprovações, avaliações, compromisso 30 min antes e resumo do dia às 8h)</label>
  <label class="sm" style="display:block;margin-top:6px"><input type="checkbox" id="zapAs" style="width:auto;min-height:0;margin-right:6px;vertical-align:middle"${(S.config.zap||{}).assistente?' checked':''}> Responder minhas perguntas sobre o CRM nessa conversa (ex.: “agenda de hoje”, “quem está atrasado?”)</label>
  <div class="bar" style="justify-content:flex-end;margin-top:8px"><button class="btn g" data-act="zap-teste">Enviar teste</button><button class="btn" data-act="zap-salvar">Salvar</button></div></div>
  <div class="pn" style="margin-top:14px"><h3>Backup automático</h3><p class="sm mu" style="margin-top:-4px">Toda semana o CRM salva sozinho uma cópia de todos os dados (clientes, trabalhos, pagamentos, contratos, agenda, configurações…). Ficam as 8 últimas.</p>
  ${BK.drive?`<div class="ciap" style="margin-bottom:8px"><span class="dot ${!BK.drive.configurado?'off':BK.drive.erro?'er':BK.drive.em?'ok':'av'}"></span><div class="sm"><b>Cópia no Google Drive</b><div class="mu">${!BK.drive.configurado?'Não configurada':BK.drive.erro?'Última tentativa falhou: '+esc(BK.drive.erro):BK.drive.em?'Última cópia em '+esc(new Date(BK.drive.em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+' na pasta “Backups CRM Criar Araújo”':'Configurada — a próxima cópia sai no próximo backup'}</div></div></div><div class="tadd" style="margin-bottom:8px"><input id="bkDriveUrl" placeholder="URL do Apps Script (https://script.google.com/macros/s/…/exec)" autocomplete="off"><button class="btn s" data-act="bk-drive">${BK.drive.configurado?'Trocar':'Ligar cópia no Drive'}</button></div>`:''}
  <div class="bar" style="margin-bottom:8px"><button class="btn" data-act="bk-agora">Fazer backup agora</button></div>
  ${BK.lista.length?BK.lista.map(b=>`<div class="li"><div><b>${esc(new Date(b.em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}))}</b><div class="sm mu">${esc(b.registros)} registros</div></div><div class="bar">${b.url?`<a class="btn g s" href="${esc(urlOk(b.url))}" download target="_blank" rel="noopener">Baixar</a><button class="btn g s" data-act="bk-rest" data-u="${esc(b.url)}">Restaurar</button>`:''}</div></div>`).join(''):`<p class="mu sm">${BK.ok?'Nenhum backup ainda. O primeiro é feito em até 3 minutos ou agora pelo botão.':'Carregando…'}</p>`}</div>`}
const BK={lista:[],ok:false,busy:false};
async function ntAtivarPush(){if(!('serviceWorker' in navigator)||!('PushManager' in window)){toast('Este navegador não aceita avisos com o CRM fechado. No iPhone, instale o CRM na tela inicial e abra por lá.');return}
  const perm=await Notification.requestPermission();if(perm!=='granted'){toast('Permissão negada. Libere as notificações nas configurações do navegador.');return}
  const reg=await navigator.serviceWorker.ready;const {pub}=await chamarFn('avisos',{acao:'chave'});if(!pub)throw new Error('chave de avisos não configurada');
  const k=Uint8Array.from(atob(pub.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((pub.length+3)%4)),c=>c.charCodeAt(0));
  let sub=await reg.pushManager.getSubscription();if(sub){const atual=sub.options&&sub.options.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey);if(!atual||atual.length!==k.length||atual.some((v,i)=>v!==k[i])){await sub.unsubscribe();sub=null}}
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:k});
  const j=sub.toJSON();const id='s_'+(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(j.endpoint)).then(b=>[...new Uint8Array(b)].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('')));
  await sbSet('push_subs',id,{endpoint:j.endpoint,keys:j.keys,aparelho:navigator.userAgent.slice(0,140),criado:new Date().toISOString()});
  ntSet('crm-nt-push',true);ntSet('crm-nt-push-id',id);render();toast('Avisos ativados neste aparelho.');await chamarFn('avisos',{acao:'teste'})}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  try{
  if(a==='nt-push'){el.disabled=true;await ntAtivarPush()}
  if(a==='nt-teste'){el.disabled=true;const r=await chamarFn('avisos',{acao:'teste'});toast((r.log||[]).join(' · ')||'Teste enviado.');el.disabled=false}
  if(a==='nt-push-off'){try{const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe()}catch(x){}const id=ntGet('crm-nt-push-id','');if(id)await sb.from('registros').delete().eq('col','push_subs').eq('id',id);ntSet('crm-nt-push',false);render();toast('Avisos desativados neste aparelho.')}
  if(a==='zap-salvar'){const n=$('#zapNum').value.trim();if(n&&!telWa(n)){toast('Número inválido. Use DDD + número.');return}await salvarConfig({zap:{numero:n,avisos:$('#zapAv').checked,assistente:$('#zapAs').checked}});toast('WhatsApp pessoal salvo.')}
  if(a==='zap-teste'){el.disabled=true;await chamarFn('avisos',{acao:'zapteste'});toast('Teste enviado para o seu WhatsApp.');el.disabled=false}
  if(a==='bk-agora'){el.disabled=true;el.textContent='Salvando…';const r=await chamarFn('avisos',{acao:'backup'});BK.ok=false;render();toast('Backup salvo.')}
  if(a==='bk-rest'){const u=el.dataset.u;abrir(`<h2>Restaurar backup</h2><p>Os registros desse backup serão adicionados ou atualizados no CRM. Nada é apagado.</p><div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" id="bkOk">Restaurar</button></div>`);
    $('#bkOk').onclick=async()=>{$('#bkOk').disabled=true;$('#bkOk').textContent='Restaurando…';try{const o=await fetch(u).then(r=>r.json());let n=0;for(const c of COLS)for(const x of (o[c]||[]))if(x&&x.id){const {id,...d}=x;await sbSet(c,id,d);n++}if(o.config)await sbSet('config','geral',o.config);fechar();toast(n+' registros restaurados. Recarregando…');setTimeout(()=>location.reload(),1500)}catch(x){toast('Erro ao restaurar: '+(x.message||x))}}}
  }catch(err){toast('Erro: '+(err.message||err));el.disabled=false}
});
const ajR2=ajustesRotina;ajustesRotina=()=>ajustesNotif()+ajR2();
setInterval(ntBuscar,90000);setTimeout(()=>{ntAtualizar(false);ntSet('crm-nt-avisados',[...new Set([...ntGet('crm-nt-avisados',[]),...NT.lista.map(n=>n.id)])].slice(-600));ntBuscar()},6000);
const renderNt=render;render=function(){renderNt.apply(this,arguments);try{ntAtualizar()}catch(e){}};
