/* ---------- Painel nas configurações ---------- */
function ajustesRotina(){return `<div class="pn" style="margin-top:14px"><h3>Briefing de clientes</h3>
  <p class="sm mu" style="margin-top:-4px">Uma pergunta por linha. Para opções de múltipla escolha, comece a linha com “* ” logo abaixo da pergunta.</p>
  <div class="bar" style="margin-bottom:8px"><button class="btn" data-act="br-geral">Copiar link geral (novos clientes)</button><span class="sm mu">Quem responder pelo link geral entra no CRM como lead, com o briefing preenchido.</span></div>
  <textarea id="brPerg" style="min-height:220px">${esc(briefTxt(formBrief()))}</textarea>
  <div class="bar" style="justify-content:flex-end;margin-top:8px"><button class="btn g" data-act="br-pad">Restaurar briefing padrão</button><button class="btn" data-act="br-perg">Salvar perguntas</button></div></div>
  <div class="pn" style="margin-top:14px"><h3>Agenda e Google Agenda</h3>
  <p class="sm mu" style="margin-top:-4px">Conecte uma vez: os compromissos do CRM aparecem no seu Google Agenda e se atualizam sozinhos.</p>
  <div class="bar"><button class="btn" data-act="gcal-con">Conectar ao Google Agenda</button><button class="btn g" data-act="gcal-copy">Copiar endereço da agenda</button></div>
  <label class="sm mu" style="display:block;margin-top:12px">Mensagem automática ao agendar (use {nome}, {tipo}, {dia}, {data}, {hora}, {local}; linha em branco = mensagem separada)<textarea id="msgAg" style="min-height:110px">${esc(S.config.msgAgenda||MSG_AG)}</textarea></label>
  <div class="bar" style="justify-content:flex-end;margin-top:8px"><button class="btn" data-act="msgag-salvar">Salvar mensagem</button></div></div>`}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  const copiar=async(l,ok)=>{try{await navigator.clipboard.writeText(l);toast(ok)}catch(x){abrir(`<h2>Link</h2><p style="word-break:break-all">${esc(l)}</p>`)}};
  if(a==='br-link'){copiar(await linkBriefCli(el.dataset.cli),'Link do briefing copiado.')}
  if(a==='br-wa'){const c=cli(el.dataset.cli);const l=await linkBriefCli(el.dataset.cli);if(!c||!l)return;el.disabled=true;
    try{await mandarPartes(c.id,[`Oi ${pNome(c.responsavel||c.nome)}! Tudo bem? 😊`,`Pra gente começar com tudo, preenche esse briefing rapidinho? Leva uns 5 min`,l]);toast('Link enviado.')}catch(err){toast('WhatsApp: '+(err.message||err))}el.disabled=false}
  if(a==='br-geral'){copiar(await linkBriefGeral(),'Link geral do briefing copiado.')}
  if(a==='br-pad'){$('#brPerg').value=briefTxt(BRIEF_PAD)}
  if(a==='gcal-copy'){copiar(await linkIcs(),'Endereço da agenda copiado.')}
  if(a==='gcal-con'){const l=await linkIcs();window.open('https://calendar.google.com/calendar/render?cid='+encodeURIComponent(l.replace(/^https:/,'webcal:')),'_blank','noopener');
    abrir(`<h2>Conectar ao Google Agenda</h2><p>Abrimos o Google Agenda numa nova aba. Confirme em <b>Adicionar</b> e pronto: a agenda “CRM Criar Araújo” aparece lá.</p><p class="sm mu">Se não abrir: no Google Agenda vá em <b>Outras agendas → + → Do URL</b> e cole o endereço abaixo. O Google atualiza a agenda sozinho (pode levar algumas horas para refletir mudanças).</p><p class="sm" style="word-break:break-all;background:var(--zn);padding:8px;border-radius:8px">${esc(l)}</p><div class="ft"><button class="btn" data-act="fechar">Ok</button></div>`)}
  if(a==='msgag-salvar'){await salvarConfig({msgAgenda:$('#msgAg').value});toast('Mensagem salva.')}
},true);

