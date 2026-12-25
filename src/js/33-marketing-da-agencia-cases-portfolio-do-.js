/* ===== Marketing da agência: cases, portfólio do site, depoimentos e ideias de posts ===== */
const CATS_SITE=[['imobiliario','Imobiliário'],['saude','Saúde e estética'],['gastronomia','Gastronomia'],['sites','Sites e sistemas'],['outros','Outros']];
const MKT={ideias:''};
function caseModal(id){const t=trab(id);if(!t)return;const c=cli(t.clienteId)||{};
  abrir(`<h2>📝 Case – ${esc(t.titulo)}</h2><p class="sm mu" style="margin-top:-6px">${esc(c.empresa||c.nome||'')}</p>
   <textarea id="caseTxt" style="min-height:260px;width:100%;box-sizing:border-box" placeholder="Clique em Gerar com IA ou escreva o case aqui.">${esc(t.caseTxt||'')}</textarea>
   <div class="ft"><button class="btn g" data-act="case-ia" data-id="${esc(id)}">✨ ${t.caseTxt?'Gerar de novo':'Gerar com IA'}</button><button class="btn g" data-act="case-copiar">Copiar</button><button class="btn" data-act="case-salvar" data-id="${esc(id)}">Salvar</button></div>`)}
function siteModal(id){const t=trab(id);if(!t)return;const c=cli(t.clienteId)||{};
  const arqs=S.arquivos.filter(a=>a.trabalhoId===id&&(a.tipo==='vídeo'||a.tipo==='foto'||a.tipo==='link'));
  const linkPad=t.siteLink||t.aprovLink||(arqs[0]?(arqs[0].link||''):'');
  const cat=t.siteCat||({imobiliaria:'imobiliario',clinica:'saude',restaurante:'gastronomia'}[String(c.segmento||'').toLowerCase()]||'outros');
  abrir(`<h2>🌐 Portfólio do site</h2><p class="sm mu" style="margin-top:-6px">${esc(t.titulo)} · ${esc(c.empresa||c.nome||'')}</p>
   ${t.sitePublicado?'<p class="tag ok">Publicado no site</p>':t.sitePedido?'<p class="tag wa">Aguardando o cliente autorizar no portal</p>':t.siteRecusado?'<p class="tag bad">O cliente preferiu não mostrar</p>':''}
   <label class="sm mu">Link do vídeo ou imagem (Google Drive público, YouTube ou arquivo)</label><input id="stLink" value="${esc(linkPad)}" placeholder="https://…">
   <label class="sm mu" style="display:block;margin-top:8px">Título no site</label><input id="stTit" value="${esc(t.siteTitulo||t.titulo)}">
   <label class="sm mu" style="display:block;margin-top:8px">Categoria</label><select id="stCat">${opts(CATS_SITE,cat)}</select>
   <label class="sm mu" style="display:block;margin-top:8px">Descrição curta (opcional)</label><textarea id="stDesc" style="min-height:70px;width:100%;box-sizing:border-box">${esc(t.siteDesc||String(t.caseTxt||'').split('\n').filter(x=>x.trim())[0]||'')}</textarea>
   <label class="sm mu" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="stNome" style="width:auto" ${t.siteMostrarNome===false?'':'checked'}> Mostrar o nome do cliente</label>
   <p class="sm mu">Para Google Drive, o arquivo precisa estar como “Qualquer pessoa com o link”.</p>
   <div class="ft">${t.sitePublicado?`<button class="btn d" data-act="site-tirar" data-id="${esc(id)}" style="margin-right:auto">Tirar do site</button>`:''}
    ${t.siteAutorizado||t.sitePublicado?`<button class="btn" data-act="site-pub" data-id="${esc(id)}" data-modo="publicar">${t.sitePublicado?'Salvar':'Publicar'}</button>`:`<button class="btn g" data-act="site-pub" data-id="${esc(id)}" data-modo="ja">O cliente já autorizou: publicar</button><button class="btn" data-act="site-pub" data-id="${esc(id)}" data-modo="pedir">Pedir autorização no WhatsApp</button>`}</div>`)}
