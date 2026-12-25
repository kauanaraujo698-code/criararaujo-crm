/* ===== Resultados da prospecção ===== */
var AGM={d:null,busy:false,per:'30',erro:''};
async function agmCarregar(){if(AGM.busy)return;AGM.busy=true;AGM.erro='';try{AGM.d=await chamarFn('agente',{acao:'metricas'})}catch(e){AGM.erro=e.message||String(e)}finally{AGM.busy=false;render()}}
function agResultados(){if(!AGM.d&&!AGM.busy&&!AGM.erro)setTimeout(agmCarregar,0);
  const hd=`<div class="tarh"><h3 style="margin:0">📊 Resultados da prospecção</h3><select data-chg="agm-per" style="margin-left:auto;width:auto"><option value="7"${AGM.per==='7'?' selected':''}>Últimos 7 dias</option><option value="30"${AGM.per==='30'?' selected':''}>Últimos 30 dias</option><option value="todos"${AGM.per==='todos'?' selected':''}>Tudo</option></select><button class="btn g s" data-act="agm-atualizar">↻</button></div>`;
  if(!AGM.d)return `<div class="pn" style="margin-top:14px">${hd}<p class="mu sm">${AGM.erro?esc(AGM.erro):'Carregando…'}</p></div>`;
  const desde=AGM.per==='todos'?'':new Date(Date.now()-(+AGM.per)*864e5).toISOString();
  const L=AGM.d.leads.filter(l=>l.etapa!=='erro'&&(!desde||String(l.enviadoEm)>=desde)),err=AGM.d.leads.filter(l=>l.etapa==='erro'&&(!desde||String(l.enviadoEm)>=desde)).length;
  const pct=(a,b)=>b?Math.round(a/b*100)+'%':'—';
  const resp=L.filter(l=>l.respondeu),reun=L.filter(l=>l.reuniao),robo=L.filter(l=>l.auto),tm=resp.map(l=>l.minResposta).filter(x=>x!=null).sort((a,b)=>a-b);
  const med=tm.length?tm[Math.floor(tm.length/2)]:null,fmtMin=m=>m==null?'—':m<60?m+' min':m<1440?Math.round(m/60)+' h':Math.round(m/1440)+' d';
  const grp=k=>{const G={};L.forEach(l=>{const g=G[l[k]||'—']=G[l[k]||'—']||{n:0,r:0,m:0,s:0};g.n++;if(l.respondeu)g.r++;if(l.reuniao)g.m++;if(l.etapa==='sem_interesse')g.s++});return Object.entries(G).sort((a,b)=>b[1].n-a[1].n)};
  const tab=(tit,G)=>`<h4 style="margin:14px 0 6px">${tit}</h4><table class="stack"><thead><tr><th>${tit.replace('Por ','')}</th><th>Enviados</th><th>Responderam</th><th>Reuniões</th><th>Sem interesse</th></tr></thead><tbody>${G.map(([k,g])=>`<tr><td data-l="${esc(tit)}"><b>${esc(k)}</b></td><td data-l="Enviados">${g.n}</td><td data-l="Responderam">${g.r} <span class="mu sm">(${pct(g.r,g.n)})</span></td><td data-l="Reuniões">${g.m} <span class="mu sm">(${pct(g.m,g.n)})</span></td><td data-l="Sem interesse">${g.s}</td></tr>`).join('')||'<tr><td colspan="5" class="mu">Nenhum envio no período.</td></tr>'}</tbody></table>`;
  const quentes=L.filter(l=>['conversando','precisa_voce'].includes(l.etapa)).slice(0,12);
  const barra=(n,t,cor)=>`<div class="ciab"><i style="width:${t?Math.min(100,n/t*100).toFixed(1):0}%;background:${cor}"></i></div>`;
  return `<div class="pn" style="margin-top:14px">${hd}
   <div class="kp" style="margin-top:10px"><div class="pn hi"><small>Primeiros contatos</small><b>${L.length}</b><small>${err?err+' com erro de envio':'&nbsp;'}</small></div>
    <div class="pn"><small>Responderam (pessoa)</small><b>${resp.length} · ${pct(resp.length,L.length)}</b>${barra(resp.length,L.length,'var(--pri)')}<small>${robo.length} só resposta automática</small></div>
    <div class="pn"><small>Reuniões marcadas</small><b>${reun.length} · ${pct(reun.length,L.length)}</b>${barra(reun.length,L.length,'var(--ok)')}<small>${pct(reun.length,resp.length)} de quem respondeu</small></div>
    <div class="pn"><small>Tempo típico de resposta</small><b>${fmtMin(med)}</b><small>${AGM.d.fila.pronto} na fila · ${AGM.d.fila.aprovar} para aprovar</small></div></div>
   ${tab('Por nicho',grp('nicho'))}${tab('Por cidade',grp('cidade'))}
   ${quentes.length?`<h4 style="margin:14px 0 6px">🔥 Conversas em andamento</h4>${quentes.map(l=>`<div class="ciap"><span class="dot ${l.etapa==='precisa_voce'?'av':'ok'}"></span><div style="min-width:0"><b class="sm">${esc(l.nome)}</b> <span class="sm mu">${esc(l.nicho)}${l.cidade?' · '+esc(l.cidade):''}</span>${l.resumo?`<div class="sm mu">${esc(l.resumo)}</div>`:''}</div><button class="btn g s" style="margin-left:auto" data-act="agm-chat" data-c="${esc(l.chatId)}">${l.etapa==='precisa_voce'?'Precisa de você':'Abrir conversa'}</button></div>`).join('')}`:''}
   <p class="sm mu" style="margin-top:8px">"Responderam" conta só respostas de pessoas; mensagens automáticas (boas-vindas, cardápio, "em breve retornaremos") aparecem separadas.</p></div>`}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='agm-atualizar'){AGM.d=null;agmCarregar()}
  if(a==='agm-chat'){wa.atual=el.dataset.c;location.hash='whatsapp'}});
document.addEventListener('change',e=>{const el=e.target.closest('[data-chg="agm-per"]');if(el){AGM.per=el.value;render()}});
