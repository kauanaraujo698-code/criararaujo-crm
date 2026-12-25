/* ---------- Calendário de posts ---------- */
let pcCli='',pcMes='';
function vPosts(){if(!pcMes)pcMes=hoje().slice(0,7);
  const [y,m]=pcMes.split('-').map(Number);const ini=new Date(y,m-1,1),nd=new Date(y,m,0).getDate(),pad=(ini.getDay()+6)%7;
  const P=S.posts.filter(p=>(!pcCli||p.clienteId===pcCli)&&(p.data||'').startsWith(pcMes));
  const c=pcCli&&cli(pcCli);const pend=S.posts.filter(p=>p.clienteId===pcCli&&p.status==='aprovacao').length;
  const cel=[];for(let i=0;i<pad;i++)cel.push('<div class="pcd vz"></div>');
  for(let d=1;d<=nd;d++){const k=`${pcMes}-${String(d).padStart(2,'0')}`;const D=P.filter(p=>p.data===k);
    cel.push(`<div class="pcd${k===hoje()?' hj':''}"><div class="pcn"><span>${d}</span><button class="ic" data-act="novo-post" data-d="${k}" aria-label="Novo post no dia ${d}">+</button></div>${D.map(p=>`<button class="pcp st-${esc(p.status||'ideia')}" data-act="post-edit" data-id="${esc(p.id)}" title="${esc(lab(ST_POST,p.status||'ideia'))}">${pcCli?'':`<b>${esc(cliNome(p.clienteId))}</b> `}${esc(p.formato||'')} · ${esc(p.titulo)}</button>`).join('')}</div>`)}
  return `<div class="hd"><div><h2>Calendário de posts</h2><p>Planeje o mês de cada cliente e mande um link para ele aprovar, sem precisar de login.</p></div><div class="bar"><button class="btn" data-act="novo-post">+ Post</button></div></div>
  <div class="bar" style="margin-bottom:12px"><select id="pcCli" style="flex:0 1 260px">${opts(cliOpts(),pcCli,'Todos os clientes')}</select><button class="btn g s" data-act="pc-mes" data-d="-1">←</button><b style="min-width:150px;text-align:center">${esc(ini.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}))}</b><button class="btn g s" data-act="pc-mes" data-d="1">→</button>
  ${c?`<span style="flex:1"></span><button class="btn g" data-act="pc-link">Copiar link de aprovação</button><button class="btn" data-act="pc-wa">Mandar link no WhatsApp${pend?` (${pend})`:''}</button>`:'<span class="sm mu">Escolha um cliente para gerar o link de aprovação.</span>'}</div>
  <div class="pcl">${ST_POST.map(([k,l])=>`<span class="pcp st-${k}">${l}</span>`).join('')}</div>
  <div class="pcg">${['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(x=>`<div class="pch">${x}</div>`).join('')}${cel.join('')}</div>`}
async function linkAprovacao(cid){const c=cli(cid||pcCli);if(!c)return '';let t=c.aprovToken;
  if(!t){const a=new Uint8Array(18);crypto.getRandomValues(a);t=[...a].map(b=>b.toString(16).padStart(2,'0')).join('');await salvar('clientes',{...c,aprovToken:t})}
  return 'https://crm.criararaujo.com.br/'+'aprovar.html?t='+t}
