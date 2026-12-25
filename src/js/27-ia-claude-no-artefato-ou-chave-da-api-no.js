/* ---------- IA (Claude no artefato, ou chave da API no site) ---------- */
const KEY_LS='crm-ia-chave',MOD_LS='crm-ia-modelo';
const lsGet=k=>{try{return localStorage.getItem(k)||''}catch(e){return ''}};
const lsSet=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(e){}};
let sampleFn=null,iaFontes=[],iaUltimo=null;
const iaServidor=()=>!!(sb&&sbUser);
const iaOk=()=>!!(sampleFn||iaServidor()||lsGet(KEY_LS));
async function iaChamar(messages,{system='',web=false,max=4000,formato='',tarefa=''}={}){
  iaFontes=[];
  if(iaServidor()){
    const {data,error}=await sb.functions.invoke('ia',{body:{system,messages,web,max,formato,origem:'crm',...(tarefa?{tarefa}:{})}});
    if(error){let msg=error.message||'erro';try{const b=await error.context.json();if(b&&b.error)msg=b.error}catch(e){}throw new Error(msg)}
    if(!data||data.error)throw new Error((data&&data.error)||'sem resposta');
    iaFontes=Array.isArray(data.fontes)?data.fontes:[];iaUltimo=data.modelo?{modelo:data.modelo,ms:data.ms,fallback:data.fallback}:null;return data.text||'';
  }
  if(sampleFn){
    const msgs=messages.map((m,i)=>i===0&&m.role==='user'?{role:'user',content:(system?system+'\n\n---\n\n':'')+m.content}:m);
    const r=await sampleFn(msgs,{modelTier:'default',cache:false});return r.text||'';
  }
  const key=lsGet(KEY_LS);if(!key)throw new Error('Configure a IA em Configurações (chave da API da Anthropic).');
  const body={model:lsGet(MOD_LS)||'claude-sonnet-5-5',max_tokens:max,system,messages};
  if(web)body.tools=[{type:'web_search_20250305',name:'web_search',max_uses:5}];
  const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error?.message||('erro '+r.status));
  return (j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
}
function lerJSON(t){t=String(t||'').trim().replace(/^```(?:json)?/i,'').replace(/```\s*$/,'').trim();try{return JSON.parse(t)}catch(e){}const a=t.indexOf('{'),b=t.lastIndexOf('}');if(a>=0&&b>a){try{return JSON.parse(t.slice(a,b+1))}catch(e){}}return null}
function md(s){
  const inl=t=>esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g,'$1<i>$2</i>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g,'$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  const L=String(s||'').replace(/\r/g,'').split('\n');let h='',i=0;
  while(i<L.length){const l=L[i];
    if(/^\s*\|.*\|\s*$/.test(l)&&i+1<L.length&&/^\s*\|?\s*:?-{2,}/.test(L[i+1])){const cel=x=>x.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());const cab=cel(l);i+=2;const rows=[];while(i<L.length&&/^\s*\|.*\|\s*$/.test(L[i])){rows.push(cel(L[i]));i++}
      h+=`<div class="mdt"><table><thead><tr>${cab.map(c=>`<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;continue}
    if(/^\s*([-*•]|\d+[.)])\s+/.test(l)){const ord=/^\s*\d/.test(l);const it=[];while(i<L.length&&/^\s*([-*•]|\d+[.)])\s+/.test(L[i])){it.push(L[i].replace(/^\s*([-*•]|\d+[.)])\s+/,''));i++}
      h+=`<${ord?'ol':'ul'}>${it.map(x=>`<li>${inl(x)}</li>`).join('')}</${ord?'ol':'ul'}>`;continue}
    const m=l.match(/^\s*#{1,4}\s+(.*)/);if(m){h+=`<p class="mdh">${inl(m[1])}</p>`;i++;continue}
    if(!l.trim()){i++;continue}
    const par=[];while(i<L.length&&L[i].trim()&&!/^\s*([-*•]|\d+[.)])\s+/.test(L[i])&&!/^\s*#{1,4}\s/.test(L[i])&&!(/^\s*\|.*\|\s*$/.test(L[i])&&i+1<L.length&&/^\s*\|?\s*:?-{2,}/.test(L[i+1]))){par.push(inl(L[i]));i++}
    h+=`<p>${par.join('<br>')}</p>`}
  return h}
