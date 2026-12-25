/* ---------- aba Contratos ---------- */
let ct={modelo:null};
function abrirEditorContrato(mk,cid,vars){ct={modelo:mk,clienteId:cid||'',vars:vars||varsPadrao(mk,cid),editId:null,html:null,livre:false,status:'rascunho'};if(location.hash!=='#contratos')location.hash='#contratos';else render();window.scrollTo(0,0)}
function abrirContratoSalvo(id){const o=S.contratos.find(x=>x.id===id);if(!o)return;ct={modelo:o.modelo,clienteId:o.clienteId,vars:{...varsPadrao(o.modelo,o.clienteId),...(o.vars||{})},editId:o.id,html:o.html,livre:!!o.livre,status:o.status||'rascunho'};if(location.hash!=='#contratos')location.hash='#contratos';else render();window.scrollTo(0,0)}
const htmlCt=()=>ct.livre&&ct.html?ct.html:montarContrato(ct.modelo,ct.vars,cli(ct.clienteId));
const ST_CT=[['rascunho','Rascunho'],['enviado','Enviado'],['assinado','Assinado'],['cancelado','Cancelado']];
const tagCt=s=>`<span class="tag${s==='assinado'?' ok':s==='enviado'?' pri':s==='cancelado'?' bad':''}">${esc(lab(ST_CT,s||'rascunho'))}</span>`;
function salvarContrato(){
  if(!ct.clienteId){toast('Escolha o cliente do contrato.');return null}
  const o={id:ct.editId||uid(),clienteId:ct.clienteId,modelo:ct.modelo,titulo:MOD[ct.modelo].nome,vars:{...ct.vars},html:htmlCt(),livre:ct.livre,status:ct.status||'rascunho',atualizado:new Date().toISOString()};
  const ant=S.contratos.find(x=>x.id===o.id);o.criado=ant?.criado||o.atualizado;o.fim=fimContrato({vars:o.vars});
  ct.editId=o.id;salvar('contratos',o);toast('Contrato salvo.');return o;
}
function vContratos(){
  if(ct.modelo&&MOD[ct.modelo]){
    const m=MOD[ct.modelo];
    const campos=m.vars.map(([k,l,tp])=>{const v=ct.vars[k];const id='ctv_'+k;
      if(tp==='check')return `<label class="ck2"><input type="checkbox" id="${id}" data-v="${k}"${v?' checked':''}${ct.livre?' disabled':''}> ${esc(l)}</label>`;
      return `<label>${esc(l)}<input id="${id}" data-v="${k}" type="${tp==='money'||tp==='num'?'number':tp==='date'?'date':'text'}"${tp==='money'?' step="0.01" min="0" inputmode="decimal"':''} value="${esc(v??'')}"${ct.livre?' disabled':''}></label>`}).join('');
    return `<p style="margin:0 0 8px"><a href="#contratos" data-act="ct-voltar" class="sm">← Contratos</a></p>
    <div class="hd"><div><h2>${esc(m.nome)}</h2><p>${ct.livre?'Edição livre: clique no documento e altere o texto como quiser.':'Escolha o cliente: os dados dele entram sozinhos. Ajuste os campos e veja a prévia.'}</p></div>
    <div class="bar">${ct.livre?'<button class="btn g" data-act="ct-campos">Voltar aos campos</button>':'<button class="btn g" data-act="ct-livre">Editar texto livremente</button>'}<button class="btn g" data-act="ct-salvar">Salvar</button><button class="btn" data-act="ct-pdf">Baixar PDF</button><button class="btn g" data-act="ct-assinar">Enviar para assinatura</button></div></div>
    <div class="ctg"><div class="pn ctf"><div class="fm" style="grid-template-columns:1fr">
      <label>Cliente*<select id="ctCli">${opts(S.clientes.map(c=>[c.id,c.nome+(c.empresa?' – '+c.empresa:'')]).sort((a,b)=>a[1].localeCompare(b[1])),ct.clienteId,'Escolha o cliente…')}</select></label>
      ${ct.clienteId&&cli(ct.clienteId)&&(!cli(ct.clienteId).documento||!cli(ct.clienteId).endereco)?`<p class="sm" style="color:var(--wa);margin:0">Faltam CPF/CNPJ ou endereço deste cliente. <a href="#" data-act="edit-cliente" data-id="${esc(ct.clienteId)}">Completar cadastro</a></p>`:''}
      ${!emp().end||!emp().cpfRep?'<p class="sm" style="color:var(--wa);margin:0">Complete o endereço da empresa e o seu CPF em <a href="#ajustes">Configurações</a> (ficam salvos só na sua conta).</p>':''}${!S.config.assinatura?'<p class="sm" style="color:var(--wa);margin:0">Sua assinatura ainda não foi enviada. <a href="#ajustes">Enviar em Ajustes</a>.</p>':''}
      <label>Status<select id="ctSt">${opts(ST_CT,ct.status||'rascunho')}</select></label>
      ${campos}</div></div>
      <div class="pv"><div class="paper" id="ctDoc"${ct.livre?' contenteditable="true"':''}>${htmlCt()}</div></div></div>`;
  }
  const L=S.contratos.filter(o=>!fCli||o.clienteId===fCli).sort((a,b)=>(b.atualizado||'').localeCompare(a.atualizado||''));
  return `<div class="hd"><div><h2>Contratos</h2><p>Escolha um modelo, selecione o cliente e o contrato sai preenchido. Edite e baixe em PDF.</p></div></div>
  <div class="mods">${MODK.map(k=>{const n=S.contratos.filter(o=>o.modelo===k).length;return `<button class="mod" data-act="ct-novo" data-k="${k}"><b>${esc(MOD[k].curto||MOD[k].nome)}</b><span>${esc(MOD[k].desc)}</span><small>${n} contrato(s) · usar modelo →</small></button>`}).join('')}</div>
  <div class="hd" style="margin-top:22px"><div><h2 style="font-size:22px">Contratos salvos</h2></div><select id="fCli" style="width:auto">${opts(S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),fCli,'Todos os clientes')}</select></div>
  ${L.length?`<div class="pn" style="padding:4px 8px"><table class="stack"><thead><tr><th>Cliente</th><th>Modelo</th><th>Status</th><th>Atualizado</th><th></th></tr></thead><tbody>${L.map(o=>`<tr><td><b>${esc(cliNome(o.clienteId))}</b></td><td>${esc(MOD[o.modelo]?.curto||MOD[o.modelo]?.nome||o.modelo)}</td><td>${tagCt(o.status)}</td><td>${esc(fd(o.atualizado))}</td><td class="num"><button class="btn g s" data-act="ct-abrir" data-id="${esc(o.id)}">Abrir</button> <button class="btn s" data-act="ct-pdf-id" data-id="${esc(o.id)}">PDF</button> <button class="btn g s" data-act="as-abrir" data-id="${esc(o.id)}">${o.assinatura?'Assinaturas':'Assinar'}</button> <button class="ic" data-act="ct-del" data-id="${esc(o.id)}" aria-label="Excluir contrato">✕</button></td></tr>`).join('')}</tbody></table></div>`:vazio('Nenhum contrato salvo ainda. Escolha um modelo acima.')}`;
}