function vMarketing(){const pub=S.trabalhos.filter(t=>t.sitePublicado||t.sitePedido).sort((a,b)=>String(b.sitePublicadoEm||'').localeCompare(String(a.sitePublicadoEm||'')));
  const cases=S.trabalhos.filter(t=>t.caseTxt);const D=(S.depoimentos||[]).slice().sort((a,b)=>String(b.em||'').localeCompare(String(a.em||'')));
  return `<div class="hd"><div><h2>Marketing da agência</h2><p>Conteúdo para divulgar a Criar Araújo a partir do seu próprio trabalho: ideias de posts, cases, portfólio do site e depoimentos.</p></div></div>
  <div class="pn" style="margin-bottom:14px"><h3>💡 Ideias de posts para o seu Instagram</h3><p class="sm mu" style="margin-top:-4px">A IA olha os trabalhos dos últimos 14 dias e sugere posts de bastidores, antes e depois e resultados.</p>
   <button class="btn" data-act="mkt-ideias">✨ Gerar ideias da semana</button>${MKT.ideias?`<div style="white-space:pre-wrap;margin-top:12px;font-size:14px;line-height:1.55">${esc(MKT.ideias)}</div><button class="btn g s" style="margin-top:8px" data-act="mkt-copiar">Copiar</button>`:''}</div>
  <div class="g2">
   <div class="pn"><h3>💬 Depoimentos</h3><div class="bar" style="margin-bottom:8px"><select id="depCli" style="flex:1">${opts(S.clientes.filter(c=>c.etapa==='fechado'||c.etapa==='cliente'||S.trabalhos.some(t=>t.clienteId===c.id)).map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),'','Escolha o cliente…')}</select><button class="btn g" data-act="dep-pedir">Pedir depoimento</button></div>
    ${D.length?D.map(d=>`<div class="li" style="display:block"><div style="font-size:14px">“${esc(d.texto)}”</div><div class="sm mu" style="margin:4px 0">— ${esc([d.nome+(d.cargo?', '+d.cargo:''),d.empresa,d.em?fd(d.em):''].filter(Boolean).join(' · '))}</div><div class="bar">${d.aprovado?'<span class="tag ok">No site</span>':'<span class="tag wa">Aguardando sua aprovação</span>'}<button class="btn g s" data-act="dep-aprovar" data-id="${esc(d.id)}">${d.aprovado?'Tirar do site':'Aprovar e mostrar no site'}</button><button class="btn g s" data-act="dep-excluir" data-id="${esc(d.id)}">Excluir</button></div></div>`).join(''):'<p class="sm mu">Nenhum depoimento ainda. Peça para um cliente satisfeito: ele recebe o pedido no WhatsApp e escreve pelo portal.</p>'}</div>
   <div class="pn"><h3>🌐 Trabalhos no portfólio do site</h3>${pub.length?pub.map(t=>`<div class="li"><div><b>${esc(t.siteTitulo||t.titulo)}</b><div class="sm mu">${esc(cliNome(t.clienteId))} · ${esc(lab(CATS_SITE,t.siteCat||'outros'))}</div></div><button class="btn g s" data-act="trab-site" data-id="${esc(t.id)}">${t.sitePublicado?'No site':'Aguardando cliente'}</button></div>`).join(''):'<p class="sm mu">Nenhum trabalho no site ainda. Nos trabalhos concluídos do Kanban, use o botão “🌐 Pôr no site”.</p>'}
    <h3 style="margin-top:16px">📝 Cases escritos</h3>${cases.length?cases.map(t=>`<div class="li"><div><b>${esc(t.titulo)}</b><div class="sm mu">${esc(cliNome(t.clienteId))}</div></div><button class="btn g s" data-act="trab-case" data-id="${esc(t.id)}">Abrir</button></div>`).join(''):'<p class="sm mu">Nenhum case ainda. Nos trabalhos concluídos, use “📝 Case”.</p>'}</div>
  </div>`}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,id=el.dataset.id;
  if(a==='trab-case'){e.stopPropagation();caseModal(id)}
  if(a==='trab-site'){e.stopPropagation();siteModal(id)}
  if(a==='case-copiar'){cpTxt(($('#caseTxt')||{}).value||'','Case copiado.')}
  if(a==='case-salvar'){const t=trab(id);if(t){await salvar('trabalhos',{...t,caseTxt:($('#caseTxt')||{}).value||''});toast('Case salvo.');fechar()}}
  if(a==='case-ia'){const t=trab(id);const c=cli(t.clienteId)||{};el.disabled=true;el.textContent='Escrevendo…';
    try{const r=await chamarFn('ia',{system:'Você escreve cases curtos para uma agência de marketing (Criar Araújo, Campinas). Português do Brasil, tom profissional e humano, sem exageros e SEM inventar números, resultados ou fatos que não estão nos dados. Estrutura: um título chamativo; Desafio (2 frases); O que fizemos (3 a 5 tópicos curtos); Como ficou (2 frases, só com o que está nos dados); uma frase final de chamada. Também escreva no fim uma legenda de Instagram curta com 3 hashtags.',max:1200,
      messages:[{role:'user',content:`Cliente: ${c.empresa||c.nome||''}\nSegmento: ${c.segmento||c.nicho||''}\nCidade: ${c.cidade||''}\nTrabalho: ${t.titulo}\nServiço: ${t.servico||''}\nDescrição/entregas: ${t.descricao||''}\nComentários do cliente na aprovação: ${(t.aprovComentarios||[]).map(x=>x.texto).join(' | ')}\nObservações do cliente: ${String(c.obs||'').slice(0,600)}`}]});
      const ta=$('#caseTxt');if(ta)ta.value=r.text||'';}catch(x){toast('IA: '+(x.message||x))}el.disabled=false;el.textContent='✨ Gerar de novo'}
  if(a==='site-pub'){const t=trab(id);if(!t)return;const v=k=>($(k)||{}).value||'';const link=v('#stLink').trim();if(!/^https:\/\//i.test(link)){toast('Coloque o link do vídeo ou imagem (https://…).');return}
    const base={...t,siteLink:link,siteTitulo:v('#stTit').trim()||t.titulo,siteCat:v('#stCat'),siteDesc:v('#stDesc').trim(),siteMostrarNome:!!($('#stNome')||{}).checked};el.disabled=true;
    try{if(el.dataset.modo==='pedir'){const c=cli(t.clienteId);const l=await linkPortal(c);await salvar('trabalhos',{...base,sitePedido:true,siteRecusado:false});
        await mandarPartes(c.id,[`Oi ${pNome(c.responsavel||c.nome)}! Ficamos muito felizes com o resultado de "${t.titulo}" 😊`,`Podemos mostrar esse trabalho no portfólio do nosso site? É só autorizar (ou não) aqui, com um clique: ${l}`]);toast('Pedido de autorização enviado.')}
      else{await salvar('trabalhos',{...base,sitePedido:false,siteAutorizado:true,sitePublicado:true,sitePublicadoEm:t.sitePublicadoEm||new Date().toISOString()});toast('Publicado no portfólio do site. Aparece em até 5 minutos.')}
      fechar();render()}catch(x){toast(x.message||String(x));el.disabled=false}}
  if(a==='site-tirar'){const t=trab(id);if(t){await salvar('trabalhos',{...t,sitePublicado:false});fechar();toast('Tirado do site.');render()}}
  if(a==='mkt-ideias'){el.disabled=true;el.textContent='Pensando…';const lim=new Date(Date.now()-14*864e5).toISOString().slice(0,10);
    const T=S.trabalhos.filter(t=>String(t.concluidoEm||t.criado||'').slice(0,10)>=lim||t.status!=='concluido').slice(0,25).map(t=>`- ${t.titulo} (${t.servico||''}) para ${cliNome(t.clienteId)} [${lab(ST,t.status)}]`).join('\n');
    try{const r=await chamarFn('ia',{system:'Você é social media da própria agência Criar Araújo (marketing, vídeos, tráfego pago, social media e sites, em Campinas). Sugira posts para o Instagram da agência usando os trabalhos reais listados. Nada de inventar números ou resultados. Português do Brasil.',max:1500,
      messages:[{role:'user',content:`Trabalhos recentes:\n${T||'(nenhum trabalho registrado)'}\n\nSugira 5 posts. Para cada um: formato (reels, carrossel ou stories), ideia em 1 frase, gancho dos 3 primeiros segundos e uma legenda curta. Misture bastidores, antes e depois, dica para o nicho do cliente e prova social. Peça autorização ao cliente quando mostrar o trabalho dele.`}]});
      MKT.ideias=r.text||'';render()}catch(x){toast('IA: '+(x.message||x));el.disabled=false;el.textContent='✨ Gerar ideias da semana'}}
  if(a==='mkt-copiar')cpTxt(MKT.ideias,'Ideias copiadas.');
  if(a==='dep-pedir'){const cid=($('#depCli')||{}).value;const c=cli(cid);if(!c){toast('Escolha o cliente.');return}el.disabled=true;
    try{const l=await linkPortal(c);await salvar('clientes',{...c,depPedido:true,depPedidoEm:new Date().toISOString()});await mandarPartes(c.id,[`Oi ${pNome(c.responsavel||c.nome)}! Tudo bem? 😊 Posso te pedir um favor rapidinho?`,`Se puder, deixa um depoimento curtinho sobre o nosso trabalho aqui (leva 1 minuto): ${l}`,'Isso ajuda muito outros negócios a conhecerem a gente. Obrigado! 🙏']);toast('Pedido de depoimento enviado.')}catch(x){toast(x.message||String(x))}el.disabled=false}
  if(a==='dep-aprovar'){const d=(S.depoimentos||[]).find(x=>x.id===id);if(d){await salvar('depoimentos',{...d,aprovado:!d.aprovado});toast(d.aprovado?'Tirado do site.':'Aprovado: aparece no site em até 5 minutos.');render()}}
  if(a==='dep-excluir')excluirSimples('depoimentos',id,'Depoimento');
});
