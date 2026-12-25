/* ===== Saúde do sistema ===== */
var SAU={d:null,busy:false,erro:''};
async function sauCarregar(){if(SAU.busy)return;SAU.busy=true;SAU.erro='';try{SAU.d=await chamarFn('avisos',{acao:'saude'})}catch(e){SAU.erro=e.message||String(e)}finally{SAU.busy=false;render()}}
function painelSaude(){if(!SAU.d&&!SAU.busy&&!SAU.erro)setTimeout(sauCarregar,0);
  const cor={ok:'ok',aviso:'av',erro:'er',off:'off'},rot={ok:'Funcionando',aviso:'Atenção',erro:'Com problema',off:'Desligado'};
  const D=SAU.d,ciclo=D&&D.ciclo?Math.round((Date.now()-new Date(D.ciclo).getTime())/60000):null;
  const parado=ciclo!=null&&ciclo>15;
  return `<div class="pn" style="margin-bottom:14px"><div class="tarh"><h3 style="margin:0">🩺 Saúde do sistema</h3><button class="btn g s" style="margin-left:auto" data-act="sau-atualizar"${SAU.busy?' disabled':''}>${SAU.busy?'Verificando…':'↻ Verificar agora'}</button></div>
   ${!D?`<p class="mu sm">${SAU.erro?esc(SAU.erro):'Verificando…'}</p>`:`${D.itens.map(i=>`<div class="ciap"><span class="dot ${cor[i.status]}"></span><div style="min-width:0"><b class="sm">${esc(i.nome)}</b> <span class="sm mu">· ${esc(rot[i.status])}</span><div class="sm mu">${esc(i.det)}</div>${i.acao&&i.status!=='ok'?`<div class="sm" style="color:var(--pri)">👉 ${esc(i.acao)}</div>`:''}</div></div>`).join('')}
   <div class="ciap"><span class="dot ${parado?'er':'ok'}"></span><div><b class="sm">Rotina automática (avisos, backup, verificações)</b><div class="sm mu">${ciclo==null?'Ainda não rodou':parado?`Parada há ${ciclo} min — confira os agendamentos (cron) no Supabase`:`Rodou há ${ciclo} min`}</div></div></div>
   <p class="sm mu" style="margin-top:8px">A cada 3 minutos o CRM confere tudo isso sozinho. Se algo cair, você recebe um aviso no WhatsApp pessoal e no celular, e outro quando voltar ao normal.</p>`}</div>`}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act="sau-atualizar"]');if(el){SAU.d=null;sauCarregar()}});