const AVC=['#e9b949','#5b9bff','#3ddc84','#ff7a59','#b48cff','#40c4d9','#ff5c8a','#9acd32'];
const waNome=c=>{const cc=c.clienteId&&cli(c.clienteId);return cc?cc.nome:(typeof fmtTel==='function'?fmtTel(c.nome||c.numero||'Contato'):(c.nome||c.numero||'Contato'))};
function waAv(c){const n=waNome(c);const ini=String(n).replace(/[^\p{L}\p{N} ]/gu,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'#';let h=0;for(const ch of String(c.chatId||n))h=(h*31+ch.charCodeAt(0))>>>0;return `<span class="wav" style="--c:${AVC[h%AVC.length]}">${esc(/^\d/.test(ini)?'#':ini)}</span>`}
function waDia(iso){const d=new Date(iso);const h=new Date();const ont=new Date();ont.setDate(h.getDate()-1);if(d.toDateString()===h.toDateString())return 'Hoje';if(d.toDateString()===ont.toDateString())return 'Ontem';return d.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'})}
function waBolhas(L){let ult='';return L.map((m,i)=>{const dia=new Date(m.em).toDateString();const sep=dia!==ult?`<div class="wadia"><span>${esc(waDia(m.em))}</span></div>`:'';ult=dia;const prox=L[i+1];const cont=prox&&prox.de===m.de&&new Date(prox.em).toDateString()===dia;
  const md0=m.midia&&typeof m.midia==='object'?m.midia:null;const ph=/^\[(imagem|v[ií]deo|figurinha|documento|m[ií]dia|áudio)\]$/.test(String(m.texto||'').trim());
  const stk=md0&&md0.tipo==='figurinha';
  const ack=m.de==='eu'?waAckDe(m):0;const tick=m.de==='eu'?`<i class="watk ${ack>=3?'lido':''}">${ack>=2?'✓✓':ack>=1||!String(m.id||'').startsWith('tmp')?'✓':'🕓'}</i>`:'';
  const hora=`<span class="wabh">${esc(new Date(m.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))}${tick}</span>`;
  let corpo='';
  if(md0){const mp=esc(md0.path);
    if(md0.tipo==='imagem')corpo=`<img class="waimg" data-mp="${mp}" data-act="wa-ver" alt="imagem">`;
    else if(stk)corpo=`<img class="wastk" data-mp="${mp}" alt="figurinha">`;
    else if(md0.tipo==='audio')corpo=`<audio class="waaud" data-mp="${mp}" controls preload="none"></audio>`;
    else if(md0.tipo==='video')corpo=`<video class="wavid" data-mp="${mp}" controls preload="metadata"></video>`;
    else corpo=`<a class="wadoc" data-mp="${mp}" data-dl="1" target="_blank" rel="noopener">📄 <span>${esc(md0.nome||'Documento')}</span>${md0.tam?`<small>${Math.max(1,Math.round(md0.tam/1024))} KB</small>`:''}</a>`}
  else if(m.midia===true&&ph)corpo=`<div class="wamph">${esc(m.texto)} <small>(não disponível)</small></div>`;
  const txt=ph&&md0?'':String(m.texto||'');
  const cita=m.cita&&m.cita.texto?`<div class="wacit">${esc(String(m.cita.texto).slice(0,140))}</div>`:'';
  const idw=esc(m.id||'');
  return sep+`<div class="wab ${m.de==='eu'?'eu':'ele'}${cont?' cont':''}${stk?' stk':''}" data-mid="${idw}"><div class="wabt">${cita}${corpo}${txt?`<div class="watx">${md(txt)}</div>`:''}${hora}${m.reacao?`<span class="wareac">${esc(m.reacao)}</span>`:''}</div><div class="waacs"><button type="button" data-act="wa-resp" data-id="${idw}" title="Responder">↩</button><button type="button" data-act="wa-reagir" data-id="${idw}" title="Reagir">☺</button></div></div>`}).join('')}
function waAckDe(m){const k=String(m.id||'').split('_').pop();return (wa.acks||{})[k]||0}
async function waAcks(){if(!wa.atual||!$('#waMsgs'))return;if(Date.now()-(wa.ackEm||0)<15000&&wa.ackChat===wa.atual)return;wa.ackEm=Date.now();wa.ackChat=wa.atual;try{const r=await chamarFn('whatsapp',{acao:'acks',chatId:wa.atual});wa.acks=r&&r.acks||{}}catch{}}
const waUrls=new Map();
async function waMidiaCarregar(){const els=[...document.querySelectorAll('[data-mp]')].filter(e=>!e.dataset.ok);if(!els.length||!sb)return;
  const falta=[...new Set(els.map(e=>e.dataset.mp).filter(p=>!(waUrls.get(p)&&waUrls.get(p).exp>Date.now())))];
  if(falta.length){try{const {data}=await sb.storage.from('wa-midia').createSignedUrls(falta,3600);(data||[]).forEach(d=>{if(d.signedUrl)waUrls.set(d.path,{url:d.signedUrl,exp:Date.now()+3300e3})})}catch(e){console.warn(e)}}
  els.forEach(e=>{const u=waUrls.get(e.dataset.mp);if(!u)return;e.dataset.ok=1;if(e.tagName==='A'){e.href=u.url;e.setAttribute('download',e.textContent.trim())}else e.src=u.url})}
new MutationObserver(()=>{if(document.querySelector('[data-mp]:not([data-ok])'))clearTimeout(window.__wmt),window.__wmt=setTimeout(waMidiaCarregar,60)}).observe(document.body,{childList:true,subtree:true});

