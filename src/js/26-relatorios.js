/* ---------- Relatórios ---------- */
let rel={clienteId:'',de:'',ate:'',obs:'',html:null,editId:null};
function iniRel(){if(!rel.de){const d=new Date();d.setDate(1);rel.de=dstr(d);rel.ate=hoje()}}
function montarRelatorio(r){
  const no=d=>d&&d>=r.de&&d<=r.ate;const fc=x=>!r.clienteId||x.clienteId===r.clienteId;const todos=!r.clienteId;
  const c=cli(r.clienteId);
  const T=S.trabalhos.filter(fc),And=T.filter(t=>t.status!=='concluido'),Ent=T.filter(t=>t.status==='concluido'&&no(t.concluidoEm));
  const P=S.pagamentos.filter(fc),Pg=P.filter(p=>p.status==='pago'&&no(p.pagoEm)),Pe=P.filter(p=>p.status!=='pago');
  const N=S.notas.filter(n=>fc(n)&&no((n.criado||'').slice(0,10))),Ct=S.contas.filter(fc);
  const sum=a=>a.reduce((s,p)=>s+(+p.valor||0),0);const cc=todos?'<th>Cliente</th>':'';const cv=x=>todos?`<td>${esc(cliNome(x.clienteId))}</td>`:'';
  const tb=(cabs,rows)=>rows.length?`<table class="avoid"><tr>${cc}${cabs}</tr>${rows.join('')}</table>`:'<p class="sub">Nada neste período.</p>';
  return `${cab('Relatório de atividades')}<div class="pb">
  <h1>Relatório de atividades</h1><p class="sub">${esc(todos?'Todos os clientes':(c?.empresa||c?.nome||''))} · ${esc(fd(r.de))} a ${esc(fd(r.ate))}</p>
  <table class="kpis avoid"><tr><td><small>Em andamento</small><b>${And.length}</b></td><td><small>Entregues no período</small><b>${Ent.length}</b></td><td><small>Recebido no período</small><b>${esc(money(sum(Pg)))}</b></td><td><small>A receber</small><b>${esc(money(sum(Pe)))}</b></td></tr></table>
  <h2>Em andamento</h2>${tb('<th>Trabalho</th><th>Etapa</th><th>Prazo</th>',And.map(t=>`<tr>${cv(t)}<td>${esc(t.titulo)}${t.servico?` <span class="sub">(${esc(t.servico)})</span>`:''}</td><td>${esc(lab(ST,t.status))}</td><td>${esc(fd(t.prazo))}</td></tr>`))}
  <h2>Entregue no período</h2>${tb('<th>Serviço</th><th>Entregue em</th><th>O que foi feito</th>',Ent.map(t=>`<tr>${cv(t)}<td>${esc(t.titulo)}</td><td>${esc(fd(t.concluidoEm))}</td><td>${esc(t.descricao||'—')}</td></tr>`))}
  <h2>Pagamentos</h2>${tb('<th>Descrição</th><th>Situação</th><th class="nr">Valor</th>',[...Pg,...Pe].map(p=>`<tr>${cv(p)}<td>${esc(p.descricao||'—')}</td><td>${p.status==='pago'?'Pago em '+esc(fd(p.pagoEm)):(atrasado(p)?'Atrasado · venceu ':'Vence ')+esc(fd(p.vencimento))}</td><td class="nr">${esc(money(p.valor))}</td></tr>`))}
  ${N.length?`<h2>Registro de atividades</h2><ul>${N.map(n=>`<li><b>${esc(fd(n.criado))}${todos?' · '+esc(cliNome(n.clienteId)):''}:</b> ${esc(n.texto)}</li>`).join('')}</ul>`:''}
  ${Ct.length?`<h2>Contas gerenciadas</h2><p>${Ct.map(a=>esc(a.plataforma+(a.usuario?' ('+a.usuario+')':''))).join(' · ')}</p>`:''}
  <h2>Observações e próximos passos</h2><p style="white-space:pre-wrap">${esc(r.obs||'—')}</p>
  <p class="sub" style="margin-top:28px">${esc(emp().rep)} – Criar Araújo · ${esc(emp().contato)}</p></div>`;
}
function vRelatorios(){
  iniRel();
  const L=S.relatorios.slice().sort((a,b)=>(b.criado||'').localeCompare(a.criado||''));
  return `<div class="hd"><div><h2>Relatórios</h2><p>Escolha cliente e período: o relatório junta trabalhos, entregas, pagamentos e anotações. Edite o texto e baixe em PDF.</p></div></div>
  <div class="ctg"><div class="pn ctf"><div class="fm" style="grid-template-columns:1fr">
    <label>Cliente<select id="rlCli">${opts(S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),rel.clienteId,'Todos os clientes')}</select></label>
    <div class="fm"><label>De<input type="date" id="rlDe" value="${esc(rel.de)}"></label><label>Até<input type="date" id="rlAte" value="${esc(rel.ate)}"></label></div>
    <div class="bar"><button class="btn g s" data-act="rl-per" data-p="mes">Este mês</button><button class="btn g s" data-act="rl-per" data-p="ant">Mês passado</button><button class="btn g s" data-act="rl-per" data-p="30">30 dias</button></div>
    <label>Observações e próximos passos<textarea id="rlObs" data-keep>${esc(rel.obs)}</textarea></label>
    ${iaOk()?'<button class="btn g" data-act="rl-ia">✦ Escrever observações com IA</button>':''}
    <div class="bar"><button class="btn g" data-act="rl-salvar">Salvar</button><button class="btn" data-act="rl-pdf">Baixar PDF</button></div>
    <p class="sm mu" style="margin:0">Dica: clique no relatório ao lado para editar qualquer texto antes de baixar.</p>
  </div>
  ${L.length?`<h3 style="margin:18px 0 8px;font-size:15px">Salvos</h3>${L.slice(0,12).map(r=>`<div class="li"><div><b>${esc(r.clienteId?cliNome(r.clienteId):'Todos os clientes')}</b><div class="sm mu">${esc(fd(r.de))} a ${esc(fd(r.ate))}</div></div><div class="bar"><button class="btn g s" data-act="rl-abrir" data-id="${esc(r.id)}">Abrir</button><button class="ic" data-act="rl-del" data-id="${esc(r.id)}" aria-label="Excluir relatório">✕</button></div></div>`).join('')}`:''}
  </div><div class="pv"><div class="paper" id="rlDoc" contenteditable="true">${rel.html||montarRelatorio(rel)}</div></div></div>`;
}
