/* ===== Radar Viral: pesquisa no Instagram ===== */
const RVI={busy:'',res:null,tipo:'',alvo:''};
const rvEng=p=>(+p.curtidas||0)+2*(+p.comentarios||0)+(p.views?p.views/20:0);
function rvInstaBloco(p){const r=RVI.res,P=r&&r.perfil===p.id?r.posts.slice().sort((a,b)=>rvEng(b)-rvEng(a)):[];
  return `<div class="pn" style="margin-top:14px"><h3>📸 Pesquisar no Instagram</h3><p class="sm mu" style="margin-top:-4px">Posts públicos de contas comerciais/criadores e de hashtags, pela API oficial (conta @${esc((IG.conta||{}).username||'—')}). Contas pessoais não aparecem.</p>
   <div class="tadd"><input id="rvRefs" placeholder="@perfis de referência (separe por vírgula)" value="${esc(p.refs||'')}"><button class="btn s" data-act="rvi-refs"${RVI.busy?' disabled':''}>${RVI.busy==='refs'?'Buscando…':'Buscar perfis'}</button></div>
   <div class="tadd"><input id="rvTags" placeholder="#hashtags (separe por vírgula)" value="${esc(p.tags||'')}"><button class="btn s" data-act="rvi-tags"${RVI.busy?' disabled':''}>${RVI.busy==='tags'?'Buscando…':'Buscar hashtags'}</button></div>
   ${r&&r.perfil===p.id?`${r.erros&&r.erros.length?`<p class="sm" style="color:var(--bad)">${esc(r.erros.join(' · '))}</p>`:''}
    ${P.length?`<div class="tarh" style="margin:10px 0 6px"><b class="sm">${P.length} posts encontrados (${esc(r.alvo)}) · ordenados por engajamento</b><button class="btn s" style="margin-left:auto" data-act="rvi-ia"${RVI.busy?' disabled':''}>${RVI.busy==='ia'?'Analisando…':'Analisar com IA e gerar tendências'}</button></div>
    <div class="rvg">${P.slice(0,24).map(x=>`<a class="rvc" href="${esc(urlOk(x.link||'#'))}" target="_blank" rel="noopener">${x.thumb?`<img src="${esc(x.thumb)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'">`:''}<div class="rvci"><b>${esc(x.conta)}</b> <span class="tag">${esc(x.tipo)}</span><div class="sm">${x.curtidas!=null?'❤ '+nfmt(x.curtidas):'❤ oculto'} · 💬 ${nfmt(x.comentarios)}${x.views?' · ▶ '+nfmt(x.views):''}</div><div class="sm mu">${esc(fd(x.em))}</div><div class="sm rvl">${esc(x.legenda.slice(0,140))}</div></div></a>`).join('')}</div>`:'<p class="mu sm">Nenhum post encontrado.</p>'}`:''}</div>`}
async function rviBuscar(tipo){const p=rvAtual();if(!IG.conta&&!IG.demo)await igCarregar();if(!IG.conta){toast('Conecte o Instagram em Instagram → Conta primeiro.');return}
  const v=$(tipo==='refs'?'#rvRefs':'#rvTags').value.trim();if(!v){toast(tipo==='refs'?'Digite pelo menos um @.':'Digite pelo menos uma hashtag.');return}
  await salvar('rv_perfis',{...p,[tipo]:v});RVI.busy=tipo;render();
  try{let posts=[],erros=[];if(tipo==='refs'){const r=await chamarFn('instagram',{acao:'referencias',contas:v});posts=r.posts||[];erros=r.erros||[]}
    else for(const t of v.split(/[,;\s]+/).filter(Boolean).slice(0,5)){const r=await chamarFn('instagram',{acao:'hashtag',tag:t});posts.push(...(r.posts||[]));erros.push(...(r.erros||[]))}
    RVI.res={perfil:p.id,tipo,alvo:v,posts,erros:[...new Set(erros)]}}
  catch(x){toast('Instagram: '+(x.message||x))}finally{RVI.busy='';render()}}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el||!el.dataset.act.startsWith('rvi-'))return;const a=el.dataset.act;
  if(a==='rvi-refs')rviBuscar('refs');if(a==='rvi-tags')rviBuscar('tags');
  if(a==='rvi-ia'){const p=rvAtual(),P=RVI.res.posts.slice().sort((a,b)=>rvEng(b)-rvEng(a)).slice(0,30);RVI.busy='ia';render();
    try{const r=await chamarFn('ia',{max:6000,system:`Você é analista de conteúdo de Instagram. Analise os posts REAIS abaixo (dados públicos da API oficial) e extraia padrões que explicam o engajamento. Adapte para a marca, sem copiar conteúdo de ninguém e sem inventar números.\n\n${rvCtx(p)}`,
      messages:[{role:'user',content:`Posts encontrados em ${RVI.res.alvo} (conta | tipo | data | curtidas | comentários | views | legenda):\n${P.map(x=>[x.conta,x.tipo,fd(x.em),x.curtidas??'oculto',x.comentarios,x.views??'-',x.legenda.replace(/\s+/g,' ').slice(0,220)].join(' | ')).join('\n')}\n\nResponda SOMENTE em JSON: {"resumo":"2 frases sobre o que está funcionando nesses perfis/hashtags","tendencias":[{"titulo":"","porque":"padrão observado nos dados e por que funciona para este público","gancho":"primeira frase sugerida para a marca","formato":"","potencial":1-10}]} com 5 a 8 tendências.`}]});
      const j=rvJson(r.text);await salvar('rv_pesquisas',{id:uid(),perfil:p.id,tema:'Instagram: '+RVI.res.alvo,rede:'Instagram (dados reais)',resumo:j.resumo||'',tendencias:(j.tendencias||[]).slice(0,10),fontes:P.slice(0,12).map(x=>({titulo:x.conta+' · '+x.tipo+' · '+(x.curtidas??'?')+' curtidas',url:x.link})),web:true,criado:new Date().toISOString()});toast('Tendências criadas a partir do Instagram ✅')}
    catch(x){toast('IA: '+(x.message||x))}finally{RVI.busy='';render()}}});

/* Segurança: bloqueia links com protocolos perigosos (javascript:, data:, vbscript:) em qualquer lugar do app */
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(a&&/^\s*(javascript|data|vbscript):/i.test(a.getAttribute('href')||'')){e.preventDefault();e.stopImmediatePropagation();toast('Link bloqueado por segurança.')}},true);
