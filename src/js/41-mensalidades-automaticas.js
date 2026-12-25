/* ---------- Mensalidades automáticas ---------- */
let mensRodou=false;
async function gerarMensalidades(){if(mensRodou||modo==='login')return;mensRodou=true;
  const mes=hoje().slice(0,7),feitas={...(S.config.mensGeradas||{})},novas={};
  const nomeMes=new Date(mes+'-15T12:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
  for(const c of S.clientes){const v=+c.mensalidade||0;if(v<=0||c.etapa==='perdido')continue;
    const k=c.id+'_'+mes,id='mens_'+c.id+'_'+mes;if(feitas[k]||S.pagamentos.some(p=>p.id===id))continue;
    const dia=String(Math.min(28,Math.max(1,parseInt(c.diaVenc)||10))).padStart(2,'0');
    await salvar('pagamentos',{id,clienteId:c.id,descricao:`Mensalidade${c.servicoMensal?' '+c.servicoMensal:''} – ${nomeMes}`,valor:v,vencimento:`${mes}-${dia}`,status:'pendente',mensalidade:true,criado:new Date().toISOString()});novas[k]=1}
  if(Object.keys(novas).length){await salvarConfig({mensGeradas:{...feitas,...novas}});toast(Object.keys(novas).length+' mensalidade(s) do mês geradas.')}}
