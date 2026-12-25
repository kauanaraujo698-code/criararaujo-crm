/* ---------- HOJE ---------- */
let hojeWa=false;
let hjMais={},hjSoCrm=false;
const fmtTel=s=>{const d=String(s||'').replace(/\D/g,'');if(!/^\d{10,13}$/.test(d)||String(s).replace(/[\d\s+().-]/g,''))return s;const n=d.startsWith('55')?d.slice(2):d;return n.length>=10?`(${n.slice(0,2)}) ${n.slice(2,-4)}-${n.slice(-4)}`:s};
const nomeChat=c=>{const cc=c.clienteId&&cli(c.clienteId);return cc?cc.nome:fmtTel(c.nome||c.numero||'Contato')};
function dedupChats(L){const m=new Map();L.forEach(c=>{const k=(c.numero||'').slice(-8)||norm(c.nome)||c.chatId;const a=m.get(k);if(!a||String(c.ultimaEm)>String(a.ultimaEm))m.set(k,c)});return [...m.values()]}
const haDias=iso=>Math.max(0,Math.round((Date.now()-new Date(iso))/864e5));
function vHoje(){const h=hoje(),am=addDias(1),fu=Math.max(1,+S.config.fuDias||3),lim=addDias(-fu);
  if(!hojeWa&&iaServidor()){hojeWa=true;waChats().then(render).catch(()=>{})}
  const CH=dedupChats(wa.chats.filter(c=>!hjSoCrm||c.clienteId));
  const resp=CH.filter(c=>c.ultimaDe==='contato'&&(c.naoLidas>0||String(c.ultimaEm||'')>=addDias(-2))).sort((a,b)=>String(b.ultimaEm).localeCompare(String(a.ultimaEm)));
  const fus=CH.filter(c=>c.ultimaDe==='eu'&&c.ultimaEm&&c.ultimaEm.slice(0,10)<=lim&&c.ultimaEm.slice(0,10)>=addDias(-30)).sort((a,b)=>(b.clienteId?1:0)-(a.clienteId?1:0)||String(a.ultimaEm).localeCompare(String(b.ultimaEm)));
  const leads=S.clientes.filter(c=>['lead','contato','proposta','negociacao'].includes(c.etapa||'lead')&&String(c.atualizado||c.criado||'').slice(0,10)<=lim&&!wa.chats.some(w=>w.clienteId===c.id&&String(w.ultimaEm||'').slice(0,10)>lim));
  const evH=S.agenda.filter(e=>e.data===h).sort((a,b)=>(a.hora||'').localeCompare(b.hora||'')),evA=S.agenda.filter(e=>e.data===am);
  const praz=S.trabalhos.filter(t=>t.status!=='concluido'&&t.status!==ST[ST.length-1][0]&&t.prazo&&t.prazo<=am).sort((a,b)=>a.prazo.localeCompare(b.prazo));
  const pag=S.pagamentos.filter(p=>p.status!=='pago'&&p.vencimento&&p.vencimento<=addDias(3)).sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
  const ctv=S.contratos.filter(o=>o.status!=='cancelado'&&fimContrato(o)&&fimContrato(o)<=addDias(15)&&fimContrato(o)>=addDias(-30));
  const posts=S.posts.filter(p=>p.status==='ajustar'||(p.data===h&&p.status!=='publicado')||(p.status==='aprovacao'&&p.data<=addDias(3)));
  const it=(titulo,sub,acao,extra='')=>`<div class="hji"><div class="hjt"><b>${titulo}</b>${sub?`<span>${sub}</span>`:''}</div>${extra}${acao}</div>`;
  const B=[
   ['resp','','Responder',resp,c=>it(esc(nomeChat(c)),esc(String(c.ultima||'').slice(0,80)),`<button class="btn s" data-act="hj-chat" data-id="${esc(c.chatId)}">Abrir</button>`,c.naoLidas?`<i class="hjn">${c.naoLidas}</i>`:'')],
   ['pag','','Cobrar',pag,p=>it(`${esc(cliNome(p.clienteId))} · ${esc(money(p.valor))}`,`${esc(p.descricao||'—')} · ${atrasado(p)?'<em class="hjbad">venceu '+esc(fd(p.vencimento))+'</em>':'vence '+esc(fd(p.vencimento))}`,`<button class="btn s" data-act="pag-cobrar" data-id="${esc(p.id)}">Cobrar</button><button class="btn g s" data-act="pagar" data-id="${esc(p.id)}">Pago</button>`)],
   ['ag','','Agenda',[...evH,...evA],e=>{const c=e.clienteId&&cli(e.clienteId);return it(`${e.data===h?'Hoje':'Amanhã'} ${esc(e.hora||'')} · ${esc(e.titulo)}`,`${esc(lab(TIPOS_EV,e.tipo||'outro'))}${c?' · '+esc(c.nome):''}${e.local?' · '+esc(e.local):''}`,`${e.data===am&&c?`<button class="btn s" data-act="ev-lembrar" data-id="${esc(e.id)}">Lembrar</button>`:''}<button class="btn g s" data-act="ev-edit" data-id="${esc(e.id)}">Ver</button>`)}],
   ['praz','','Prazos',praz,t=>it(esc(t.titulo),`${esc(cliNome(t.clienteId))} · ${esc(lab(ST,t.status))}`,`<span class="tag${t.prazo<h?' bad':''}">${t.prazo<h?'atrasado':t.prazo===h?'hoje':'amanhã'}</span>`)],
   ['fu','',`Follow-ups <small class="mu">(${fu}+ dias sem resposta)</small>`,fus,c=>it(esc(nomeChat(c)),`há ${haDias(c.ultimaEm)} dias${c.clienteId?' · <span class="hjok">no CRM</span>':''}`,`<button class="btn g s" data-act="hj-fu" data-id="${esc(c.chatId)}" title="Sugerir follow-up">Follow-up</button>`)],
   ['posts','','Posts',posts,p=>it(`${esc(cliNome(p.clienteId))} · ${esc(p.titulo)}`,`${esc(lab(ST_POST,p.status||'ideia'))} · ${esc(fd(p.data))}${p.comentario?' · “'+esc(p.comentario.slice(0,50))+'”':''}`,`<button class="btn g s" data-act="post-edit" data-id="${esc(p.id)}">Abrir</button>`)],
   ['leads','','Leads parados',leads,c=>it(esc(c.nome),`${esc(lab(ETAPAS,c.etapa||'lead'))} · ${(c.atualizado||c.criado)?'parado há '+haDias(c.atualizado||c.criado)+' dias':'sem atividade registrada'}`,`<a class="btn g s" href="#c-${esc(c.id)}">Abrir</a>`)],
   ['ctv','','Contratos vencendo',ctv,o=>it(esc(cliNome(o.clienteId)),`${esc(MOD[o.modelo]?.curto||'Contrato')} · ${fimContrato(o)<h?'venceu':'vence'} ${esc(fd(fimContrato(o)))}`,`<button class="btn s" data-act="ct-abrir" data-id="${esc(o.id)}">Renovar</button>`)]];
  const cheios=B.filter(b=>b[3].length),vazios=B.filter(b=>!b[3].length);
  const total=cheios.reduce((s,b)=>s+b[3].length,0);
  return `<div class="hd"><div><h2>Hoje</h2><p>${esc(new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'}))} · ${total?total+' pendência(s)':'tudo em dia ✨'}</p></div>
   <div class="bar"><label class="hjsw"><input type="checkbox" id="hjSoCrm"${hjSoCrm?' checked':''}> Só clientes do CRM</label><label class="hjsw">Follow-up após <select id="fuDias">${[1,2,3,4,5,7,10].map(n=>`<option value="${n}"${n===fu?' selected':''}>${n} dia${n>1?'s':''}</option>`).join('')}</select></label></div></div>
  <div class="hjchips">${cheios.map(([k,ic,t,L])=>`<a href="#" data-act="hj-ir" data-k="${k}" class="hjc">${ic} <b>${L.length}</b> ${t.replace(/<small.*$/,'')}</a>`).join('')}</div>
  <div class="hjg2">${cheios.map(([k,ic,t,L,f])=>{const n=hjMais[k]?L.length:5;return `<section class="pn hjb" id="hj-${k}"><h3><span>${ic} ${t}</span><span class="hjq">${L.length}</span></h3><div class="hjl">${L.slice(0,n).map(f).join('')}</div>${L.length>5?`<button class="hjmais" data-act="hj-mais" data-k="${k}">${hjMais[k]?'Mostrar menos':'Ver todos ('+L.length+')'}</button>`:''}</section>`}).join('')}</div>
  ${vazios.length?`<p class="sm mu" style="margin-top:14px">Sem pendências em: ${vazios.map(b=>b[2].replace(/<small.*$/,'').trim()).join(' · ')}</p>`:''}`}
document.addEventListener('change',e=>{if(e.target.id==='hjSoCrm'){hjSoCrm=e.target.checked;render()}});
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;
  if(el.dataset.act==='hj-mais'){hjMais[el.dataset.k]=!hjMais[el.dataset.k];render()}
  if(el.dataset.act==='hj-ir'){e.preventDefault();document.getElementById('hj-'+el.dataset.k)?.scrollIntoView({behavior:'smooth',block:'start'})}});
