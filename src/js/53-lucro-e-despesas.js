/* ================= Lucro e despesas ================= */
const CAT_DESP=['Ferramentas e assinaturas','Verba de anúncio','Freelancer / equipe','Equipamento','Transporte','Impostos e taxas','Outros'];
F.despesa={t:'despesa',campos:()=>[['descricao','Descrição*','text',1,1],['valor','Valor*','number',1],['data','Data*','date',1],['categoria','Categoria','sel',0,0,CAT_DESP.map(x=>[x,x])],['recorrente','Repete todo mês?','sel',0,0,[['','Não'],['mensal','Sim, todo mês']]],['clienteId','Cliente (se for custo de um cliente)','sel',0,1,cliOpts(),'—'],['obs','Observações','area',0,1]]};
const enviarB2=enviar;
enviar=function(){const {tipo,novo}=fCtx;if(tipo!=='despesa')return enviarB2();
  const o={...fCtx.obj};let erro='';
  $('#fm').querySelectorAll('[name]').forEach(el=>{let v=el.value.trim();if(el.type==='number')v=v===''?'':+v;o[el.name]=v;if(el.required&&(v===''||v==null))erro='Preencha os campos com *.'});
  if(erro){$('#ferr').textContent=erro;return}
  if(novo){o.id=uid();o.criado=new Date().toISOString()}
  salvar('despesas',o);fechar();toast('Despesa salva.')};
function despMes(m){return S.despesas.filter(d=>d.recorrente==='mensal'?(d.data||'').slice(0,7)<=m&&(!d.fimMes||d.fimMes>=m):(d.data||'').startsWith(m))}
function recMes(m){return S.pagamentos.filter(p=>p.status==='pago'&&(p.pagoEm||p.vencimento||'').startsWith(m)).reduce((s,p)=>s+(+p.valor||0),0)}
function somaD(L){return L.reduce((s,d)=>s+(+d.valor||0),0)}
/* tempo por trabalho */
const tmSeg=t=>(+t.tempo||0)+(t.timerIni?Math.max(0,(Date.now()-new Date(t.timerIni))/1000):0);
const tmFmt=s=>{const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?h+'h'+String(m).padStart(2,'0'):m+'min'};
function tmTag(t){const s=tmSeg(t),on=!!t.timerIni;const vh=s>=600&&+t.valor?' · '+money(+t.valor/(s/3600))+'/h':'';
  return `<button class="tmb${on?' on':''}" data-act="tm" data-id="${esc(t.id)}" title="${on?'Pausar':'Iniciar'} cronômetro">${on?'⏸':'▶'} <span class="tmv" data-id="${esc(t.id)}">${s?tmFmt(s):'0min'}</span>${esc(vh)}</button>`}