const avisoIA=()=>iaOk()?'':`<div class="empty" style="text-align:left"><b style="color:var(--ink)">A IA ainda não está ligada.</b><br>${window.claude?'Recarregue a página e aceite o pedido de permissão para usar o Claude.':'Entre na sua conta do CRM para usar a IA gratuita.'}</div>`;

/* Tendências */
let tdRes=null,tdBusy=false;
function vTendencias(){
  const L=S.pesquisas.slice().sort((a,b)=>(b.criado||'').localeCompare(a.criado||''));
  return `<div class="hd"><div><h2>Tendências IA</h2><p>Escolha o nicho e o agente pesquisa tendências, ideias de conteúdo, hashtags, datas e ângulos de anúncio.</p></div></div>${avisoIA()}
  <div class="ctg"><div class="pn ctf"><form id="tdForm" class="fm" style="grid-template-columns:1fr">
    <label>Nicho*<input name="nicho" id="tdNicho" data-keep required placeholder="ex.: barbearia, clínica de estética, hamburgueria"></label>
    <label>Região<input name="regiao" id="tdReg" data-keep value="Campinas/SP, Brasil"></label>
    <label>Público<input name="publico" id="tdPub" data-keep placeholder="ex.: homens 20-40 anos, classe B"></label>
    <label>Rede principal<select name="rede" id="tdRede">${opts(['Instagram','TikTok','YouTube','Facebook','Google / anúncios','Todas'].map(x=>[x,x]),'Instagram')}</select></label>
    <label>Objetivo<select name="objetivo" id="tdObj">${opts(['Vender mais','Gerar contatos (leads)','Ganhar seguidores','Fortalecer a marca','Lançar produto'].map(x=>[x,x]),'Vender mais')}</select></label>
    <label>Cliente (opcional)<select name="clienteId" id="tdCli">${opts(S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),'','Nenhum')}</select></label>
    <button class="btn" type="submit"${tdBusy||!iaOk()?' disabled':''}>${tdBusy?'Pesquisando… pode levar até 1 minuto':'Buscar tendências'}</button>
    <p class="sm mu" style="margin:0">${sampleFn?'Aqui no Claude a IA usa o conhecimento do Claude, sem busca na web em tempo real.':iaServidor()?'IA gratuita (Google Gemini) com busca no Google quando o plano gratuito permite.':'No site/app, a IA busca na web em tempo real.'}</p>
  </form>
  ${L.length?`<h3 style="margin:18px 0 8px;font-size:15px">Pesquisas salvas</h3>${L.slice(0,15).map(p=>`<div class="li"><div><b>${esc(p.nicho)}</b><div class="sm mu">${esc(p.rede||'')} · ${esc(fd(p.criado))}${p.clienteId?' · '+esc(cliNome(p.clienteId)):''}</div></div><div class="bar"><button class="btn g s" data-act="td-abrir" data-id="${esc(p.id)}">Abrir</button><button class="ic" data-act="td-del" data-id="${esc(p.id)}" aria-label="Excluir pesquisa">✕</button></div></div>`).join('')}`:''}
  </div><div id="tdOut">${tdRes?vResTend(tdRes):'<div class="empty">Os resultados aparecem aqui.</div>'}</div></div>`;
}
function vResTend(p){
  const r=p.res||{};const A=x=>Array.isArray(x)?x:[];
  if(!p.res)return `<div class="pn"><h3>${esc(p.nicho)}</h3><div style="white-space:pre-wrap">${esc(p.texto||'')}</div></div>`;
  return `<div class="pn tdr"><h3>${esc(p.nicho)} <span class="sm mu">${esc(p.rede||'')} · ${esc(p.regiao||'')}</span></h3>${r.resumo?`<p>${esc(r.resumo)}</p>`:''}
  ${A(r.tendencias).length?`<h4>Tendências</h4>${A(r.tendencias).map(x=>`<div class="tdc"><b>${esc(x.titulo)}</b><p>${esc(x.descricao||'')}</p>${x.por_que?`<p class="sm mu">Por que importa: ${esc(x.por_que)}</p>`:''}</div>`).join('')}`:''}
  ${A(r.ideias_conteudo).length?`<h4>Ideias de conteúdo</h4>${A(r.ideias_conteudo).map(x=>`<div class="tdc"><span class="tag pri">${esc(x.formato||'post')}</span> <b>${esc(x.titulo)}</b><p class="sm">${esc(x.roteiro||'')}</p></div>`).join('')}`:''}
  ${A(r.hashtags).length?`<h4>Hashtags</h4><p>${A(r.hashtags).map(h=>`<span class="tag">${esc(String(h).startsWith('#')?h:'#'+h)}</span>`).join(' ')}</p>`:''}
  ${A(r.datas).length?`<h4>Datas e oportunidades</h4><ul>${A(r.datas).map(x=>`<li><b>${esc(x.data)}:</b> ${esc(x.tema)}</li>`).join('')}</ul>`:''}
  ${A(r.anuncios).length?`<h4>Ângulos de anúncio</h4>${A(r.anuncios).map(x=>`<div class="tdc"><b>${esc(x.angulo)}</b>${x.publico?` <span class="sm mu">· ${esc(x.publico)}</span>`:''}<p class="sm">${esc(x.copy||'')}</p></div>`).join('')}`:''}
  ${A(r.fontes).length?`<h4>Fontes</h4><ul class="sm">${A(r.fontes).filter(f=>/^https:\/\//i.test(f.url||'')).map(f=>`<li><a href="${esc(urlOk(f.url))}" target="_blank" rel="noopener">${esc(f.titulo||f.url)}</a></li>`).join('')}</ul>`:''}
  <div class="bar" style="margin-top:12px"><button class="btn g s" data-act="td-copiar">Copiar tudo</button></div></div>`;
}
async function buscarTendencias(d){
  if(tdBusy)return;tdBusy=true;render();
  const sys=`Você é um estrategista de marketing digital da agência Criar Araújo (Campinas/SP). Hoje é ${dataExt(hoje())}. ${sampleFn?'Use seu conhecimento mais recente.':'Se tiver busca na web disponível, use-a para encontrar tendências ATUAIS (últimos 30-60 dias) e cite as fontes; senão, use seu conhecimento mais recente.'} Responda em português do Brasil.`;
  const pedido=`Pesquise tendências para o nicho "${d.nicho}"${d.regiao?` na região ${d.regiao}`:''}${d.publico?`, público: ${d.publico}`:''}. Rede principal: ${d.rede}. Objetivo: ${d.objetivo}.
No final, responda APENAS com um JSON válido neste formato (sem texto fora dele):
{"resumo":"2-3 frases","tendencias":[{"titulo":"","descricao":"","por_que":""}],"ideias_conteudo":[{"formato":"reels|carrossel|story|post|vídeo","titulo":"","roteiro":"passo a passo curto"}],"hashtags":["#..."],"datas":[{"data":"dd/mm","tema":""}],"anuncios":[{"publico":"","angulo":"","copy":""}],"fontes":[{"titulo":"","url":"https://..."}]}
Traga 5 tendências, 6 ideias de conteúdo, 15 hashtags, as datas relevantes dos próximos 60 dias e 3 ângulos de anúncio.`;
  try{
    const txt=await iaChamar([{role:'user',content:pedido}],{system:sys,web:!sampleFn,max:6000});
    const res=lerJSON(txt);
    if(res&&(!Array.isArray(res.fontes)||!res.fontes.length)&&iaFontes.length)res.fontes=iaFontes.slice(0,8);
    const o={id:uid(),nicho:d.nicho,regiao:d.regiao,publico:d.publico,rede:d.rede,objetivo:d.objetivo,clienteId:d.clienteId||'',res,texto:res?'':txt,criado:new Date().toISOString()};
    tdRes=o;salvar('pesquisas',o);toast('Pesquisa pronta e salva.');
  }catch(e){toast('IA: '+(e.message||e))}
  tdBusy=false;render();
}

/* Criar IA – assistente que executa ações */
let chat=[];try{chat=JSON.parse(localStorage.getItem('crm-chat')||'[]')}catch(e){chat=[]}
let chatBusy=false;
const salvarChat=()=>{try{localStorage.setItem('crm-chat',JSON.stringify(chat.slice(-40)))}catch(e){}};
function resolverCli(a){if(a.clienteId&&cli(a.clienteId))return a.clienteId;const n=norm(a.cliente||a.clienteNome||'');if(!n)return '';let c=S.clientes.find(x=>norm(x.nome)===n||norm(x.empresa)===n);if(!c)c=S.clientes.find(x=>norm(x.nome).includes(n)||n.includes(norm(x.nome))||(x.empresa&&norm(x.empresa).includes(n)));return c?c.id:''}
const pick=(o,ks)=>{const r={};ks.forEach(k=>{if(o[k]!==undefined&&o[k]!==null)r[k]=o[k]});return r};
const CAMPOS_CLI=['nome','empresa','responsavel','cpfResponsavel','email','telefone','documento','endereco','cidade','origem','etapa','valor','tags','obs'];
const CAMPOS_TRAB=['titulo','servico','status','prioridade','prazo','inicio','valor','descricao'];
const ACOES={
  criar_cliente:a=>{if(!a.nome)throw new Error('nome obrigatório');const o={id:uid(),criado:new Date().toISOString(),etapa:'lead',...pick(a,CAMPOS_CLI)};salvar('clientes',o);return {txt:'Cliente cadastrado: '+o.nome,go:'c-'+o.id}},
  atualizar_cliente:a=>{const id=resolverCli(a.id?{clienteId:a.id}:a);const c=cli(id);if(!c)throw new Error('cliente não encontrado');salvar('clientes',{...c,...pick(a.campos||a,CAMPOS_CLI.filter(k=>k!=='nome'||a.campos))});return {txt:'Cliente atualizado: '+c.nome,go:'c-'+c.id}},
  criar_trabalho:a=>{const cid=resolverCli(a);if(!cid)throw new Error('cliente não encontrado');const o={id:uid(),criado:new Date().toISOString(),clienteId:cid,status:'afazer',prioridade:'media',...pick(a,CAMPOS_TRAB)};if(o.status==='concluido')o.concluidoEm=hoje();salvar('trabalhos',o);return {txt:'Trabalho criado: '+o.titulo+' ('+cliNome(cid)+')',go:'kanban'}},
  atualizar_trabalho:a=>{const t=trab(a.id)||S.trabalhos.find(x=>norm(x.titulo)===norm(a.titulo));if(!t)throw new Error('trabalho não encontrado');const n={...t,...pick(a.campos||a,CAMPOS_TRAB.filter(k=>k!=='titulo'||a.campos))};if(n.status==='concluido'&&!n.concluidoEm)n.concluidoEm=hoje();salvar('trabalhos',n);return {txt:'Trabalho atualizado: '+n.titulo,go:'kanban'}},
  criar_pagamento:a=>{const cid=resolverCli(a);if(!cid)throw new Error('cliente não encontrado');const n=Math.max(1,Math.min(60,parseInt(a.parcelas)||1));const base={clienteId:cid,trabalhoId:a.trabalhoId||'',descricao:a.descricao||'',valor:+a.valor||0,vencimento:a.vencimento||hoje(),status:a.status==='pago'?'pago':'pendente',metodo:a.metodo||'',pagoEm:a.status==='pago'?(a.pagoEm||hoje()):''};
    for(let i=0;i<n;i++){const d=new Date(base.vencimento+'T12:00');d.setMonth(d.getMonth()+i);salvar('pagamentos',{...base,id:uid(),descricao:n>1?(base.descricao||'Parcela')+` (${i+1}/${n})`:base.descricao,vencimento:dstr(d),status:i===0?base.status:'pendente',pagoEm:i===0?base.pagoEm:''})}
    return {txt:`${n>1?n+' parcelas lançadas':'Pagamento lançado'}: ${money(base.valor)} – ${cliNome(cid)}`,go:'pagamentos'}},
  marcar_pago:a=>{const p=S.pagamentos.find(x=>x.id===a.id);if(!p)throw new Error('pagamento não encontrado');salvar('pagamentos',{...p,status:'pago',pagoEm:a.pagoEm||hoje(),metodo:a.metodo||p.metodo||''});return {txt:'Pagamento marcado como pago: '+money(p.valor),recibo:p.id}},
  criar_nota:a=>{const cid=resolverCli(a);if(!cid)throw new Error('cliente não encontrado');salvar('notas',{id:uid(),clienteId:cid,texto:a.texto||'',criado:new Date().toISOString()});return {txt:'Anotação salva em '+cliNome(cid),go:'c-'+cid}},
  criar_conta:a=>{const cid=resolverCli(a);if(!cid)throw new Error('cliente não encontrado');salvar('contas',{id:uid(),clienteId:cid,...pick(a,['plataforma','usuario','link','email','obs']),criado:new Date().toISOString()});return {txt:'Conta cadastrada: '+(a.plataforma||'')+' – '+cliNome(cid),go:'contas'}},
  gerar_contrato:a=>{const mk=MOD[a.modelo]?a.modelo:MODK.find(k=>norm(MOD[k].nome).includes(norm(a.modelo)));if(!mk)throw new Error('modelo inválido');const cid=resolverCli(a);if(!cid)throw new Error('cliente não encontrado');
    const v={...varsPadrao(mk,cid),...(a.vars||a.variaveis||{})};const o={id:uid(),clienteId:cid,modelo:mk,titulo:MOD[mk].nome,vars:v,html:montarContrato(mk,v,cli(cid)),livre:false,status:'rascunho',criado:new Date().toISOString(),atualizado:new Date().toISOString()};salvar('contratos',o);return {txt:'Contrato de '+MOD[mk].nome+' gerado para '+cliNome(cid),contrato:o.id}},
  alterar_contrato:async a=>{
    let o=S.contratos.find(x=>x.id===(a.id||a.contratoId));
    if(!o&&(a.cliente||a.clienteId)){const cid=resolverCli(a);o=S.contratos.filter(x=>x.clienteId===cid&&(!a.modelo||x.modelo===a.modelo)).sort((x,y)=>String(y.atualizado||'').localeCompare(String(x.atualizado||'')))[0]}
    if(!o)throw new Error('contrato não encontrado');
    const agora=new Date().toISOString();
    // contrato já enviado/assinado: preserva o original e cria uma nova versão
    const novaVersao=o.status==='assinado'||o.status==='enviado';
    const n={...o,id:novaVersao?uid():o.id,status:novaVersao?'rascunho':(o.status||'rascunho'),atualizado:agora,criado:novaVersao?agora:o.criado,vars:{...(o.vars||{})}};
    if(novaVersao)n.titulo=(o.titulo||MOD[o.modelo]?.nome||'Contrato')+' (nova versão)';
    const nv=a.vars||a.variaveis||a.campos;
    if(nv&&typeof nv==='object'){Object.assign(n.vars,nv);if(!n.livre)n.html=montarContrato(n.modelo,n.vars,cli(n.clienteId))}
    if(a.instrucoes||a.alteracoes){
      const base=n.livre&&n.html?n.html:montarContrato(n.modelo,n.vars,cli(n.clienteId));
      let novo=await iaChamar([{role:'user',content:'ALTERAÇÕES PEDIDAS:\n'+(a.instrucoes||a.alteracoes)+'\n\nCONTRATO ATUAL (HTML):\n'+base}],{system:'Você é um editor de contratos de uma agência de marketing no Brasil. Aplique SOMENTE as alterações pedidas ao contrato em HTML. Mantenha toda a estrutura, tags, estilos, numeração, cláusulas, dados das partes e assinaturas que não foram pedidos para mudar; se uma cláusula nova for pedida, insira no lugar certo e renumere as seguintes. Escreva em português jurídico claro. Não invente dados pessoais. Responda SOMENTE com o HTML completo do contrato, sem markdown e sem comentários.',max:8000,tarefa:'complexa'});
      novo=String(novo||'').trim().replace(/^```(?:html)?/i,'').replace(/```\s*$/,'').trim();
      if(!/<[a-z][\s\S]*>/i.test(novo)||novo.length<base.length*0.6)throw new Error('a IA devolveu o contrato incompleto; nada foi alterado. Tente pedir a mudança de forma mais curta.');
      n.html=novo;n.livre=true;
    }
    if(!nv&&!(a.instrucoes||a.alteracoes))throw new Error('diga o que mudar no contrato');
    await salvar('contratos',n);
    return {txt:(novaVersao?'Nova versão criada (o original '+(o.status==='assinado'?'assinado':'enviado')+' foi preservado): ':'Contrato alterado: ')+(n.titulo||MOD[n.modelo]?.nome||'contrato')+' – '+cliNome(n.clienteId),contrato:n.id};
  },
  gerar_recibo:a=>{const p=S.pagamentos.find(x=>x.id===(a.pagamentoId||a.id));if(!p)throw new Error('pagamento não encontrado');if(p.status!=='pago')throw new Error('o pagamento ainda não está pago');return {txt:'Recibo pronto: '+money(p.valor)+' – '+cliNome(p.clienteId),recibo:p.id}},
  gerar_relatorio:a=>{const cid=a.cliente||a.clienteId?resolverCli(a):'';rel={clienteId:cid,de:a.de||rel.de,ate:a.ate||hoje(),obs:a.obs||'',html:null,editId:null};iniRel();return {txt:'Relatório preparado'+(cid?' para '+cliNome(cid):''),go:'relatorios'}},
  pesquisar_tendencias:a=>{setTimeout(()=>buscarTendencias({nicho:a.nicho||'',regiao:a.regiao||'Campinas/SP, Brasil',publico:a.publico||'',rede:a.rede||'Instagram',objetivo:a.objetivo||'Vender mais',clienteId:resolverCli(a)}),50);return {txt:'Pesquisa de tendências iniciada: '+(a.nicho||''),go:'tendencias'}},
  navegar:a=>({txt:'Abrindo '+a.aba,go:a.aba})
};
function contextoCRM(){
  const cut=(a,n)=>a.slice(0,n);
  return JSON.stringify({
    clientes:cut(S.clientes,200).map(c=>pick(c,['id','nome','empresa','responsavel','etapa','telefone','email','documento','cidade','valor'])),
    trabalhos:cut(S.trabalhos.filter(t=>t.status!=='concluido').concat(S.trabalhos.filter(t=>t.status==='concluido').slice(-30)),200).map(t=>pick(t,['id','clienteId','titulo','servico','status','prazo','valor','concluidoEm'])),
    pagamentos:cut(S.pagamentos.filter(p=>p.status!=='pago').concat(S.pagamentos.filter(p=>p.status==='pago').slice(-40)),250).map(p=>pick(p,['id','clienteId','descricao','valor','vencimento','status','pagoEm'])),
    contratos:S.contratos.slice(-40).map((o,i,L)=>({...pick(o,['id','clienteId','modelo','titulo','status','atualizado','livre']),cliente:cliNome(o.clienteId),...(i>=L.length-15?{vars:o.vars||{}}:{})})),
    contas:S.contas.map(a=>pick(a,['clienteId','plataforma','usuario'])),
    moeda:S.config.moeda,servicos:servicos()
  });
}
function sistemaIA(){
  const vars=MODK.map(k=>`${k} (${MOD[k].nome}): ${MOD[k].vars.map(v=>v[0]).join(', ')}`).join('\n');
  return `Você é a Criar IA, assistente do CRM da Criar Araújo, agência de marketing, tráfego pago, social media, audiovisual e criação de sites de ${emp().rep} em Campinas/SP. Hoje é ${hoje()} (${dataExt(hoje())}).
Você responde perguntas sobre os dados do CRM e EXECUTA ações automaticamente quando o usuário pedir.
RESPONDA SEMPRE APENAS com um JSON válido, sem nenhum texto fora dele:
{"resposta":"mensagem curta em português para o usuário","acoes":[{"tipo":"...", ...campos}]}
Use "acoes":[] quando não houver ação. As ações são executadas na ordem.
Ações disponíveis:
- criar_cliente {nome, empresa?, responsavel?, email?, telefone?, documento?, endereco?, cidade?, origem?, etapa? (lead|contato|proposta|negociacao|fechado|perdido), valor?, tags?, obs?}
- atualizar_cliente {clienteId ou cliente(nome), campos:{...}}
- criar_trabalho {clienteId ou cliente, titulo, servico?, status? (afazer|andamento|revisao|concluido), prioridade? (baixa|media|alta), prazo?, valor?, descricao?}
- atualizar_trabalho {id, campos:{status?, prazo?, valor?, descricao?, prioridade?}}
- criar_pagamento {clienteId ou cliente, descricao, valor, vencimento?, status? (pendente|pago), metodo?, parcelas?, trabalhoId?}
- marcar_pago {id, pagoEm?, metodo?}
- criar_nota {clienteId ou cliente, texto}
- criar_conta {clienteId ou cliente, plataforma, usuario?, link?, email?, obs?}  (nunca peça nem guarde senhas por aqui)
- gerar_contrato {modelo, clienteId ou cliente, vars:{...}}
- alterar_contrato {id (do contrato) ou cliente, vars?:{...campos a mudar}, instrucoes?:"texto descrevendo mudanças de texto/cláusulas"}  (USE ESTA para mudar um contrato que já existe; nunca gere um novo para isso. Valores, datas, prazos e campos do modelo → vars. Incluir/remover/reescrever cláusulas ou texto → instrucoes. Se houver mais de um contrato do cliente e não ficar claro qual, pergunte.)
- gerar_recibo {pagamentoId}
- gerar_relatorio {clienteId ou cliente (vazio = todos), de, ate, obs?}
- pesquisar_tendencias {nicho, regiao?, publico?, rede?, objetivo?, cliente?}
- prospectar {nicho, cidade}  (busca empresas reais no mapa para prospecção)
- navegar {aba: painel|clientes|funil|kanban|pagamentos|recibos|arquivos|prospeccao|contratos|relatorios|contas|tendencias|ia|ajustes}
Variáveis dos modelos de contrato (valores em número, datas AAAA-MM-DD, checks true/false):
${vars}
Regras: para um cliente criado nesta mesma resposta use "cliente" com o nome exato dele. Datas no formato AAAA-MM-DD. Valores numéricos sem símbolo. Não invente dados pessoais (CPF, endereço, telefone) que o usuário não deu. Se faltar algo essencial (ex.: valor de um pagamento), pergunte na "resposta" e não execute. Nunca apague nada. Seja direta e amigável.
Dados atuais do CRM (JSON):
${contextoCRM()}`;
}
async function enviarIA(txt){
  if(chatBusy||!txt.trim())return;chatBusy=true;
  chat.push({role:'user',content:txt.trim()});salvarChat();render();rolarChat();
  try{
    const hist=chat.slice(-12).map(m=>({role:m.role,content:m.role==='assistant'?JSON.stringify({resposta:m.content,acoes:[]}):m.content}));
    while(hist.length&&hist[0].role!=='user')hist.shift();
    const raw=await iaChamar(hist,{system:sistemaIA(),max:4000,formato:'json',tarefa:'conversa'});
    const j=lerJSON(raw);
    if(!j){chat.push({role:'assistant',content:raw||'Não entendi, pode repetir?',via:iaUltimo})}
    else{
      const res=[];for(const a of (Array.isArray(j.acoes)?j.acoes:[])){const f=ACOES[a.tipo];if(!f){res.push({txt:'Ação desconhecida: '+a.tipo,erro:1});continue}try{res.push(await f(a))}catch(e){res.push({txt:a.tipo+': '+(e.message||e),erro:1})}}
      chat.push({role:'assistant',content:j.resposta||'Feito.',res,via:iaUltimo});
    }
  }catch(e){chat.push({role:'assistant',content:'Não consegui falar com a IA: '+(e.message||e),res:[]})}
  chatBusy=false;salvarChat();render();rolarChat();
}
function rolarChat(){setTimeout(()=>{const b=$('#chatBox');if(b)b.scrollTop=b.scrollHeight},30)}
window.addEventListener('hashchange',()=>{if(location.hash==='#ia')setTimeout(rolarChat,60)});setTimeout(()=>{if(location.hash==='#ia')rolarChat()},800);
const SUGS=['Cadastre o cliente Padaria Sol, responsável João Lima, telefone (19) 99999-0000','Gere um contrato de social media para a Marina Duarte com gestão de 1500 por mês','Quais pagamentos estão atrasados?','Lance 3 parcelas de 800 para o Ricardo, começando dia 10','Prepare o relatório deste mês de todos os clientes','Pesquise tendências para o nicho de barbearias no Instagram'];
function vIA(){
  const abasIA=`<div class="tabs" style="margin-top:0;margin-bottom:12px"><button class="${CIA.aba!=='central'?'on':''}" data-act="cia-aba" data-k="assistente">💬 Assistente</button><button class="${CIA.aba==='central'?'on':''}" data-act="cia-aba" data-k="central">🧠 Central de IA</button></div>`;
  if(CIA.aba==='central')return `<div class="hd"><div><h2>Central de IA</h2><p>Várias IAs conectadas (Groq, Gemini, OpenRouter, Cerebras, Mistral, GitHub Models, NVIDIA, SambaNova, Cohere, Cloudflare, Claude, OpenAI e LiteLLM) com um orquestrador que escolhe o melhor modelo para cada pedido, faz fallback e controla custos.</p></div></div>${abasIA}${iaServidor()?vCentral():'<div class="pn"><p>A Central de IA funciona com a conta na nuvem (entre no CRM com seu login).</p></div>'}`;
  return `<div class="hd"><div><h2>Criar IA</h2><p>Peça em português e ela faz no CRM: cadastra clientes, lança pagamentos, cria trabalhos, gera contratos, recibos, relatórios e pesquisas.</p></div>${chat.length?'<button class="btn g" data-act="chat-limpar">Limpar conversa</button>':''}</div>${abasIA}${avisoIA()}
  <div class="pn chat"><div id="chatBox" class="chatbox">${chat.length?chat.map(m=>`<div class="msg ${m.role}"><div class="bub">${md(m.content)}${m.via?`<div class="sm mu" style="margin-top:6px;font-size:11px">via ${esc(m.via.modelo)} · ${((m.via.ms||0)/1000).toFixed(1)}s${m.via.fallback?' · fallback':''}</div>`:''}${(m.res||[]).length?`<div class="acs">${m.res.map(r=>`<div class="ac${r.erro?' er':''}">${r.erro?'⚠':'✓'} ${esc(r.txt)} ${r.go?`<a href="#${esc(r.go)}">abrir</a>`:''}${r.contrato?`<a href="#" data-act="ct-abrir" data-id="${esc(r.contrato)}">abrir contrato</a> · <a href="#" data-act="ct-pdf-id" data-id="${esc(r.contrato)}">PDF</a>`:''}${r.recibo?`<a href="#" data-act="recibo" data-id="${esc(r.recibo)}">ver recibo</a>`:''}</div>`).join('')}</div>`:''}</div></div>`).join(''):`<div class="mu" style="padding:8px">Experimente:</div><div class="sugs">${SUGS.map(s=>`<button class="btn g s" data-act="chat-sug" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}${chatBusy?'<div class="msg assistant"><div class="bub mu">Pensando…</div></div>':''}</div>
  <form id="chatForm" class="chatin"><textarea id="chatTxt" data-keep placeholder="Ex.: crie um trabalho de edição de 3 reels para a Marina com prazo sexta e valor 600" rows="2"${iaOk()?'':' disabled'}></textarea><button type="button" class="ic mic" data-act="voz" data-alvo="chatTxt" data-auto="1" aria-label="Falar (comando de voz)" title="Falar">🎤</button><button class="btn" type="submit"${chatBusy||!iaOk()?' disabled':''}>Enviar</button></form></div>
  <p class="sm mu" style="margin-top:8px">A Criar IA só cria e altera registros; ela nunca apaga nada. Confira os itens marcados com ✓.</p>`;
}
