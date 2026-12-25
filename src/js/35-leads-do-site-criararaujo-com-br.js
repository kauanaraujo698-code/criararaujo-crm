/* ===== Leads do site (criararaujo.com.br) ===== */
const SITE={cfg:null,stats:[],ok:false,carregando:false};
const SITE_SOBRE_PAD=`Criar Araújo: agência de marketing de Campinas/SP com atendimento online para Campinas e região.
Serviços: produção audiovisual (reels, institucionais, vídeos de imóveis, com roteiro, captação e edição), tráfego pago (Meta Ads e Google Ads, levando clientes para o WhatsApp), social media (planejamento, conteúdo e gestão mensal do perfil), sites e sistemas sob medida (sites, cardápios digitais, CRMs, sistemas de gestão) e identidade visual.
Atende principalmente imobiliárias, clínicas e restaurantes/hamburguerias, mas trabalha com outros negócios.
Processo: conversa inicial pelo WhatsApp → proposta por escrito em até 48h → contrato digital e briefing → planejamento → produção com prévias → entrega e acompanhamento.
Prazos: reels ficam prontos em 3 a 7 dias úteis após a gravação. Captação presencial em Campinas e região; tráfego, social media e sites atendem qualquer cidade.
A verba dos anúncios é paga direto ao Google/Meta, à parte da gestão. Não há preço tabelado: o valor depende do escopo e sai na proposta.`;
const SITE_MSG_LEAD='Oi{nome_}! Aqui é o Kauan, da Criar Araújo 👋 Vi que você falou com o assistente do nosso site. Me conta um pouco mais sobre o seu negócio e o que você precisa, que eu já te ajudo por aqui.';
const SITE_MSG_FU='Oi{nome_}! Passando para saber se ficou alguma dúvida 🙂 Se quiser, me conta rapidinho sobre o seu negócio que eu te mando umas ideias. Ou, se preferir, marcamos uma conversa de 15 min.';
const SITE_MSG_AG='Oi{nome_}! Aqui é o Kauan, da Criar Araújo. Sua conversa está confirmada para {quando} (15 min). Eu te chamo por aqui nesse horário. Se precisar remarcar, é só me avisar 🙂';
async function siteCarregar(){if(SITE.carregando||modo!=='nuvem')return;SITE.carregando=true;
  try{const ini=new Date(Date.now()-29*864e5).toISOString().slice(0,10);
    const {data}=await sb.from('registros').select('col,id,data').in('col',['site_cfg','site_stats']);
    SITE.cfg=((data||[]).find(r=>r.col==='site_cfg'&&r.id==='assistente')||{}).data||{};
    SITE.stats=(data||[]).filter(r=>r.col==='site_stats'&&r.id>=ini).map(r=>({dia:r.id,...r.data}));SITE.ok=true}
  catch(e){toast('Não consegui carregar os dados do site.')}SITE.carregando=false;render()}