setInterval(()=>document.querySelectorAll('.tmv').forEach(e=>{const t=trab(e.dataset.id);if(t&&t.timerIni)e.textContent=tmFmt(tmSeg(t))}),20000);
let lcMes='';
function vLucro(){if(!lcMes)lcMes=hoje().slice(0,7);
  const D=despMes(lcMes),rec=recMes(lcMes),des=somaD(D),luc=rec-des,mg=rec?Math.round(luc/rec*100):0;
  const meses=[];for(let i=5;i>=0;i--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);const m=d.toISOString().slice(0,7);const r=recMes(m),x=somaD(despMes(m));meses.push([m,MESES[d.getMonth()].slice(0,3),r,x,r-x])}
  const mx=Math.max(1,...meses.map(m=>Math.max(m[2],m[3])));
  const cat=CAT_DESP.map(c=>[c,somaD(D.filter(d=>(d.categoria||'Outros')===c))]).filter(c=>c[1]>0).sort((a,b)=>b[1]-a[1]);
  const T=S.trabalhos.filter(t=>tmSeg(t)>=600);const porCli={};T.forEach(t=>{const k=t.clienteId;porCli[k]=porCli[k]||{s:0,v:0};porCli[k].s+=tmSeg(t);porCli[k].v+=+t.valor||0});
  const PH=Object.entries(porCli).map(([k,x])=>[k,x.s,x.v,x.v/(x.s/3600)]).sort((a,b)=>b[3]-a[3]);
  const opM=[];for(let i=0;i<12;i++){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);const m=d.toISOString().slice(0,7);opM.push([m,MESES[d.getMonth()]+' de '+d.getFullYear()])}
  return `<div class="hd"><div><h2>Lucro e despesas</h2><p>Quanto entrou, quanto saiu e quanto realmente sobrou.</p></div><div class="bar"><select id="lcMes" data-chg="lc-mes">${opts(opM,lcMes)}</select><button class="btn" data-act="nova-desp">+ Despesa</button></div></div>
  <div class="pn"><div class="rtot"><div><small>Recebido no mês</small><b>${esc(money(rec))}</b></div><div class="atr"><small>Despesas do mês</small><b>${esc(money(des))}</b></div><div class="dest"><small>Lucro do mês</small><b>${esc(money(luc))}</b></div><div><small>Margem</small><b>${mg}%</b></div></div></div>
  <div class="g2" style="margin-top:14px"><div class="pn"><h3>Últimos 6 meses</h3><div class="rows">${meses.map(m=>`<div class="r"><span class="mu">${esc(m[1])}</span><span class="t"><i style="width:${(m[2]/mx*100).toFixed(1)}%"></i><i style="width:${(m[3]/mx*100).toFixed(1)}%;background:var(--bad);opacity:.7"></i></span><span class="num"><b>${esc(money(m[4]))}</b></span></div>`).join('')}</div><p class="sm mu">Amarelo: recebido · vermelho: despesas · número: lucro</p></div>
  <div class="pn"><h3>Despesas por categoria</h3>${cat.length?`<div class="rows">${cat.map(c=>`<div class="r"><span class="mu">${esc(c[0])}</span><span class="t"><i style="width:${(c[1]/des*100).toFixed(1)}%;background:var(--bad)"></i></span><span class="num">${esc(money(c[1]))}</span></div>`).join('')}</div>`:'<p class="mu">Nenhuma despesa neste mês.</p>'}</div></div>
  <div class="pn" style="margin-top:14px"><h3>Despesas de ${esc(opM.find(o=>o[0]===lcMes)?.[1]||lcMes)}</h3>${D.length?`<table class="stack"><thead><tr><th>Descrição</th><th>Categoria</th><th>Data</th><th>Valor</th><th></th></tr></thead><tbody>${D.sort((a,b)=>(a.data||'').localeCompare(b.data||'')).map(d=>`<tr><td data-l="Descrição"><b>${esc(d.descricao)}</b>${d.recorrente==='mensal'?' <span class="tag">todo mês</span>':''}${d.clienteId?`<div class="sm mu">${esc(cliNome(d.clienteId))}</div>`:''}</td><td data-l="Categoria">${esc(d.categoria||'Outros')}</td><td data-l="Data">${esc(fd(d.data))}</td><td data-l="Valor" class="num"><b>${esc(money(d.valor))}</b></td><td><button class="btn g s" data-act="edit-desp" data-id="${esc(d.id)}">Editar</button> <button class="btn g s" data-act="del-desp" data-id="${esc(d.id)}">Excluir</button></td></tr>`).join('')}</tbody></table>`:'<p class="mu">Nenhuma despesa lançada neste mês.</p>'}</div>
  <div class="pn" style="margin-top:14px"><h3>Quanto você ganha por hora</h3><p class="sm mu" style="margin-top:-4px">Use o ▶ nos cards de trabalho para cronometrar. Valor do trabalho ÷ horas gastas.</p>${PH.length?`<table class="stack"><thead><tr><th>Cliente</th><th>Horas</th><th>Valor</th><th>Por hora</th></tr></thead><tbody>${PH.map(x=>`<tr><td data-l="Cliente"><b>${esc(cliNome(x[0]))}</b></td><td data-l="Horas">${esc(tmFmt(x[1]))}</td><td data-l="Valor" class="num">${esc(money(x[2]))}</td><td data-l="Por hora" class="num"><b>${esc(money(x[3]))}</b></td></tr>`).join('')}</tbody></table>`:'<p class="mu">Nenhum trabalho cronometrado ainda.</p>'}</div>`}
