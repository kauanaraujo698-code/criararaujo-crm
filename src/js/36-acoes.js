/* ---------- ações ---------- */
function moverTrab(id,k){const t=trab(id);if(!t||t.status===k)return;salvar('trabalhos',{...t,status:k,concluidoEm:k==='concluido'?(t.concluidoEm||hoje()):''});if(k==='concluido')toast('Trabalho concluído e registrado em “Serviços feitos”.')}
function moverCli(id,k){const c=cli(id);if(!c||c.etapa===k)return;salvar('clientes',{...c,etapa:k})}
function excluirCliente(id){
  const c=cli(id);if(!c)return;
  confirmar(`Excluir ${c.nome} com todos os trabalhos, pagamentos e anotações? Os arquivos enviados continuam guardados.`,()=>{
    const rel={trabalhos:S.trabalhos.filter(x=>x.clienteId===id),pagamentos:S.pagamentos.filter(x=>x.clienteId===id),notas:S.notas.filter(x=>x.clienteId===id)};
    remover('clientes',id);for(const k in rel)rel[k].forEach(x=>remover(k,x.id));
    location.hash='#clientes';
    toast('Cliente excluído.',()=>{salvar('clientes',c);for(const k in rel)rel[k].forEach(x=>salvar(k,x))});
  });
}
function excluirSimples(col,id,nome){const o=S[col].find(x=>x.id===id);if(!o)return;fechar();remover(col,id);toast(nome+' excluído.',()=>salvar(col,o))}
async function enviarArquivos(files,cid){
  if(!assets||!files.length)return;const uc=$('#upCli');if(uc)cid=uc.value;if(!cid){toast('Escolha o cliente antes de enviar.');return}const tid=$('#arqTrab')?.value||'';const st=$('#uplSt');let n=0;
  for(const f of files){
    if(st)st.textContent=`Enviando ${f.name} (${n+1}/${files.length})…`;
    try{const r=await assets.upload(f);await salvar('arquivos',{id:uid(),clienteId:cid,trabalhoId:tid,nome:f.name,tipo:tipoArq(r.contentType||f.type,f.name),assetId:r.id,url:r.url||'',storage:r.supa?'supa':'',tamanho:r.sizeBytes,pasta:fPasta||'',criado:new Date().toISOString()});n++}
    catch(e){toast(`${f.name}: ${e.message||'não foi possível enviar'}`)}
  }
  const s2=$('#uplSt');if(s2)s2.textContent=n?`${n} arquivo(s) enviado(s).`:'';
}
function verArq(id){
  const a=S.arquivos.find(x=>x.id===id);if(!a)return;const u=urlArq(a);if(a.tipo==='html')setTimeout(async()=>{const f=$('#pvf');if(!f)return;try{f.srcdoc=await (await fetch(u)).text()}catch(e){f.srcdoc='<p style="font:14px sans-serif;padding:20px">Não foi possível carregar o arquivo.</p>'}},0);
  let body=a.tipo==='foto'?`<img src="${esc(u)}" alt="${esc(a.nome)}">`:a.tipo==='vídeo'?`<video src="${esc(u)}" controls playsinline></video>`:a.tipo==='pdf'?`<iframe src="${esc(u)}" title="${esc(a.nome)}"></iframe>`:(a.tipo==='html'||(a.tipo==='link'&&/^https:\/\//i.test(u)))?`<div class="pvw"><button class="btn g s" data-act="pv-tam" data-t="pc">Computador</button><button class="btn g s" data-act="pv-tam" data-t="cel">Celular</button>${a.tipo==='link'?`<span class="sm mu" style="align-self:center">Se o site não aparecer, ele bloqueia pré-visualização: use “Abrir”.</span>`:''}</div><iframe class="pvf" id="pvf" title="Pré-visualização de ${esc(a.nome)}" sandbox="allow-scripts allow-forms allow-popups"${a.tipo==='link'?` src="${esc(u)}"`:''}></iframe>`:`<div class="empty">${a.tipo==='link'?'Link externo':'Arquivo '+esc((a.tipo||'').toUpperCase())}<br><span class="sm">${esc(a.nome)}</span></div>`;
  const link=a.tipo==='link'?(/^https:\/\//i.test(u)?u:''):u;
  abrir(`<h2>${esc(a.nome)}</h2><p class="mu sm" style="margin-top:-8px">${esc(cliNome(a.clienteId))}${a.trabalhoId&&trab(a.trabalhoId)?' · '+esc(trab(a.trabalhoId).titulo):''}${a.tamanho?' · '+(a.tamanho/1048576).toFixed(1)+' MB':''} · ${esc(fd(a.criado))}</p><div class="viewer">${body}</div><label class="sm mu" style="display:flex;gap:8px;align-items:center;margin-top:10px">Pasta<select id="arqPasta" data-id="${esc(a.id)}" style="width:auto">${opts(PASTAS.map(x=>[x,x]),pastaArq(a))}</select></label><label class="sm mu" style="display:flex;gap:8px;align-items:center;margin-top:8px">Etiquetas<input id="arqTags" data-id="${esc(a.id)}" value="${esc(a.tags||'')}" placeholder="ex.: fachada, drone, equipe, produto" style="flex:1"></label>${(a.tipo==='foto'||a.tipo==='vídeo')&&a.clienteId?`<button class="btn g s" style="margin-top:10px" data-act="arq-post" data-id="${esc(a.id)}">📅 Usar num post</button>`:''}<div class="ft"><button class="btn d" data-act="del-arq" data-id="${esc(a.id)}" style="margin-right:auto">Excluir</button>${link?`<a class="btn g" href="${esc(urlOk(link))}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">Abrir em nova aba</a>`:''}<button class="btn" data-act="fechar">Fechar</button></div>`,true);
}
function exemplo(){
  const h=new Date(),d=n=>{const x=new Date(h);x.setDate(x.getDate()+n);return dstr(x)};const iso=new Date().toISOString();
  const c1={id:uid(),nome:'Marina Duarte',empresa:'Ateliê Duarte',email:'marina@exemplo.com',telefone:'(11) 98888-1020',cidade:'São Paulo',origem:'Instagram',etapa:'fechado',valor:4800,tags:'exemplo, recorrente',criado:iso};
  const c2={id:uid(),nome:'Ricardo Benítez',empresa:'Benítez Importadora',email:'ricardo@exemplo.com',telefone:'+595 981 222 333',cidade:'Asunción',origem:'Indicação',etapa:'proposta',valor:7500,tags:'exemplo',criado:iso};
  const c3={id:uid(),nome:'Clínica Sorriso Bom',empresa:'',email:'contato@exemplo.com',telefone:'(21) 3333-4455',cidade:'Rio de Janeiro',origem:'Site',etapa:'lead',valor:2200,tags:'exemplo',criado:iso};
  [c1,c2,c3].forEach(c=>salvar('clientes',c));
  const t1={id:uid(),clienteId:c1.id,titulo:'Identidade visual completa',servico:'Design',status:'concluido',prioridade:'media',prazo:d(-10),valor:2400,descricao:'Logo, paleta, cartões e manual da marca.',concluidoEm:d(-12),criado:iso};
  const t2={id:uid(),clienteId:c1.id,titulo:'Loja virtual',servico:'Desenvolvimento',status:'andamento',prioridade:'alta',prazo:d(9),valor:2400,descricao:'',criado:iso};
  const t3={id:uid(),clienteId:c2.id,titulo:'Proposta de catálogo digital',servico:'Consultoria',status:'afazer',prioridade:'media',prazo:d(4),valor:0,criado:iso};
  const t4={id:uid(),clienteId:c1.id,titulo:'Fotos de produtos',servico:'Design',status:'revisao',prioridade:'baixa',prazo:d(2),valor:600,criado:iso};
  [t1,t2,t3,t4].forEach(t=>salvar('trabalhos',t));
  salvar('pagamentos',{id:uid(),clienteId:c1.id,trabalhoId:t1.id,descricao:'Identidade visual',valor:2400,vencimento:d(-15),status:'pago',pagoEm:d(-14),metodo:'Pix'});
  salvar('pagamentos',{id:uid(),clienteId:c1.id,trabalhoId:t2.id,descricao:'Loja virtual — entrada',valor:1200,vencimento:d(-3),status:'pendente'});
  salvar('pagamentos',{id:uid(),clienteId:c1.id,trabalhoId:t2.id,descricao:'Loja virtual — final',valor:1200,vencimento:d(20),status:'pendente'});
  salvar('notas',{id:uid(),clienteId:c1.id,texto:'Ligou pedindo para incluir cupom de desconto na loja. Combinamos para a próxima etapa.',criado:iso});
  toast('Dados de exemplo adicionados. Exclua-os quando quiser.');
}

document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act],[data-go]');if(!el)return;
  const a=el.dataset.act,id=el.dataset.id;
  if(!a&&el.dataset.go){if(e.target.closest('button'))return;location.hash='#'+el.dataset.go;return}
  if(el.classList.contains('cd')&&e.target.closest('button'))return;
  e.preventDefault();
  if(a==='fechar')fechar();
  if(a==='novo-cliente')form('cliente',null,{etapa:'lead'});
  if(a==='edit-cliente')form('cliente',cli(id));
  if(a==='del-cliente'){fechar();excluirCliente(id)}
  if(a==='novo-trab'){if(!S.clientes.length){toast('Cadastre um cliente primeiro.');return}form('trabalho',null,{clienteId:el.dataset.cli||(rota().startsWith('c-')?rota().slice(2):''),status:el.dataset.st||'afazer',prioridade:'media'})}
  if(a==='edit-trab')form('trabalho',trab(id));
  if(a==='del-trabalho')excluirSimples('trabalhos',id,'Trabalho');
  if(a==='mov-trab'){const t=trab(id),i=ST.findIndex(s=>s[0]===t.status)+(+el.dataset.d);if(ST[i])moverTrab(id,ST[i][0])}
  if(a==='mov-cli'){const c=cli(id),i=ETAPAS.findIndex(s=>s[0]===etapaDe(c))+(+el.dataset.d);if(ETAPAS[i])moverCli(id,ETAPAS[i][0])}
  if(a==='novo-pag'){if(!S.clientes.length){toast('Cadastre um cliente primeiro.');return}form('pagamento',null,{clienteId:el.dataset.cli||(rota().startsWith('c-')?rota().slice(2):''),status:'pendente',vencimento:hoje()})}
  if(a==='cobrar'){const t=trab(id);form('pagamento',null,{clienteId:t.clienteId,trabalhoId:t.id,descricao:t.titulo,valor:t.valor||'',status:'pendente',vencimento:hoje()})}
  if(a==='edit-pag')form('pagamento',S.pagamentos.find(p=>p.id===id));
  if(a==='del-pagamento')excluirSimples('pagamentos',id,'Pagamento');
  if(a==='del-plano'){if(S.clientes.some(c=>c.planoId===id&&c.planoStatus!=='pausado')){toast('Tire ou pause este plano nos clientes antes de excluir.');return}excluirSimples('planos',id,'Plano')}
  if(a==='novo-plano')form('plano');
  if(a==='edit-plano'){const p=(S.planos||[]).find(x=>x.id===id);if(p)form('plano',p)}
  if(a==='pagar'){const p=S.pagamentos.find(x=>x.id===id);salvar('pagamentos',{...p,status:'pago',pagoEm:hoje()});toast('Pagamento marcado como pago.',()=>salvar('pagamentos',p))}
  if(a==='aba'){aba=el.dataset.k;render()}
  if(a==='add-nota'){const t=$('#notaTxt');const v=t.value.trim();if(!v){t.focus();return}t.value='';salvar('notas',{id:uid(),clienteId:el.dataset.cli,texto:v,criado:new Date().toISOString()})}
  if(a==='del-nota')excluirSimples('notas',id,'Anotação');
  if(a==='novo-link-geral'){const cid=$('#upCli')?.value;if(!cid){toast('Escolha o cliente primeiro.');return}form('link',null,{clienteId:cid,trabalhoId:''})}
  if(a==='pv-tam'){const f=$('#pvf');if(f)f.classList.toggle('cel',el.dataset.t==='cel')}
  if(a==='add-link')form('link',null,{clienteId:el.dataset.cli,trabalhoId:$('#arqTrab')?.value||''});
  if(a==='ver-arq')verArq(id);
  if(a==='del-arq'){const f=S.arquivos.find(x=>x.id===id);confirmar(`Excluir “${f.nome}” definitivamente?`,()=>{remover('arquivos',id);if(f.assetId&&assets)assets.delete(f.assetId).catch(()=>{});toast('Arquivo excluído.')})}
  if(a==='exemplo')exemplo();
  if(a==='sair'&&sb){sb.auth.signOut()}
  if(a==='criar-conta'&&sb){const v=lval();if(!v.email||v.senha.length<6){lmsg('Informe e-mail e uma senha com 6+ caracteres.',1);return}lmsg('Criando conta…');sb.auth.signUp({email:v.email,password:v.senha,options:{emailRedirectTo:voltar()}}).then(({data,error})=>{if(error)lmsg(error.message,1);else if(!data.session)lmsg('Conta criada! Abra o e-mail de confirmação que enviamos e depois volte aqui para entrar.')})}
  if(a==='esqueci'&&sb){const v=lval();if(!v.email){lmsg('Digite seu e-mail acima.',1);return}sb.auth.resetPasswordForEmail(v.email,{redirectTo:voltar()}).then(({error})=>lmsg(error?error.message:'Enviamos um link para redefinir a senha.',!!error))}
  if(a==='nova-senha'&&sb){const s=$('#ns').value;if(s.length<6){$('#nserr').textContent='Mínimo 6 caracteres.';return}sb.auth.updateUser({password:s}).then(({error})=>{if(error)$('#nserr').textContent=error.message;else{fechar();toast('Senha alterada.')}})}
  if(a==='tirar-logo'){salvarConfig({logoId:'',logoPath:''});toast('Logo removido.')}
  if(a==='salvar-cfg'){const o={};$('#cfg').querySelectorAll('[name]').forEach(x=>o[x.name]=x.value.trim());salvarConfig(o);toast('Ajustes salvos.')}
  if(a==='exportar'){const txt=JSON.stringify({config:S.config,...Object.fromEntries(COLS.map(c=>[c,S[c]]))},null,1);abrir(`<h2>Backup</h2><p class="mu sm">Guarde este texto num arquivo .json ou numa nota.</p><textarea id="bk" style="min-height:260px;font-size:12px" readonly>${esc(txt)}</textarea><div class="ft"><button class="btn g" data-act="fechar">Fechar</button><button class="btn" id="cpy">Copiar</button></div>`);$('#cpy').onclick=()=>{navigator.clipboard.writeText(txt).then(()=>toast('Backup copiado.'),()=>{$('#bk').select();toast('Selecionado — use Ctrl+C para copiar.')})}}
  if(a==='importar'){abrir(`<h2>Restaurar backup</h2><p class="mu sm">Cole o texto do backup. Os registros serão adicionados ou atualizados (nada é apagado).</p><textarea id="imp" style="min-height:220px;font-size:12px"></textarea><p id="ierr" class="sm" style="color:var(--bad)"></p><div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" id="impOk">Restaurar</button></div>`);$('#impOk').onclick=()=>{try{const o=JSON.parse($('#imp').value);let n=0;COLS.forEach(c=>(o[c]||[]).forEach(x=>{if(x&&x.id){salvar(c,x);n++}}));if(o.config)salvarConfig(o.config);fechar();toast(n+' registros restaurados.')}catch(err){$('#ierr').textContent='Texto inválido: não é um backup JSON.'}}}
});
document.addEventListener('submit',e=>{if(e.target.id!=='login'||!sb)return;e.preventDefault();const v=lval();lmsg('Entrando…');sb.auth.signInWithPassword({email:v.email,password:v.senha}).then(({error})=>{if(error)lmsg(error.message==='Invalid login credentials'?'E-mail ou senha incorretos.':error.message,1)})});
document.addEventListener('visibilitychange',()=>{if(sb&&sbUser&&document.visibilityState==='visible')carregarSupa()});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.fl[data-act]')){verArq(e.target.dataset.id)}});
document.addEventListener('input',e=>{if(e.target.id==='busca'){busca=e.target.value;render()}if(e.target.id==='fBusArq'){fBusArq=e.target.value;render()}});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='fEtapa'){fEtapa=t.value;render()}
  if(t.id==='fCli'){fCli=t.value;render()}
  if(t.id==='fPag'){fPag=t.value;render()}
  if(t.id==='fTipo'){fTipo=t.value;render()}
  if(t.id==='fPasta'){fPasta=t.value;render()}
  if(t.id==='arqTags'){const a=S.arquivos.find(x=>x.id===t.dataset.id);if(a){salvar('arquivos',{...a,tags:t.value.trim()});toast('Etiquetas salvas')}}
  if(t.id==='arqPasta'){const a=S.arquivos.find(x=>x.id===t.dataset.id);if(a){salvar('arquivos',{...a,pasta:t.value});toast('Movido para '+t.value)}}
  if(t.id==='etapaCli'){moverCli(t.dataset.id,t.value);toast('Etapa atualizada.')}
  if(t.id==='logoUp'&&t.files[0]&&assets){const f=t.files[0];toast('Enviando logo…');assets.upload(f).then(r=>{salvarConfig(r.supa?{logoPath:r.id,logoId:''}:{logoId:r.id,logoPath:''});toast('Logo atualizado.')},err=>toast(err.message||'Não foi possível enviar o logo.'));t.value=''}
  if(t.id==='upl'){enviarArquivos([...t.files],$('#drop').dataset.cli);t.value=''}
});
/* arrastar e soltar */
let drag=null;
document.addEventListener('dragstart',e=>{const c=e.target.closest('[data-drag]');if(!c)return;drag={k:c.dataset.drag,id:c.dataset.id};try{e.dataTransfer.setData('text/plain',c.dataset.id);e.dataTransfer.effectAllowed='move'}catch(x){}});
document.addEventListener('dragover',e=>{const c=e.target.closest('[data-drop]');const d=e.target.closest('#drop');if(c&&drag&&c.dataset.drop===drag.k){e.preventDefault();c.classList.add('ov')}if(d&&e.dataTransfer.types.includes('Files')){e.preventDefault();d.classList.add('ov')}});
document.addEventListener('dragleave',e=>{const c=e.target.closest('[data-drop],#drop');if(c&&!c.contains(e.relatedTarget))c.classList.remove('ov')});
document.addEventListener('drop',e=>{
  const d=e.target.closest('#drop');if(d&&e.dataTransfer.files.length){e.preventDefault();d.classList.remove('ov');enviarArquivos([...e.dataTransfer.files],d.dataset.cli);return}
  const c=e.target.closest('[data-drop]');if(!c||!drag)return;e.preventDefault();c.classList.remove('ov');
  if(drag.k==='trab')moverTrab(drag.id,c.dataset.k);if(drag.k==='cli')moverCli(drag.id,c.dataset.k);drag=null;
});
document.addEventListener('dragend',()=>{drag=null;document.querySelectorAll('.ov').forEach(x=>x.classList.remove('ov'))});
