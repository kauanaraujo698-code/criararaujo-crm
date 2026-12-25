/* ===== 🧠 Cérebro do CRM: conhecimento editável + mapa vivo ===== */
const CB_SEC=[['empresa','Sobre a empresa','🏢','Quem é a Criar Araújo, história, diferenciais, região que atende, horário…',1],['servicos','Serviços e preços','💼','Cada serviço, o que inclui, faixa de preço, prazos, pacotes…',1],['publico','Público e nichos','🎯','Quem é o cliente ideal, nichos que você atende, dores de cada um…',1],['tom','Tom de voz','🗣️','Como você fala: informal, emojis, palavras que usa ou evita…',1],['regras','Regras do agente','📏','O que o agente pode e não pode fazer, quando passar para você…',1],['objecoes','Objeções e respostas','🛡️','"Tá caro", "vou pensar", "já tenho alguém"… e como responder',1],['faq','Perguntas frequentes','❓','Perguntas que os clientes sempre fazem e as respostas',1],['processos','Processos','⚙️','Como funciona do fechamento à entrega: etapas, prazos, quem faz o quê',0],['metas','Metas e prioridades','🏁','Metas do mês/ano, foco atual, clientes prioritários',0],['notas','Anotações','📝','Qualquer coisa que valha lembrar (o assistente do WhatsApp também anota aqui)',0]];
var CB={d:{},ok:false,busy:false,raf:0,t0:0,ang:0};
async function cbCarregar(){if(CB.busy)return;CB.busy=true;try{if(typeof sb!=='undefined'&&sb&&sbUser){const {data}=await sb.from('registros').select('id,data').eq('col','cerebro');(data||[]).forEach(r=>CB.d[r.id]=r.data)}}catch(e){}CB.ok=true;CB.busy=false;if(rota()==='ajustes')render()}
async function cbSalvar(id,d){CB.d[id]=d;try{if(typeof sb!=='undefined'&&sb&&sbUser)await sbSet('cerebro',id,d)}catch(e){toast('Erro ao salvar: '+(e.message||e));return false}return true}
function cbVivos(){const at=S.clientes.filter(c=>c.etapa==='fechado').length,ld=S.clientes.filter(c=>!['fechado','perdido'].includes(c.etapa)).length;
  const mes=hoje().slice(0,7),rec=S.pagamentos.filter(p=>p.status==='pago'&&String(p.pagoEm||'').startsWith(mes)).reduce((s,p)=>s+(+p.valor||0),0);
  const tr=S.trabalhos.filter(t=>t.status!=='concluido').length,ch=(wa.chats||[]).length,ag=(S.config.agente||{}).ativo,ig=(typeof IG!=='undefined'&&IG.conv?IG.conv.length:0);
  return [['clientes','Clientes ativos',at,'👥','#clientes'],['funil','Leads no funil',ld,'🧲','#funil'],['pagamentos','Recebido no mês',money(rec),'💰','#pagamentos'],['kanban','Trabalhos em andamento',tr,'🎬','#kanban'],['whatsapp','Conversas WhatsApp',ch,'💬','#whatsapp'],['agente','Agente IA',ag?'ligado':'desligado','🤖','#agente'],['instagram','Direct Instagram',ig,'📸','#instagram']]}
function cbFeed(){const ev=[],add=(em,ic,t)=>{if(em)ev.push({em:String(em),ic,t})};
  S.clientes.forEach(c=>add(c.criado,'🧲',`Novo contato: ${c.nome}`));S.pagamentos.filter(p=>p.status==='pago').forEach(p=>add(p.pagoEm,'💰',`Recebido ${money(p.valor)} – ${cliNome(p.clienteId)}`));
  S.trabalhos.forEach(t=>{add(t.criado,'🎬',`Trabalho criado: ${t.titulo}`);if(t.status==='concluido')add(t.concluidoEm,'✅',`Entregue: ${t.titulo}`)});
  (S.contratos||[]).forEach(c=>add(c.criado,'📑',`Contrato – ${cliNome(c.clienteId)}`));(S.agenda||[]).forEach(e=>add(e.criado,'📅',`Agendado: ${e.titulo}`));
  (wa.chats||[]).forEach(c=>add(c.ultimaEm,c.ultimaDe==='contato'?'💬':'📤',`${c.ultimaDe==='contato'?'Mensagem de':'Você/agente para'} ${waNome(c)}`));
  (S.arquivos||[]).filter(a=>a.doCliente).forEach(a=>add(a.criado,'📎',`${cliNome(a.clienteId)} enviou ${a.nome}`));
  Object.entries(CB.d).forEach(([k,d])=>add(d.atualizado,'🧠',`Cérebro atualizado: ${d.titulo||k}${d.porWhats?' (pelo WhatsApp)':''}`));
  return ev.filter(e=>!isNaN(new Date(e.em))).sort((a,b)=>b.em.localeCompare(a.em)).slice(0,14)}
