/* ---------- formulários ---------- */
const opts=(arr,v,vazio)=>(vazio!==undefined?`<option value="">${esc(vazio)}</option>`:'')+arr.map(([k,l])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(l)}</option>`).join('');
const F={
  cliente:{t:'cliente',campos:()=>[['nome','Nome*','text',1],['empresa','Empresa'],['responsavel','Responsável / representante'],['cpfResponsavel','CPF do responsável'],['email','E-mail','email'],['telefone','Telefone / WhatsApp','tel'],['documento','CPF / CNPJ / RUC'],['aniversario','Aniversário do responsável','date'],['fundacao','Data de fundação da empresa','date'],['cidade','Cidade'],['endereco','Endereço','text',0,1],['origem','Como chegou','sel',0,0,ORI,'—'],['etapa','Etapa do funil','sel',0,0,ETAPAS],['valor','Valor estimado do negócio','number'],['mensalidade','Mensalidade fixa (R$) — gera a cobrança todo mês','number'],['diaVenc','Dia do vencimento da mensalidade','number'],['servicoMensal','Serviço da mensalidade (ex.: Social media)','text',0,1],['tags','Etiquetas (separadas por vírgula)','text',0,1],['planoId','Plano mensal','sel',0,0,(S.planos||[]).map(p=>[p.id,p.nome+' – '+money(p.valor)+'/mês']),'Sem plano'],['planoInicio','Plano começa em','date'],['planoStatus','Situação do plano','sel',0,0,[['ativo','Ativo'],['pausado','Pausado']]],['obs','Observações','area',0,1]]},
  trabalho:{t:'trabalho',campos:()=>[['clienteId','Cliente*','sel',1,1,S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),'Escolha…'],['titulo','Título do trabalho*','text',1,1],['servico','Tipo de serviço','sel',0,0,servicos().map(s=>[s,s]),'—'],['status','Status','sel',0,0,ST],['prioridade','Prioridade','sel',0,0,PRI],['prazo','Prazo','date'],['inicio','Data de início','date'],['valor','Valor do trabalho','number'],['descricao','Descrição / o que foi feito','area',0,1],['aprovLink','Link do vídeo ou arte para o cliente aprovar (Drive, YouTube ou arquivo)','text',0,1],['aprovStatus','Aprovação do cliente','sel',0,0,[['aprovacao','Aguardando aprovação'],['ajustar','Ajuste pedido'],['aprovado','Aprovado']],'— não enviado']]},
  pagamento:{t:'pagamento',campos:()=>[['clienteId','Cliente*','sel',1,1,S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),'Escolha…'],['trabalhoId','Trabalho relacionado','sel',0,1,S.trabalhos.map(t=>[t.id,cliNome(t.clienteId)+' — '+t.titulo]),'Nenhum'],['descricao','Descrição','text',0,1],['valor','Valor*','number',1],['vencimento','Vencimento','date'],['status','Status','sel',0,0,[['pendente','Pendente'],['pago','Pago']]],['pagoEm','Pago em','date'],['metodo','Forma de pagamento','sel',0,0,MET,'—'],['parcelas','Repetir (nº de parcelas mensais)','number']]},
  link:{t:'link',campos:()=>[['nome','Nome*','text',1,1],['link','Endereço (https://…)*','url',1,1]]}
};
F.plano={t:'plano',campos:()=>[['nome','Nome do plano*','text',1],['servico','Serviço','text'],['valor','Valor mensal*','number',1],['diaVenc','Dia de vencimento da cobrança (1 a 28)','number'],['entregas','O que entra todo mês (um item por linha, ex.: 12 posts)','area',0,1],['descricao','Observações do plano','area',0,1]]};
const TIT={plano:'plano',cliente:'cliente',trabalho:'trabalho',pagamento:'pagamento',link:'link externo'};
let fCtx=null;
function form(tipo,obj,def){
  const novo=!obj;obj=obj||{...def};fCtx={tipo,obj,novo};
  const campos=F[tipo].campos().filter(c=>!(c[0]==='parcelas'&&!novo));
  const h=campos.map(([k,l,t,req,full,arr,vazio])=>{
    const v=obj[k]??'';const a=`name="${k}" id="f_${k}"${req?' required':''}`;
    let inp=t==='sel'?`<select ${a}>${opts(arr,v,vazio)}</select>`:t==='area'?`<textarea ${a}>${esc(v)}</textarea>`:`<input type="${t||'text'}" ${a} value="${esc(v)}"${t==='number'?' step="any" min="0" inputmode="decimal"':''}>`;
    return `<label class="${full?'full':''}">${esc(l)}${inp}</label>`}).join('');
  abrir(`<h2>${novo?'Novo':'Editar'} ${TIT[tipo]}</h2><form id="fm" class="fm" novalidate>${h}</form><p id="ferr" class="sm" style="color:var(--bad)"></p><div class="ft">${!novo&&tipo!=='link'?`<button class="btn d" data-act="del-${tipo}" data-id="${esc(obj.id)}" style="margin-right:auto">Excluir</button>`:''}<button class="btn g" data-act="fechar">Cancelar</button><button class="btn" form="fm" type="submit">Salvar</button></div>`);
  $('#fm').onsubmit=e=>{e.preventDefault();enviar()};
}
function enviar(){
  const {tipo,obj,novo}=fCtx;const o={...obj};let erro='';
  $('#fm').querySelectorAll('[name]').forEach(el=>{let v=el.value.trim();if(el.type==='number')v=v===''?'':+v;o[el.name]=v;if(el.required&&(v===''||v==null))erro='Preencha os campos com *.'});
  if(tipo==='link'&&o.link&&!/^https:\/\//i.test(o.link))erro='O endereço precisa começar com https://';
  if(erro){$('#ferr').textContent=erro;return}
  if(novo){o.id=uid();o.criado=new Date().toISOString()}
  if(tipo==='cliente'){o.etapa=o.etapa||'lead';salvar('clientes',o)}
  if(tipo==='trabalho'){if(o.status==='concluido'&&!o.concluidoEm)o.concluidoEm=hoje();if(o.status!=='concluido')o.concluidoEm='';salvar('trabalhos',o)}
  if(tipo==='pagamento'){
    if(o.status==='pago'&&!o.pagoEm)o.pagoEm=hoje();if(o.status!=='pago')o.pagoEm='';
    const n=Math.max(1,Math.min(60,parseInt(o.parcelas)||1));delete o.parcelas;
    if(novo&&n>1){const base=o.vencimento||hoje();for(let i=0;i<n;i++){const d=new Date(base+'T12:00');d.setMonth(d.getMonth()+i);salvar('pagamentos',{...o,id:uid(),descricao:(o.descricao||'Parcela')+` (${i+1}/${n})`,vencimento:dstr(d),status:i===0?o.status:'pendente',pagoEm:i===0?o.pagoEm:''})}}
    else salvar('pagamentos',o)}
  if(tipo==='conta')salvar('contas',o);
  if(tipo==='plano'){o.diaVenc=Math.max(1,Math.min(28,parseInt(o.diaVenc)||10));salvar('planos',o)}
  if(tipo==='link'){salvar('arquivos',{id:o.id,clienteId:obj.clienteId,trabalhoId:obj.trabalhoId||'',nome:o.nome,link:o.link,tipo:'link',criado:o.criado})}
  fechar();toast(novo?'Salvo.':'Alterações salvas.');
}