function painelComparativo(){const d=new Date(),dia=d.getDate(),m=dstr(d).slice(0,7),pd=new Date(d.getFullYear(),d.getMonth()-1,1),pm=dstr(pd).slice(0,7);
  const ult=new Date(pd.getFullYear(),pd.getMonth()+1,0).getDate(),lim=pm+'-'+String(Math.min(dia,ult)).padStart(2,'0');
  const ate=(x,k)=>{x=String(x||'').slice(0,10);return k===m?x.startsWith(m):x.startsWith(pm)&&x<=lim};
  const rec=k=>S.pagamentos.filter(p=>p.status==='pago'&&ate(p.pagoEm||p.vencimento,k)).reduce((s,p)=>s+(+p.valor||0),0);
  const des=k=>somaD(S.despesas.filter(x=>x.recorrente==='mensal'?(x.data||'').slice(0,7)<=k&&(!x.fimMes||x.fimMes>=k):ate(x.data,k)));
  const cli=k=>S.clientes.filter(c=>ate(c.criado,k)).length,ent=k=>S.trabalhos.filter(t=>t.status==='concluido'&&ate(t.concluidoEm,k)).length;
  const L=[['Faturamento',rec(m),rec(pm),1],['Despesas',des(m),des(pm),1,1],['Lucro',rec(m)-des(m),rec(pm)-des(pm),1],['Clientes novos',cli(m),cli(pm)],['Entregas',ent(m),ent(pm)]];
  const seta=(a,b,inv)=>{if(a===b)return '<span class="mu">= igual</span>';const up=a>b,bom=inv?!up:up,pc=b?Math.round(Math.abs(a-b)/Math.abs(b)*100)+'%':'novo';return `<span style="color:${bom?'var(--ok,#3ecf8e)':'var(--bad)'}">${up?'▲':'▼'} ${pc}</span>`};
  const nm=x=>x.toLocaleDateString('pt-BR',{month:'long'});
  return `<div class="pn" style="margin-bottom:12px"><h3>Comparativo: ${esc(nm(d))} × ${esc(nm(pd))} <span class="sm mu" style="font-weight:400">· dias 1 a ${dia} de cada mês</span></h3>
   <div class="kp" style="margin:8px 0 0">${L.map(([n,a,b,din,inv])=>`<div class="pn" style="background:transparent"><small>${n}</small><b>${din?esc(money(a)):a}</b><small>${seta(a,b,inv)} <span class="mu">· antes ${din?esc(money(b)):b}</span></small></div>`).join('')}</div></div>`}
function painelLucro(){const m=hoje().slice(0,7),rec=recMes(m),des=somaD(despMes(m)),A=S.avaliacoes,md=A.length?(A.reduce((s,a)=>s+(+a.nota||0),0)/A.length).toFixed(1):'—';
  return `<div class="pn" style="margin-bottom:14px"><h3>Resultado do mês <a href="#lucro" class="sm">ver detalhes</a></h3><div class="rtot"><div><small>Recebido</small><b>${esc(money(rec))}</b></div><div class="atr"><small>Despesas</small><b>${esc(money(des))}</b></div><div class="dest"><small>Lucro</small><b>${esc(money(rec-des))}</b></div><div><small>Satisfação (${A.length})</small><b>${md}${A.length?'<span style="font-size:.5em">/10</span>':''}</b></div></div></div>`}