const cbRel=iso=>{const m=Math.round((Date.now()-new Date(iso))/6e4);return m<1?'agora':m<60?m+' min':m<1440?Math.round(m/60)+' h':Math.round(m/1440)+' d'};

const CB_IC={empresa:'<path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4"/>',servicos:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',publico:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',tom:'<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.2-4.6A8 8 0 1 1 21 12z"/>',regras:'<path d="M4 6h10M4 12h16M4 18h7"/><circle cx="17" cy="6" r="2"/><circle cx="14" cy="18" r="2"/>',objecoes:'<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/>',faq:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01"/>',processos:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',metas:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',notas:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'};
const cbSvg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${CB_IC[k]||''}</svg>`;
CB.sel=CB.sel||'empresa';
function cerebroPainel(){if(!CB.ok&&!CB.busy)setTimeout(cbCarregar,0);
  const cheio=k=>String((CB.d[k]||{}).texto||'').trim();const n=CB_SEC.filter(([k])=>cheio(k)).length,pct=Math.round(n/CB_SEC.length*100),C=2*Math.PI*30;
  const V=cbVivos();
  return `<div class="pn cbr"><div class="cbr-hd"><div><h3>Cérebro do CRM</h3><p>Base de conhecimento do seu negócio. O agente, o Direct e o assistente do WhatsApp consultam os temas marcados como <span class="cbr-badge">IA</span>. No WhatsApp, diga <i>"anota no cérebro que…"</i>.</p></div>
   <div class="cbr-ring"><svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="30" class="bg"/><circle cx="36" cy="36" r="30" class="fg" style="stroke-dasharray:${C};stroke-dashoffset:${C*(1-pct/100)}"/></svg><div><b>${pct}%</b><small>${n}/${CB_SEC.length} temas</small></div></div></div>
  <div class="cbr-kpis">${V.map(([k,t,v,,href])=>`<a href="${href}" class="cbr-kpi"><small>${esc(t)}</small><b>${esc(String(v))}</b></a>`).join('')}</div>
  <div class="cbr-main"><div class="cbr-stage" id="cbrStage"><svg class="cbr-links" id="cbrSvg" aria-hidden="true"><defs><linearGradient id="cbrG" x1="0" x2="1"><stop offset="0" stop-color="#ffde59" stop-opacity=".05"/><stop offset=".5" stop-color="#ffde59" stop-opacity=".55"/><stop offset="1" stop-color="#ffde59" stop-opacity=".05"/></linearGradient></defs></svg>
    <div class="cbr-core"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="56" class="r1"/><circle cx="60" cy="60" r="46" class="r2"/><circle cx="60" cy="60" r="36" class="r3"/></svg><div class="cbr-coret"><b>${esc((emp().razao||'Criar Araújo').split(' ')[0])}</b><small>${n?'aprendendo':'vazio'}</small></div></div>
    ${CB_SEC.map(([k,t,,,ag],i)=>`<button type="button" class="cbr-n ${cheio(k)?'on':''} ${CB.sel===k?'sel':''}" data-act="cb-sel" data-k="${k}" data-i="${i}" style="animation-delay:${-i*0.7}s"><span class="ic">${cbSvg(k)}</span><span class="tx"><b>${esc(t)}</b><small>${cheio(k)?String(cheio(k)).split('\n').filter(Boolean).length+' itens':'a preencher'}${ag?' · IA':''}</small></span></button>`).join('')}
   </div>
   <aside class="cbr-side">${cbInspetor()}<div class="cbr-feed"><h4>Atividade recente</h4><div class="cbr-tl">${cbFeed().slice(0,9).map((e,i)=>`<div class="cbr-ev" style="animation-delay:${i*50}ms"><i></i><div><span>${esc(e.t)}</span><small>${cbRel(e.em)}</small></div></div>`).join('')||'<p class="sm mu">Sem atividade ainda.</p>'}</div></div></aside></div></div>`}
function cbInspetor(){const sec=CB_SEC.find(x=>x[0]===CB.sel)||CB_SEC[0];const d=CB.d[sec[0]]||{};const tx=String(d.texto||'').trim();
  return `<div class="cbr-insp"><div class="cbr-ih"><span class="ic">${cbSvg(sec[0])}</span><div><b>${esc(sec[1])}</b><small>${tx?(r=>r==='agora'?'Atualizado agora':'Atualizado há '+r)(cbRel(d.atualizado||new Date().toISOString()))+(d.porWhats?' · via WhatsApp':''):'Ainda não preenchido'}</small></div>${sec[4]?'<span class="cbr-badge">IA</span>':''}</div>
  <div class="cbr-it ${tx?'':'vz'}">${tx?esc(tx).replace(/\n/g,'<br>'):esc(sec[3])}</div><button class="btn s" data-act="cb-abrir" data-k="${sec[0]}">${tx?'Editar':'Preencher'}</button></div>`}
function cbLayout(){const st=$('#cbrStage');if(!st||st.closest('[hidden]'))return;const W=st.clientWidth,H=st.clientHeight,cx=W/2,cy=H/2,cel=W<560;
  const rx=cel?W/2-44:Math.max(160,W/2-102),ry=cel?H/2-40:H/2-34;const nos=[...st.querySelectorAll('.cbr-n')];const svg=$('#cbrSvg');let paths='';
  nos.forEach((n,i)=>{const half=Math.ceil(nos.length/2),lado=i<half?0:1,j=lado?i-half:i,m=lado?nos.length-half:half,deg=m>1?-58+j*(116/(m-1)):0;const a=(lado?180-deg:deg)*Math.PI/180;const x=cx+Math.cos(a)*rx,y=cy+Math.sin(a)*ry;n.style.left=(x-n.offsetWidth/2)+'px';n.style.top=(y-n.offsetHeight/2)+'px';
    const mx=(cx+x)/2+Math.sin(a)*28,my=(cy+y)/2-Math.cos(a)*28,on=n.classList.contains('on');const id='cbp'+i,dur=(3+((i*7)%5)*0.6).toFixed(1);
    paths+=`<path id="${id}" d="M${cx},${cy} Q${mx},${my} ${x},${y}" class="lk ${on?'on':''}"/>${on?`<circle r="2.6" class="pt"><animateMotion dur="${dur}s" repeatCount="indefinite" rotate="auto"><mpath href="#${id}"/></animateMotion></circle>`:''}`});
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);const defs=svg.querySelector('defs').outerHTML;svg.innerHTML=defs+paths}
var cbRz;addEventListener('resize',()=>{clearTimeout(cbRz);cbRz=setTimeout(cbLayout,120)});
function cbAnimar(){cbLayout()}
const ajR4=ajustesRotina;ajustesRotina=()=>cerebroPainel()+ajR4();
const cfgApB=cfgAplicar;cfgAplicar=function(){cfgApB();if(rota()==='ajustes'&&cfgAba==='cerebro')setTimeout(cbLayout,30)};
document.addEventListener('click',e=>{const el=e.target.closest('[data-act="cb-sel"]');if(!el)return;CB.sel=el.dataset.k;document.querySelectorAll('.cbr-n').forEach(n=>n.classList.toggle('sel',n.dataset.k===CB.sel));const s=document.querySelector('.cbr-insp');if(s)s.outerHTML=cbInspetor()});
document.addEventListener('dblclick',e=>{const el=e.target.closest('.cbr-n');if(el)cbEditor(el.dataset.k)});
function cbEditor(k){const sec=CB_SEC.find(x=>x[0]===k);if(!sec)return;const d=CB.d[k]||{};
  abrir(`<h2>${sec[2]} ${esc(sec[1])}</h2><p class="sm mu" style="margin-top:-6px">${esc(sec[3])}${sec[4]?'<br><b style="color:var(--pri)">✦ O agente e o assistente usam este tema nas conversas.</b>':''}</p>
  <textarea id="cbTxt" style="min-height:280px;font-size:14.5px;line-height:1.55" placeholder="Escreva em tópicos ou texto corrido…">${esc(d.texto||cbSugestao(k))}</textarea>
  <p class="sm mu">${d.atualizado?'Última edição: '+esc(new Date(d.atualizado).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+(d.porWhats?' (pelo WhatsApp)':''):'Ainda não salvo — o texto acima é uma sugestão com o que o CRM já sabe.'}</p>
  <div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" data-act="cb-salvar" data-k="${k}">Salvar no cérebro</button></div>`)}
function cbSugestao(k){const E=emp();
  if(k==='empresa')return [`${E.razao||'Criar Araújo'} – agência de marketing e tecnologia em ${E.cidade||'Campinas/SP'}.`,`Responsável: ${E.rep||''}.`,E.contato?`Site: ${E.contato}.`:'',E.tel?`WhatsApp: ${E.tel}.`:'',(S.config.agente||{}).sobre||''].filter(Boolean).join('\n');
  if(k==='servicos')return servicos().map(x=>'• '+x+': ').join('\n');
  if(k==='publico')return [...new Set(S.clientes.map(c=>String(c.tags||'').split(',').map(t=>t.trim())).flat().filter(t=>t&&!/agente|instagram|lista/i.test(t)))].slice(0,12).map(x=>'• '+x).join('\n');
  return ''}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='cb-abrir')cbEditor(el.dataset.k);
  if(a==='cb-salvar'){const k=el.dataset.k,sec=CB_SEC.find(x=>x[0]===k);const t=$('#cbTxt').value.trim();el.disabled=true;if(await cbSalvar(k,{...(CB.d[k]||{}),titulo:sec[1],texto:t,atualizado:new Date().toISOString(),porWhats:false})){fechar();toast('🧠 Cérebro atualizado.');render()}else el.disabled=false}});