function vSite(){
  if(modo!=='nuvem')return `<div class="hd"><div><h2>Leads do site</h2><p>Entre na sua conta do CRM para ver os contatos do site.</p></div></div>`;
  if(!SITE.ok){siteCarregar();return `<div class="hd"><div><h2>Leads do site</h2><p>Carregando…</p></div></div>`}
  const h=hoje(),d7=new Date(Date.now()-6*864e5).toISOString().slice(0,10);
  const soma=(k,de)=>SITE.stats.filter(x=>x.dia>=de).reduce((s,x)=>s+(+x[k]||0),0);
  const leads=S.clientes.filter(c=>c.origem==='Site'||/\bsite\b/.test(String(c.tags||''))).sort((a,b)=>String(b.criado||'').localeCompare(String(a.criado||'')));
  const ags=S.agenda.filter(e=>e.origem==='site').sort((a,b)=>(b.data+(b.hora||'')).localeCompare(a.data+(a.hora||'')));
  const prox=ags.filter(e=>e.data>=h).reverse(),c=SITE.cfg||{};
  const ultima=t=>{const p=String(t||'').split(/\n\n(?=\[)/);return p[p.length-1]||''};
  const pagina=t=>{const m=String(t||'').match(/assistente do site \(([^)]*)\)/);return m?m[1]:''};
  return `<div class="hd"><div><h2>Leads do site</h2><p>Contatos que chegaram pelo criararaujo.com.br: conversas marcadas e pessoas que deixaram o WhatsApp no assistente.</p></div><div class="bar"><button class="btn g" data-act="site-atualizar">Atualizar</button></div></div>
  ${(()=>{const or={};SITE.stats.filter(x=>x.dia>=d7).forEach(x=>Object.entries(x.origens||{}).forEach(([k,v])=>or[k]=(or[k]||0)+(+v||0)));const L=Object.entries(or).sort((a,b)=>b[1]-a[1]);const t=L.reduce((s,x)=>s+x[1],0)||1;
   return `<div class="pn" style="margin-bottom:14px"><h3>Visitas no site (7 dias): ${soma('visitas',d7)} <span class="sm mu" style="font-weight:400">· ${soma('visitas','0')} em 30 dias</span></h3>${L.length?L.map(([k,v])=>`<div class="li"><div style="flex:1"><b>${esc(k)}</b><div style="height:6px;border-radius:9px;background:var(--zn);margin-top:6px"><div style="height:6px;border-radius:9px;background:var(--ac,#ffdf5a);width:${Math.round(v/t*100)}%"></div></div></div><span class="num">${v}</span></div>`).join(''):'<p class="sm mu">As visitas começam a aparecer aqui a partir de agora (contagem anônima, uma por visita).</p>'}</div>`})()}
  <div class="kp" style="margin-bottom:14px">
   <div class="pn"><small>Conversas no assistente (7 dias)</small><b>${soma('chats',d7)}</b><small>${soma('chats','0')} nos últimos 30 dias</small></div>
   <div class="pn"><small>Novos leads (7 dias)</small><b>${soma('leads',d7)}</b><small>${leads.length} leads do site no total</small></div>
   <div class="pn"><small>Conversas marcadas (7 dias)</small><b>${soma('agend',d7)}</b><small>${prox.length} agendada(s) daqui pra frente</small></div>
  </div>
  <div class="g2">
   <div class="pn"><h3>Leads do site</h3>${leads.length?leads.slice(0,60).map(l=>{const tel=String(l.telefone||'').replace(/\D/g,'');const pg=pagina(l.obs);return `<div class="li"><div style="min-width:0"><b><a href="#c-${esc(l.id)}">${esc(l.nome||'Sem nome')}</a></b>${l.empresa?` <span class="sm mu">· ${esc(l.empresa)}</span>`:''}<div class="sm mu">${esc(fd(l.criado))}${pg?` · veio de ${esc(pg)}`:''} · ${esc(lab(ETAPAS,etapaDe(l)))}${Number(l.siteFU)===1?' · follow-up enviado':Number(l.siteFU)===-1?' · respondeu':''}</div>${String(l.tags||'').split(',').map(x=>x.trim()).filter(x=>x&&x!=='site').length?`<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap">${String(l.tags).split(',').map(x=>x.trim()).filter(x=>x&&x!=='site').map(x=>`<span class="tag">${esc(x)}</span>`).join('')}</div>`:''}<div class="sm mu" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46ch">${esc(ultima(l.obs).replace(/^\[[^\]]*\]\s*/,'').slice(0,140))}</div></div>${tel?`<a class="btn g sm" href="https://wa.me/${tel.length<=11?'55'+tel:tel}" target="_blank" rel="noopener">WhatsApp</a>`:''}</div>`}).join(''):`<p class="mu sm">Nenhum lead do site ainda. Eles aparecem aqui quando alguém marca uma conversa ou deixa o WhatsApp no assistente.</p>`}</div>
   <div class="pn"><h3>Conversas marcadas pelo site <a href="#agenda" class="sm">abrir agenda</a></h3>${ags.length?ags.slice(0,30).map(e=>`<div class="li"><div><b>${esc(String(e.titulo||'').replace('Call do site – ',''))}</b><div class="sm mu">${esc(fd(e.data))} às ${esc(e.hora||'—')} · ${esc(e.local||'')}</div></div><span class="tag${e.data>=h?'':' mu'}">${e.data>=h?'agendada':'passou'}</span></div>`).join(''):`<p class="mu sm">Nenhuma conversa marcada pelo site ainda.</p>`}</div>
  </div>
  <div class="pn" style="margin-top:14px"><h3>Assistente do site</h3>
   <p class="sm mu">O que o assistente sabe sobre a Criar Araújo. Ele responde só com base neste texto, não inventa preços e sempre leva a pessoa para o WhatsApp ou para marcar conversa. As mudanças valem em até 1 minuto.</p>
   <label class="sm mu" style="display:block;margin-bottom:4px">Informações da empresa (serviços, prazos, regras, diferenciais)</label>
   <textarea id="siteSobre" style="min-height:220px;width:100%;box-sizing:border-box">${esc(c.sobre||SITE_SOBRE_PAD)}</textarea>
   <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="siteAuto" ${c.autoResp!==false?'checked':''} style="width:auto"> Mandar a primeira mensagem automática no WhatsApp para quem deixa o contato no site</label>
   <label class="sm mu" style="margin-top:8px;display:block">Mensagem para quem deixa o WhatsApp no assistente ({nome_} = espaço + primeiro nome)</label>
   <textarea id="siteMsgLead" style="min-height:70px;width:100%;box-sizing:border-box">${esc(c.msgLead||SITE_MSG_LEAD)}</textarea>
   <label class="sm mu" style="margin-top:8px;display:block">Confirmação para quem marca conversa ({quando} = dia e horário)</label>
   <textarea id="siteMsgAg" style="min-height:70px;width:100%;box-sizing:border-box">${esc(c.msgAgenda||SITE_MSG_AG)}</textarea>
   <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="siteFU" ${c.followup!==false?'checked':''} style="width:auto"> Mandar um follow-up automático se o lead não responder em 24h (dias úteis, 9h às 19h)</label>
   <label class="sm mu" style="margin-top:8px;display:block">Mensagem do follow-up</label>
   <textarea id="siteMsgFU" style="min-height:70px;width:100%;box-sizing:border-box">${esc(c.msgFU||SITE_MSG_FU)}</textarea>
   <p class="sm mu" style="margin-top:10px">Quem marcou conversa pode responder a confirmação com "remarcar" ou "cancelar": o sistema oferece novos horários ou cancela sozinho e te avisa no WhatsApp.</p>
   <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="siteResumo" ${c.resumo!==false?'checked':''} style="width:auto"> Receber o resumo semanal do site no meu WhatsApp (segunda de manhã)</label>
   <div class="ft" style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end"><button class="btn g" data-act="site-padrao">Voltar ao texto padrão</button><button class="btn" data-act="site-salvar">Salvar assistente</button></div>
  </div>`}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='tema'){const c=document.documentElement.dataset.tema==='claro'?'':'claro';if(c)document.documentElement.dataset.tema=c;else delete document.documentElement.dataset.tema;try{localStorage.setItem('crm-tema',c||'escuro')}catch(x){}toast(c?'Tema claro ativado':'Tema escuro ativado')}
  if(a==='site-atualizar'){SITE.ok=false;siteCarregar()}
  if(a==='site-padrao'){const t=document.getElementById('siteSobre');if(t)t.value=SITE_SOBRE_PAD;const l=document.getElementById('siteMsgLead');if(l)l.value=SITE_MSG_LEAD;const g=document.getElementById('siteMsgAg');if(g)g.value=SITE_MSG_AG;const f=document.getElementById('siteMsgFU');if(f)f.value=SITE_MSG_FU;toast('Texto padrão colocado. Clique em Salvar para aplicar.')}
  if(a==='site-salvar'){const v=id=>(document.getElementById(id)||{}).value||'';const ck=id=>!!(document.getElementById(id)||{}).checked;
    const o={sobre:v('siteSobre').trim().slice(0,6000),msgLead:v('siteMsgLead').trim().slice(0,800),msgAgenda:v('siteMsgAg').trim().slice(0,800),msgFU:v('siteMsgFU').trim().slice(0,800),followup:ck('siteFU'),autoResp:ck('siteAuto'),resumo:ck('siteResumo'),atualizado:new Date().toISOString()};
    try{el.disabled=true;await sbSet('site_cfg','assistente',o);SITE.cfg=o;toast('Assistente do site salvo.')}catch(x){toast('Não consegui salvar: '+(x.message||x))}el.disabled=false}
});
function render(){
  if(document.hidden&&modo==='nuvem'){renderPend=true;return}
  {const cc=S.config&&Array.isArray(S.config.colunas)&&S.config.colunas.length?S.config.colunas:ST_PAD;ST.splice(0,ST.length,...cc.map(x=>x.slice()))}
  {const ee=S.config&&Array.isArray(S.config.etapas)&&S.config.etapas.length?S.config.etapas:ETAPAS_PAD;ETAPAS.splice(0,ETAPAS.length,...ee.map(x=>x.slice()))}
  if(modo==='carregando')return;
  if(modo==='login'){$('#modo').textContent='';if(!$('#login'))$('#main').innerHTML=vLogin();return}
  const li=$('#logoImg');if(!li.dataset.pad)li.dataset.pad=li.src;const lg=logoSrc();if(li.getAttribute('src')!==lg)li.src=lg;
  $('#modo').textContent=modo==='nuvem'?'● Salvo na nuvem':'● Modo local (só neste navegador)';
  const r=rota(),v0=r.startsWith('c-')?'clientes':r==='recibos'?'pagamentos':r,grp=Object.keys(GRUPOS).find(g=>GRUPOS[g].some(x=>x[0]===v0)),v=grp||v0;
  document.querySelectorAll('.bnav a[data-v]').forEach(a=>a.classList.toggle('on',a.dataset.v===v||a.dataset.v===v0));const bm=document.querySelector('.bnav [data-act=m-mais]');if(bm)bm.classList.toggle('on',!['painel','clientes','kanban','pagamentos'].includes(v));
  document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('on',a.classList.contains('sub')?a.dataset.v===v0:a.dataset.v===v));document.querySelectorAll('#nav a.sub').forEach(a=>a.classList.toggle('vis',a.dataset.g===grp));
  const ae=document.activeElement,aid=ae&&ae.id,sel=ae&&ae.selectionStart,keep={};
  document.querySelectorAll('[data-keep]').forEach(e=>keep[e.id]=e.value);
  const V={propostas:vPropostas,painel:vPainel,clientes:vClientes,funil:vFunil,kanban:vKanban,pagamentos:vPagamentos,arquivos:vArquivos,ajustes:vAjustes,contratos:vContratos,relatorios:vRelatorios,contas:vContas,recibos:()=>{pagAba='recibos';return vPagamentos()},tendencias:vPainel,ia:vIA,prospeccao:vProspeccao,whatsapp:vWhatsApp,hoje:()=>depoisHd(vHoje(),blocoTarefas()+blocoQuentes()),agenda:vAgenda,posts:vPosts,lucro:vLucro,modelos:vModelos,agente:vAgente,site:vSite,marketing:vMarketing,planos:vPlanos,instagram:vInstagram,radar:vRadar};
  const novoMain=(grp&&!r.startsWith('c-')?`<nav class="subt">${GRUPOS[grp].map(([k,l])=>`<a href="#${k}"${k===v0?' class="on"':''}>${l}</a>`).join('')}</nav>`:'')+(r.startsWith('c-')?vCliente(r.slice(2)):(V[r]||vPainel)());
  if(novoMain!==ultMain||mainSujo||!$('#main').firstChild){$('#main').innerHTML=novoMain;ultMain=novoMain;if(!mainObs){mainObs=new MutationObserver(()=>{mainSujo=true});mainObs.observe($('#main'),{subtree:true,childList:true,attributes:true,characterData:true})}mainObs.takeRecords();mainSujo=false}
  for(const k in keep){const e=document.getElementById(k);if(e)e.value=keep[k]}
  if(aid){const e=document.getElementById(aid);if(e&&e!==document.activeElement&&e.closest('#main')){e.focus();try{e.setSelectionRange(sel,sel)}catch(x){}}}
  ajustarPapel();
}
window.addEventListener('hashchange',()=>{const r=rota();if(r==='recibos')pagAba='recibos';else if(r==='pagamentos'&&pagAba==='recibos'&&!window.__pagKeep)pagAba='lanc';window.__pagKeep=0;render();window.scrollTo(0,0)});
