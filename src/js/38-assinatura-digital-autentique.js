/* ================= ASSINATURA DIGITAL (Autentique) ================= */
async function pdfBase64(html){
  const wrap=document.createElement('div');wrap.style.cssText='position:absolute;left:0;top:0;width:794px;background:#fff;z-index:-1;pointer-events:none';const sx=window.scrollX,sy=window.scrollY;window.scrollTo(0,0);
  wrap.innerHTML=`<div class="paper pdf">${html}</div>`;document.body.appendChild(wrap);
  try{await libPDF();const el=wrap.firstElementChild;el.querySelectorAll('[contenteditable]').forEach(x=>x.removeAttribute('contenteditable'));
    const blob=await window.html2pdf().set({margin:[0,0,8,0],image:{type:'jpeg',quality:.92},html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff',scrollX:0,scrollY:0,width:794,windowWidth:794},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},pagebreak:{mode:['css','legacy'],avoid:['tr','li','h2','.assn','.avoid']}}).from(el).outputPdf('blob');
    const buf=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=32768)s+=String.fromCharCode.apply(null,buf.subarray(i,i+32768));return btoa(s)}
  finally{wrap.remove();window.scrollTo(sx,sy)}
}
async function chamarFn(nome,body){
  const {data,error}=await sb.functions.invoke(nome,{body});
  if(error){let msg=error.message||'erro';try{const b=await error.context.json();if(b&&b.error)msg=b.error}catch(e){}throw new Error(msg)}
  if(data&&data.error&&!data.documento&&data.configurado!==false)throw new Error(data.error);
  return data;
}
function abrirAssinatura(id){
  const o=S.contratos.find(x=>x.id===id);if(!o)return;
  if(!iaServidor()){toast('A assinatura digital funciona no site/app do CRM (com login).');return}
  const c=cli(o.clienteId)||{},E=emp(),A=o.assinatura;
  if(A&&A.id){
    abrir(`<h2>Assinatura – ${esc(cliNome(o.clienteId))}</h2><p class="sm mu" style="margin-top:-6px">Enviado em ${esc(fd(A.enviadoEm))} pelo Autentique. ${o.status==='assinado'?'<span class="tag ok">Assinado por todos</span>':''}</p>
    <div id="asLista">${(A.signatarios||[]).map(s=>linhaSig(s,o)).join('')}</div>
    ${A.pdfAssinado&&/^https:\/\//.test(A.pdfAssinado)?`<p><a class="btn" href="${esc(urlOk(A.pdfAssinado))}" target="_blank" rel="noopener">Baixar PDF assinado</a></p>`:''}
    <div class="ft"><button class="btn g" data-act="fechar">Fechar</button><button class="btn" data-act="as-status" data-id="${esc(o.id)}">Atualizar status</button></div>`);
    return;
  }
  abrir(`<h2>Enviar para assinatura</h2><p class="sm mu" style="margin-top:-6px">O contrato vira PDF e vai para o Autentique. Cada pessoa recebe um link para assinar pelo celular. Deixe o e-mail vazio para receber só o link e mandar você mesmo pelo WhatsApp.</p>
  <form id="asForm" class="fm">
    <label class="full"><b>Contratante</b></label>
    <label>Nome<input name="n0" value="${esc(c.responsavel||c.nome||'')}" required></label><label>E-mail (opcional)<input name="e0" type="email" value="${esc(c.email||'')}"></label>
    <label class="full ck2"><input type="checkbox" name="eu" checked> Eu (${esc(E.rep)}) também assino pelo Autentique</label>
    <label class="full"><b>Testemunhas (opcional)</b></label>
    <label>Testemunha 1<input name="t1n" placeholder="Nome"></label><label>E-mail<input name="t1e" type="email"></label>
    <label>Testemunha 2<input name="t2n" placeholder="Nome"></label><label>E-mail<input name="t2e" type="email"></label>
  </form><p id="asErr" class="sm" style="color:var(--bad)"></p>
  <div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" id="asEnviar" data-id="${esc(o.id)}">Gerar PDF e enviar</button></div>`);
  $('#asEnviar').onclick=()=>enviarAssinatura(o.id);
}
function linhaSig(s,o){
  const st=s.assinado?'<span class="tag ok">assinou</span>':s.recusado?'<span class="tag bad">recusou</span>':s.visto?'<span class="tag wa">abriu</span>':'<span class="tag">aguardando</span>';
  const msg=`Olá, ${(s.nome||'').split(' ')[0]}! Segue o link para assinar o contrato com a Criar Araújo: ${s.link}`;
  const tel=s.papel==='contratante'?telWa((cli(o.clienteId)||{}).telefone):'';
  return `<div class="li"><div><b>${esc(s.nome||s.email||'Signatário')}</b> ${st}<div class="sm mu">${esc(s.papel||'')}${s.email?' · '+esc(s.email):''}</div></div><div class="bar">${s.link&&!s.assinado?`<button class="btn g s" data-act="as-copiar" data-t="${esc(s.link)}">Copiar link</button>${s.papel==='contratante'&&(waChatDo(o.clienteId)||tel)?`<button class="btn s" data-act="as-wa" data-id="${esc(o.id)}" data-t="${esc(msg)}">Enviar no WhatsApp</button>`:''}`:''}</div></div>`;
}
async function enviarAssinatura(id){
  const o=S.contratos.find(x=>x.id===id);const f=$('#asForm');const b=$('#asEnviar');const err=$('#asErr');
  const sig=[{nome:f.n0.value.trim(),email:f.e0.value.trim(),papel:'contratante'}];
  if(!sig[0].nome){err.textContent='Informe o nome do contratante.';return}
  if(f.eu.checked)sig.push({nome:emp().rep,email:'',papel:'contratada'});
  [['t1n','t1e'],['t2n','t2e']].forEach(([n,e])=>{if(f[n].value.trim()||f[e].value.trim())sig.push({nome:f[n].value.trim(),email:f[e].value.trim(),papel:'testemunha',acao:'testemunha'})});
  b.disabled=true;b.textContent='Gerando PDF…';err.textContent='';
  try{
    const pdf=await pdfBase64(o.html);b.textContent='Enviando ao Autentique…';
    const nome=`Contrato ${MOD[o.modelo]?.curto||MOD[o.modelo]?.nome||''} – ${cliNome(o.clienteId)}`;
    const r=await chamarFn('assinatura',{acao:'criar',nome,pdf,signatarios:sig.map(s=>({nome:s.nome,email:s.email,acao:s.acao}))});
    const doc=r.documento;const sigs=(doc.signatures||[]);
    const lista=sig.map((s,i)=>{const m=sigs.find(x=>(s.email&&x.email===s.email)||(!s.email&&x.name===s.nome))||sigs[i]||{};return {...s,publicId:m.public_id,link:m.link?.short_link||''}});
    sigs.forEach(x=>{if(!lista.some(l=>l.publicId===x.public_id))lista.push({nome:x.name||x.email,email:x.email,papel:'outro',publicId:x.public_id,link:x.link?.short_link||''})});
    const n={...o,status:'enviado',assinatura:{id:doc.id,enviadoEm:new Date().toISOString(),signatarios:lista},atualizado:new Date().toISOString()};
    salvar('contratos',n);toast('Contrato enviado para assinatura.');abrirAssinatura(id);
  }catch(e){err.textContent=e.message||String(e);b.disabled=false;b.textContent='Gerar PDF e enviar'}
}
async function statusAssinatura(id,silencioso){
  const o=S.contratos.find(x=>x.id===id);if(!o||!o.assinatura?.id)return;
  try{
    const r=await chamarFn('assinatura',{acao:'status',id:o.assinatura.id});const doc=r.documento;if(!doc)throw new Error('Documento não encontrado no Autentique.');
    const lista=(o.assinatura.signatarios||[]).map(s=>{const m=(doc.signatures||[]).find(x=>x.public_id===s.publicId)||{};return {...s,link:m.link?.short_link||s.link,assinado:!!m.signed,recusado:!!m.rejected,visto:!!m.viewed}});
    const reais=lista.filter(s=>s.papel!=='outro');const todos=reais.length&&reais.every(s=>s.assinado);
    const n={...o,assinatura:{...o.assinatura,signatarios:lista,pdfAssinado:doc.files?.signed||o.assinatura.pdfAssinado||''},status:todos?'assinado':(lista.some(s=>s.recusado)?'cancelado':o.status),atualizado:new Date().toISOString()};
    salvar('contratos',n);if(!silencioso){toast(todos?'Todos assinaram! ✓':'Status atualizado.');abrirAssinatura(id)}
  }catch(e){if(!silencioso)toast('Assinatura: '+(e.message||e))}
}
