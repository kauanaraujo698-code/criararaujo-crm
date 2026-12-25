/* ===== Planos mensais ===== */
const MESN=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function vPlanos(){const P=S.planos||[],mes=hoje().slice(0,7);
  const cl=p=>S.clientes.filter(c=>c.planoId===p.id);const ativos=p=>cl(p).filter(c=>c.planoStatus!=='pausado');
  const mrr=P.reduce((s,p)=>s+ativos(p).length*(+p.valor||0),0);
  return `<div class="hd"><div><h2>Planos mensais</h2><p>Monte os pacotes que você vende. Ao colocar um plano num cliente, o CRM cria sozinho, todo começo de mês, o trabalho com as entregas e a cobrança do mês.</p></div><div class="bar"><button class="btn" data-act="novo-plano">+ Novo plano</button></div></div>
  <div class="kp" style="margin-bottom:14px"><div class="pn"><small>Receita mensal dos planos</small><b>${money(mrr)}</b><small>${P.reduce((s,p)=>s+ativos(p).length,0)} cliente(s) com plano ativo</small></div><div class="pn"><small>Planos cadastrados</small><b>${P.length}</b><small>&nbsp;</small></div></div>
  ${P.length?`<div class="g2">${P.map(p=>`<div class="pn"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><h3 style="margin:0">${esc(p.nome)}</h3><div class="sm mu">${esc(p.servico||'')}</div></div><b style="font-size:18px">${money(p.valor)}<span class="sm mu">/mês</span></b></div>
   ${p.entregas?`<ul style="margin:10px 0;padding-left:18px">${String(p.entregas).split('\n').filter(x=>x.trim()).map(x=>`<li>${esc(x.trim())}</li>`).join('')}</ul>`:''}
   <div class="sm mu">Cobrança todo dia ${esc(p.diaVenc||10)}</div>
   <div style="margin-top:10px">${cl(p).length?cl(p).map(c=>`<div class="li"><div><a href="#c-${esc(c.id)}"><b>${esc(c.nome)}</b></a><div class="sm mu">${c.planoStatus==='pausado'?'pausado':'ativo'}${c.planoInicio?' · desde '+esc(fd(c.planoInicio)):''}${(c.planoMeses||[]).includes(mes)?' · mês gerado ✓':''}</div></div>${c.planoStatus!=='pausado'&&!(c.planoMeses||[]).includes(mes)?`<button class="btn g s" data-act="plano-gerar" data-id="${esc(c.id)}">Gerar este mês</button>`:''}</div>`).join(''):'<p class="sm mu">Nenhum cliente neste plano. Escolha o plano no cadastro do cliente.</p>'}</div>
   <div class="ft" style="margin-top:10px"><button class="btn g s" data-act="edit-plano" data-id="${esc(p.id)}">Editar</button></div></div>`).join('')}</div>`:vazio('Nenhum plano cadastrado ainda. Ex.: Social Media Básico – 12 posts e 4 reels por mês.','novo-plano','+ Criar primeiro plano')}`}
async function gerarPlanoMes(c,mes){const p=(S.planos||[]).find(x=>x.id===c.planoId);if(!p)throw new Error('Plano não encontrado.');
  const [y,m]=mes.split('-').map(Number),nm=MESN[m-1],ult=new Date(y,m,0).getDate(),dv=String(Math.min(+p.diaVenc||10,ult)).padStart(2,'0');
  const tid=uid();
  await salvar('trabalhos',{id:tid,clienteId:c.id,titulo:`${p.nome} – ${nm}`,servico:p.servico||p.nome,status:(S.config.colunas||[['afazer']])[0][0]||'afazer',valor:+p.valor||0,prazo:`${mes}-${String(ult).padStart(2,'0')}`,descricao:`Entregas do mês (${p.nome}):\n${String(p.entregas||'').split('\n').filter(x=>x.trim()).map(x=>'• '+x.trim()).join('\n')}`,origem:'plano',planoId:p.id,planoMes:mes,criado:new Date().toISOString()});
  await salvar('pagamentos',{id:uid(),clienteId:c.id,trabalhoId:tid,descricao:`${p.nome} – ${nm}/${y}`,valor:+p.valor||0,vencimento:`${mes}-${dv}`,status:'pendente',origem:'plano',planoId:p.id,planoMes:mes,criado:new Date().toISOString()});
  await salvar('clientes',{...cli(c.id),planoMeses:[...new Set([...(cli(c.id).planoMeses||[]),mes])]});}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act="plano-gerar"]');if(!el)return;const c=cli(el.dataset.id);if(!c)return;el.disabled=true;
  try{await gerarPlanoMes(c,hoje().slice(0,7));toast('Trabalho e cobrança do mês criados.');render()}catch(x){toast(x.message);el.disabled=false}});
