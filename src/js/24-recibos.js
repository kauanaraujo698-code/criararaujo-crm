/* ---------- Recibos ---------- */
function numRecibo(p){const pagos=S.pagamentos.filter(x=>x.status==='pago').sort((a,b)=>(a.pagoEm||'').localeCompare(b.pagoEm||'')||(a.id>b.id?1:-1));const i=pagos.findIndex(x=>x.id===p.id)+1;return (p.pagoEm||hoje()).slice(0,4)+'-'+String(i).padStart(4,'0')}
const MSG_REC='Pagamento confirmado! Obrigado pela confiança na Criar Araújo. Seguimos juntos fazendo a sua marca crescer.';
function montarRecibo(p){
  const c=cli(p.clienteId)||{},E=emp(),t=trab(p.trabalhoId);
  const ref=[p.descricao,t&&t.titulo!==p.descricao?t.titulo:''].filter(Boolean).join(' – ')||'serviços prestados';
  return `${cab('Recibo de pagamento')}<div class="pb">
  <div class="rch"><div><h1 style="font-size:34px;letter-spacing:.04em">RECIBO</h1><p class="sub">Nº ${esc(numRecibo(p))}</p></div><div class="rcv">${esc(money(p.valor))}</div></div>
  <p class="rct">Recebemos de <b>${esc(c.empresa||c.nome||'—')}</b>${c.documento?`, inscrito(a) sob ${esc(c.documento)}`:''}, a importância de <b>${esc(money(p.valor))}</b> (${esc(extenso(p.valor))}), referente a <b>${esc(ref)}</b>.</p>
  <table class="avoid"><tr><th>Forma de pagamento</th><td>${esc(p.metodo||'—')}</td><th>Data do pagamento</th><td>${esc(fd(p.pagoEm))}</td></tr></table>
  <div class="rcm">✓ ${esc(S.config.msgRecibo||MSG_REC)}</div>
  <p>${esc(E.cidade)}, ${esc(dataExt(p.pagoEm||hoje()))}.</p>
  <div class="assn avoid" style="grid-template-columns:1fr;max-width:340px;margin:30px auto 0"><div class="sg">${sigHTML()}<div class="ln"></div><b>${esc(E.rep)} – ${esc(E.razao)}</b><br>${esc(E.cnpj)}</div></div></div>`;
}
function verRecibo(id){const p=S.pagamentos.find(x=>x.id===id);if(!p)return;
  const c=cli(p.clienteId)||{};const msg=`Olá, ${(c.responsavel||c.nome||'').split(' ')[0]}! Confirmamos o recebimento de ${money(p.valor)} referente a ${p.descricao||'nossos serviços'}. ${S.config.msgRecibo||MSG_REC}`;
  abrir(`<h2>Recibo ${esc(numRecibo(p))}</h2><div class="pv" style="max-height:62vh"><div class="paper">${montarRecibo(p)}</div></div><label class="sm" style="display:block;margin-top:12px">Mensagem para enviar junto (WhatsApp / e-mail)<textarea id="rcMsg" style="min-height:70px">${esc(msg)}</textarea></label><div class="ft"><button class="btn g" data-act="fechar">Fechar</button><button class="btn g" data-act="rc-copiar">Copiar mensagem</button><button class="btn" data-act="rc-pdf" data-id="${esc(p.id)}">Baixar PDF</button></div>`,true)}
function vRecibos(){
  const L=S.pagamentos.filter(p=>p.status==='pago'&&(!fCli||p.clienteId===fCli)).sort((a,b)=>(b.pagoEm||'').localeCompare(a.pagoEm||''));
  const pend=S.pagamentos.filter(p=>p.status!=='pago').length;
  return `<div class="hd"><div><h2>Recibos</h2><p>Todo pagamento marcado como pago gera um recibo com o seu logo, valor por extenso e mensagem de confirmação.</p></div><select id="fCli" style="width:auto">${opts(S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1])),fCli,'Todos os clientes')}</select></div>
  ${L.length?`<div class="pn" style="padding:4px 8px"><table class="stack"><thead><tr><th>Nº</th><th>Cliente</th><th>Referente a</th><th>Pago em</th><th class="num">Valor</th><th></th></tr></thead><tbody>${L.map(p=>`<tr><td>${esc(numRecibo(p))}</td><td><b>${esc(cliNome(p.clienteId))}</b></td><td>${esc(p.descricao||'—')}</td><td>${esc(fd(p.pagoEm))}</td><td class="num">${esc(money(p.valor))}</td><td class="num"><button class="btn g s" data-act="recibo" data-id="${esc(p.id)}">Ver</button> <button class="btn s" data-act="rc-pdf" data-id="${esc(p.id)}">PDF</button></td></tr>`).join('')}</tbody></table></div>`:vazio('Nenhum pagamento marcado como pago ainda.'+(pend?` Você tem ${pend} pendente(s) em Pagamentos.`:''))}
  <p class="sm mu" style="margin-top:12px">A mensagem do recibo pode ser trocada em Configurações.</p>`;
}
