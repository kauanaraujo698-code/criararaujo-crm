/* ---------- eventos das extensões ---------- */
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,id=el.dataset.id;
  if(a==='ct-novo'){if(!S.clientes.length){toast('Cadastre um cliente primeiro.');return}abrirEditorContrato(el.dataset.k,el.dataset.cli||fCli||'')}
  if(a==='ct-voltar'){e.preventDefault();ct={modelo:null};render()}
  if(a==='ct-abrir'){e.preventDefault();abrirContratoSalvo(id)}
  if(a==='ct-livre'){ct.html=montarContrato(ct.modelo,ct.vars,cli(ct.clienteId));ct.livre=true;render()}
  if(a==='ct-campos'){confirmar('Voltar aos campos descarta as edições feitas direto no texto. Continuar?',()=>{ct.livre=false;ct.html=null;render()});const b=$('#cfOk');if(b)b.textContent='Descartar edições'}
  if(a==='ct-salvar')salvarContrato();
  if(a==='ct-pdf'){if(!ct.clienteId){toast('Escolha o cliente do contrato.');return}const o=salvarContrato();if(o)baixarPDF(o.html,nomeArq(`Contrato ${MOD[o.modelo].curto||MOD[o.modelo].nome} - ${cliNome(o.clienteId)}`)+'.pdf')}
  if(a==='ct-assinar'){if(!ct.clienteId){toast('Escolha o cliente do contrato.');return}const o=salvarContrato();if(o)abrirAssinatura(o.id)}
  if(a==='ct-pdf-id'){e.preventDefault();const o=S.contratos.find(x=>x.id===id);if(o)baixarPDF(o.html,nomeArq(`Contrato ${MOD[o.modelo]?.curto||MOD[o.modelo]?.nome||''} - ${cliNome(o.clienteId)}`)+'.pdf')}
  if(a==='ct-del'){const o=S.contratos.find(x=>x.id===id);if(o){remover('contratos',id);toast('Contrato excluído.',()=>salvar('contratos',o))}}
  if(a==='recibo'){e.preventDefault();verRecibo(id)}
  if(a==='rc-pdf'){const p=S.pagamentos.find(x=>x.id===id);if(p)baixarPDF(montarRecibo(p),nomeArq(`Recibo ${numRecibo(p)} - ${cliNome(p.clienteId)}`)+'.pdf',true)}
  if(a==='rc-copiar'){const t=$('#rcMsg').value;navigator.clipboard.writeText(t).then(()=>toast('Mensagem copiada.'),()=>{$('#rcMsg').select();toast('Selecionado: use Ctrl+C.')})}
  if(a==='nova-conta'){if(!S.clientes.length){toast('Cadastre um cliente primeiro.');return}form('conta',null,{clienteId:el.dataset.cli||fCli||''})}
  if(a==='edit-conta')form('conta',S.contas.find(x=>x.id===id));
  if(a==='del-conta')excluirSimples('contas',id,'Conta');
  if(a==='ver-senha'){verSenha.has(id)?verSenha.delete(id):verSenha.add(id);render()}
  if(a==='copiar-senha'){const c=S.contas.find(x=>x.id===id);if(c)navigator.clipboard.writeText(c.senha).then(()=>toast('Senha copiada.'),()=>toast('Não foi possível copiar.'))}
  if(a==='rl-per'){const d=new Date(),p=el.dataset.p;if(p==='mes'){d.setDate(1);rel.de=dstr(d);rel.ate=hoje()}if(p==='ant'){const f=new Date(d.getFullYear(),d.getMonth(),0),i=new Date(f.getFullYear(),f.getMonth(),1);rel.de=dstr(i);rel.ate=dstr(f)}if(p==='30'){const i=new Date();i.setDate(i.getDate()-30);rel.de=dstr(i);rel.ate=hoje()}rel.html=null;render()}
  if(a==='rl-salvar'||a==='rl-pdf'){const h=$('#rlDoc')?$('#rlDoc').innerHTML:montarRelatorio(rel);const o={id:rel.editId||uid(),clienteId:rel.clienteId,de:rel.de,ate:rel.ate,obs:rel.obs,html:h,criado:new Date().toISOString()};rel.editId=o.id;rel.html=h;salvar('relatorios',o);if(a==='rl-pdf')baixarPDF(h,nomeArq(`Relatorio ${o.clienteId?cliNome(o.clienteId):'geral'} ${fd(o.de).replace(/\//g,'-')} a ${fd(o.ate).replace(/\//g,'-')}`)+'.pdf');else toast('Relatório salvo.')}
  if(a==='rl-abrir'){const r=S.relatorios.find(x=>x.id===id);if(r){rel={clienteId:r.clienteId,de:r.de,ate:r.ate,obs:r.obs||'',html:r.html,editId:r.id};render();window.scrollTo(0,0)}}
  if(a==='rl-del'){const r=S.relatorios.find(x=>x.id===id);if(r){remover('relatorios',id);toast('Relatório excluído.',()=>salvar('relatorios',r))}}
  if(a==='rl-ia'){el.disabled=true;el.textContent='Escrevendo…';try{const base=$('#rlDoc').innerText.slice(0,6000);const t=await iaChamar([{role:'user',content:'Com base neste relatório de atividades de uma agência de marketing, escreva o texto de "Observações e próximos passos" para enviar ao cliente: 1 parágrafo de resumo positivo e honesto e de 3 a 5 próximos passos em tópicos com "- ". Português do Brasil, sem títulos, sem markdown além dos hífens.\n\n'+base}],{max:1200});rel.obs=t.trim();rel.html=null;render();toast('Observações escritas. Revise antes de enviar.')}catch(err){toast('IA: '+(err.message||err));render()}}
  if(a==='td-abrir'){tdRes=S.pesquisas.find(x=>x.id===id)||null;render()}
  if(a==='td-del'){const p=S.pesquisas.find(x=>x.id===id);if(p){if(tdRes&&tdRes.id===id)tdRes=null;remover('pesquisas',id);toast('Pesquisa excluída.',()=>salvar('pesquisas',p))}}
  if(a==='td-copiar'){const t=$('#tdOut').innerText;navigator.clipboard.writeText(t).then(()=>toast('Copiado.'),()=>toast('Não foi possível copiar.'))}
  if(a==='chat-sug'){const t=$('#chatTxt');if(t){t.value=el.dataset.t;t.focus()}}
  if(a==='chat-limpar'){chat=[];salvarChat();render()}
  if(a==='salvar-emp'){const o={};$('#empF').querySelectorAll('[name]').forEach(x=>o[x.name]=x.value.trim());const msg=o.msgRecibo;delete o.msgRecibo;salvarConfig({empresa:o,msgRecibo:msg});toast('Dados da empresa salvos.')}
  if(a==='ia-salvar'){const k=$('#iaKey').value.trim();if(k)lsSet(KEY_LS,k);lsSet(MOD_LS,$('#iaMod').value.trim());toast('IA configurada neste aparelho.');render()}
  if(a==='ia-testar'){const o=$('#iaTeste');o.style.color='';o.textContent='Testando…';try{const t=await iaChamar([{role:'user',content:'Responda apenas: IA da Criar Araújo funcionando!'}],{max:100});o.style.color='var(--ok)';o.textContent='✓ '+t.trim()}catch(err){o.style.color='var(--bad)';o.textContent='✕ '+(err.message||err)}}
  if(a==='tirar-sig'){salvarConfig({assinatura:''});toast('Assinatura removida.')}
  if(a==='ia-tirar'){lsSet(KEY_LS,'');toast('Chave removida deste aparelho.');render()}
});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.v&&ct.modelo){ct.vars[t.dataset.v]=t.type==='checkbox'?t.checked:t.value;const d=$('#ctDoc');if(d&&!ct.livre)d.innerHTML=htmlCt()}
  if(t.id==='ctDoc'&&ct.livre)ct.html=t.innerHTML;
  if(t.id==='rlObs'){rel.obs=t.value;rel.html=null;const d=$('#rlDoc');if(d)d.innerHTML=montarRelatorio(rel)}
  if(t.id==='rlDoc')rel.html=t.innerHTML;
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.v&&t.type==='checkbox'&&ct.modelo){ct.vars[t.dataset.v]=t.checked;const d=$('#ctDoc');if(d&&!ct.livre)d.innerHTML=htmlCt()}
  if(t.id==='ctCli'){ct.clienteId=t.value;const pad=varsPadrao(ct.modelo,t.value);MOD[ct.modelo].vars.forEach(([k,,tp,d])=>{if(typeof d==='function'&&(!ct.vars[k]||ct.vars[k]==='0'))ct.vars[k]=pad[k]});if(ct.livre)ct.html=montarContrato(ct.modelo,ct.vars,cli(ct.clienteId));render()}
  if(t.id==='ctSt'){ct.status=t.value;if(ct.editId)salvarContrato()}
  if(t.id==='fPlat'){fPlat=t.value;render()}
  if(t.id==='sigUp'&&t.files[0]){processarAssinatura(t.files[0]).then(d=>{salvarConfig({assinatura:d});toast('Assinatura salva. Ela já aparece nos contratos e recibos.')},err=>toast(err.message||'Não foi possível ler a imagem.'));t.value=''}
  if(t.id==='rlCli'){rel.clienteId=t.value;rel.html=null;rel.editId=null;render()}
  if(t.id==='rlDe'||t.id==='rlAte'){rel[t.id==='rlDe'?'de':'ate']=t.value;rel.html=null;render()}
});
document.addEventListener('submit',e=>{
  if(e.target.id==='tdForm'){e.preventDefault();const f=e.target;const d=Object.fromEntries(new FormData(f).entries());if(!String(d.nicho||'').trim()){toast('Informe o nicho.');return}buscarTendencias(d)}
  if(e.target.id==='chatForm'){e.preventDefault();const t=$('#chatTxt');const v=t.value;t.value='';enviarIA(v)}
});
document.addEventListener('keydown',e=>{if(e.target.id==='chatTxt'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#chatForm').requestSubmit()}});
