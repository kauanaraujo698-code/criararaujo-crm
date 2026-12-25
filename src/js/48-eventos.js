/* ---------- eventos ---------- */
document.addEventListener('change',e=>{
  if(e.target.id==='fuDias'){salvarConfig({fuDias:+e.target.value});render()}
  if(e.target.id==='pcCli'){pcCli=e.target.value;render()}});
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,id=el.dataset.id;
  if(a==='novo-ev')form('evento',null,{data:hoje(),tipo:'gravacao',duracao:60});
  if(a==='ev-ficha')fichaGravacao(id);
  if(a==='ev-edit'){const o=S.agenda.find(x=>x.id===id);if(o)form('evento',o)}
  if(a==='del-evento'){confirmar('Excluir este compromisso?',()=>{remover('agenda',id);fechar()})}
  if(a==='ag-ver'){agVer=agVer==='prox'?'pass':'prox';render()}
  if(a==='ev-lembrar'){const o=S.agenda.find(x=>x.id===id);const c=o&&cli(o.clienteId);if(!c)return;el.disabled=true;
    try{await mandarPartes(c.id,[`Oi ${pNome(c.responsavel||c.nome)}! Passando pra lembrar 😊`,`${lab(TIPOS_EV,o.tipo||'outro')} amanhã${o.hora?' às '+o.hora:''}${o.local?' em '+o.local:''}. Tudo certo por aí?`]);toast('Lembrete enviado.')}catch(err){toast('WhatsApp: '+(err.message||err))}el.disabled=false}
  if(a==='arq-post'){const f=S.arquivos.find(x=>x.id===id);if(f){fechar();form('post',null,{clienteId:f.clienteId||'',data:hoje(),rede:'Instagram',formato:f.tipo==='vídeo'?'Reels':'Feed',status:'producao',link:urlArq(f),titulo:f.nome.replace(/\.[a-z0-9]+$/i,'')})}}
  if(a==='novo-post')form('post',null,{clienteId:pcCli||'',data:el.dataset.d||hoje(),rede:'Instagram',formato:'Feed',status:'ideia'});
  if(a==='post-edit'){const o=S.posts.find(x=>x.id===id);if(o)form('post',o)}
  if(a==='del-post'){confirmar('Excluir este post?',()=>{remover('posts',id);fechar()})}
  if(a==='pc-mes'){const [y,m]=pcMes.split('-').map(Number);const d=new Date(y,m-1+(+el.dataset.d),1);pcMes=fmtD(d).slice(0,7);render()}
  if(a==='pc-link'){const l=await linkAprovacao();if(l)navigator.clipboard.writeText(l).then(()=>toast('Link de aprovação copiado.'),()=>abrir(`<h2>Link de aprovação</h2><p style="word-break:break-all">${esc(l)}</p>`))}
  if(a==='trab-aprov'){e.stopPropagation();const t=S.trabalhos.find(x=>x.id===id);const c=t&&cli(t.clienteId);if(!t||!c)return;el.disabled=true;
    try{const l=await linkAprovacao(c.id);if(!t.aprovStatus||t.aprovStatus==='ajustar')await salvar('trabalhos',{...t,aprovStatus:'aprovacao',aprovEnviadoEm:new Date().toISOString()});await mandarPartes(c.id,[`Oi ${pNome(c.responsavel||c.nome)}! O ${t.titulo} tá pronto pra você dar uma olhada 🎬`,`É só abrir aqui, assistir e aprovar ou pedir ajuste (dá pra marcar o momento exato do vídeo): ${l}`]);toast('Link de aprovação enviado.')}catch(err){toast('WhatsApp: '+(err.message||err))}el.disabled=false}
  if(a==='pc-wa'){const c=cli(pcCli);const l=await linkAprovacao();if(!c||!l)return;el.disabled=true;
    try{await mandarPartes(c.id,[`Oi ${pNome(c.responsavel||c.nome)}! Os posts tão prontos pra você dar uma olhada 👀`,`É só abrir aqui e aprovar ou pedir ajuste: ${l}`]);toast('Link enviado.')}catch(err){toast('WhatsApp: '+(err.message||err))}el.disabled=false}
  if(a==='pag-cobrar'){const p=S.pagamentos.find(x=>x.id===id);if(p){el.disabled=true;await cobrar(p);el.disabled=false}}
  if(a==='pag-avisar'){const p=S.pagamentos.find(x=>x.id===id);if(p){el.disabled=true;await avisarPago(p);el.disabled=false}}
  if(a==='hj-chat'||a==='hj-fu'){wa.atual=id;wa.addOpen=false;location.hash='whatsapp';if(a==='hj-fu')setTimeout(async()=>{await waMsgs();waSugerir()},600)}
  if(a==='br-salvar'){const cid=el.dataset.cli;const Q=pergBriefing();const R={};Q.forEach((q,i)=>{R[q]=$('#brF [name=q'+i+']')?.value.trim()||''});
    const b=S.briefings.find(x=>x.clienteId===cid);await salvar('briefings',{id:b?.id||'br_'+cid,clienteId:cid,respostas:R,atualizado:new Date().toISOString()});toast('Briefing salvo.')}
  if(a==='br-perg'){const P=briefParse($('#brPerg').value);if(!P.length){toast('Escreva pelo menos uma pergunta.');return}await salvarConfig({briefingForm:{...formBrief(),perguntas:P}});toast('Perguntas do briefing salvas.')}
});