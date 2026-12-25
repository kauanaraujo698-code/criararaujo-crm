/* ===== Importar leads do Assistente Now (planilha exportada pela extensão) ===== */
function nowTel(t){t=String(t||'');const w=t.match(/wa\.me\/(\+?\d{10,13})/i);let d=w?w[1]:'';if(!d){const m=t.match(/(?:\+?55\s?)?\(?\b(1[1-9]|[2-9]\d)\)?[\s.-]?(9\d{4})[\s.-]?(\d{4})\b/);if(m)d=m[1]+m[2]+m[3]}d=d.replace(/\D/g,'');if(!d)return '';if(!d.startsWith('55'))d='55'+d;return d.length===13?'+'+d:''}
function nowNota(r){let n=0;const q=norm(r.qualificacao||'');n+=/alto|forte|quente/.test(q)?30:/medio|morno/.test(q)?18:/baixo|frio/.test(q)?5:10;
  const nt=parseFloat(String(r.nota||'').replace(',','.'));if(!isNaN(nt))n+=Math.min(25,nt>10?nt/4:nt*2.5);
  const et=norm(r.etiqueta||'');n+=et.includes('quente')?15:et.includes('morno')?8:0;
  const sg=parseInt(String(r.seguidores||'').replace(/\D/g,''))||0;n+=sg>=500&&sg<=30000?15:sg>30000?6:sg>=150?8:0;
  if(r._tel)n+=15;if(/respond|convers|interess/.test(norm(r.status||'')))n+=10;return Math.max(0,Math.min(100,Math.round(n)))}
function nowAbrir(){abrir(`<h2>Importar do Assistente Now</h2><p class="sm mu">Na extensão: <b>Configurar o Assistente Now → Exportar leads (planilha .csv)</b>. Depois escolha o arquivo aqui. O CRM pega o WhatsApp da bio, dá uma nota de potencial (0–100) e você escolhe quem vai pro funil e pra uma lista de disparo.</p>
  <label>Planilha .csv<input type="file" id="nowArq" accept=".csv,text/csv"></label><div class="ft"><button class="btn g" data-act="fechar">Cancelar</button></div>`)}
function nowTabela(){const L=ag.now||[];const sel=L.filter(x=>x._sel).length,comTel=L.filter(x=>x._sel&&x._tel).length;
  abrir(`<h2>Leads do Instagram (${L.length})</h2><p class="sm mu">${L.filter(x=>x._tel).length} com WhatsApp na bio · já marcados os de nota ≥ 60. Quem já está no CRM ficou de fora.</p>
  <div class="bar" style="margin-bottom:6px"><button class="btn g s" data-act="now-todos">Marcar todos</button><button class="btn g s" data-act="now-nenhum">Desmarcar</button><button class="btn g s" data-act="now-tel">Só com WhatsApp</button></div>
  <div style="max-height:48vh;overflow:auto;border:1px solid var(--ln);border-radius:10px">${L.map((x,i)=>`<label class="nowl"><input type="checkbox" data-now="${i}"${x._sel?' checked':''}><span class="nown"><b>${esc(x.nome||x.usuario)}</b> <a href="https://www.instagram.com/${esc(x.usuario)}/" target="_blank" rel="noopener">@${esc(x.usuario)}</a><small>${esc([x.categoria,x.seguidores?x.seguidores+' seguidores':'',x._tel||'sem WhatsApp na bio'].filter(Boolean).join(' · '))}</small></span><span class="nows ${x._nota>=70?'ok':x._nota>=50?'':'mu'}">${x._nota}</span></label>`).join('')}</div>
  <label style="margin-top:10px;flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="nowLista" style="width:auto;min-height:0" checked> Criar lista de disparo no WhatsApp com os marcados que têm número (${comTel})</label>
  <div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" data-act="now-ok">Importar ${sel} lead(s)</button></div>`)}
document.addEventListener('change',async e=>{
  if(e.target.id==='nowArq'){const f=e.target.files[0];if(!f)return;const R=csvLer(await f.text()).filter(r=>r.usuario||r.nome);
    const ja=new Set(),semTel={};S.clientes.forEach(c=>{const ig=norm(c.instagram||'').replace('@','');if(ig&&!String(c.telefone||'').replace(/\D/g,''))semTel[ig]=c;else ja.add(ig);const t=String(c.telefone||'').replace(/\D/g,'');if(t)ja.add(t.slice(-8))});wa.chats.forEach(c=>ja.add(String(c.chatId||'').replace(/\D/g,'').slice(-8)));ag.fila.forEach(f=>ja.add(String(f.telefone||'').replace(/\D/g,'').slice(-8)));
    const vistos=new Set();ag.now=R.map(r=>{const u=String(r.usuario||'').replace(/^@/,'').trim();const tel=nowTel(r.bio+' '+r.anotacao);const ex=semTel[norm(u)];return {...r,usuario:u,_tel:tel,_ex:ex&&tel?ex:null}}).filter(r=>{const k=r.usuario.toLowerCase();if(semTel[norm(k)]&&!r._ex)return false;if(!k||vistos.has(k)||ja.has(norm(k))||(r._tel&&ja.has(r._tel.replace(/\D/g,'').slice(-8))))return false;vistos.add(k);return true})
      .map(r=>({...r,_nota:nowNota(r)})).sort((a,b)=>b._nota-a._nota).map(r=>({...r,_sel:r._nota>=60}));
    if(!ag.now.length){toast('Nenhum lead novo na planilha (ou todos já estão no CRM).');return}nowTabela()}
  if(e.target.dataset.now!=null){const x=ag.now[+e.target.dataset.now];if(x)x._sel=e.target.checked}
});
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='ag-now')nowAbrir();
  if(a==='now-todos'||a==='now-nenhum'||a==='now-tel'){(ag.now||[]).forEach(x=>x._sel=a==='now-todos'?true:a==='now-tel'?!!x._tel:false);nowTabela()}
  if(a==='now-ok'){const L=(ag.now||[]).filter(x=>x._sel);if(!L.length){toast('Marque pelo menos um lead.');return}const criarLista=$('#nowLista')?.checked;el.disabled=true;el.textContent='Importando…';
    try{const hoje=new Date().toISOString();let nc=0;const comTel=[];
      for(const x of L){if(x._ex){const c=x._ex;await sbSet('clientes',c.id,{...c,telefone:x._tel});nc++;comTel.push({...x,clienteId:c.id});continue}const id='c_'+uid();await sbSet('clientes',id,{nome:x.nome||'@'+x.usuario,empresa:x.nome||'',instagram:'@'+x.usuario,telefone:x._tel||'',etapa:'lead',origem:'Instagram (Assistente Now)',tags:['instagram',x.categoria].filter(Boolean).join(', '),obs:[x.bio&&'Bio: '+String(x.bio).slice(0,280),x.seguidores&&x.seguidores+' seguidores',x.anotacao].filter(Boolean).join('\n'),potencial:x._nota,criado:hoje});nc++;if(x._tel)comTel.push({...x,clienteId:id})}
      let nl=0;if(criarLista&&comTel.length){const lid='l_'+uid();const nm=s=>String(s||'').replace(/\s*[|·•-].*$/,'').trim().slice(0,40);
        for(let i=0;i<comTel.length;i++){const x=comTel[i];const n=nm(x.nome)||'@'+x.usuario;
          const p1=[`Oi, ${n}! Tudo bem? Aqui é o Kauan, da Criar Araújo 👋`,`Oi! É da ${n}? Aqui é o Kauan, da Criar Araújo 😊`,`E aí, ${n}! Tudo certo? Kauan aqui, da Criar Araújo`][i%3];
          const p2=[`Vi o perfil de vocês no Instagram (@${x.usuario}) e curti muito o trabalho`,`Cheguei em vocês pelo Instagram (@${x.usuario}) e achei o perfil bem bacana`][i%2];
          const p3=['Tô com umas ideias de vídeo e anúncio que combinam com vocês. Posso te mandar?','Fiquei com uma ideia de conteúdo pra vocês. Quer que eu te mostre rapidinho?','Montei umas propostas sob medida pra quem é daqui da região. Posso te mandar uma?'][i%3];
          await sbSet('ag_fila','f_'+uid(),{listaId:lid,ordem:i,nome:n,telefone:x._tel,nicho:x.categoria||'',clienteId:x.clienteId,obs:'Instagram @'+x.usuario+(x.bio?' · '+String(x.bio).slice(0,200):''),partes:[p1,p2,p3],status:'pronto',criado:hoje});nl++}
        await sbSet('ag_listas',lid,{nome:'Instagram – '+new Date().toLocaleDateString('pt-BR'),ativo:false,imagem:'',contexto:'Leads encontrados no Instagram pelo Assistente Now; a abordagem cita o perfil do Instagram deles.',semana:{ini:'09:00',fim:'18:00',max:20},fds:{ini:'08:00',fim:'12:00',max:15},criado:hoje})}
      fechar();ag.now=null;await agCarregar();ag.aba='listas';render();toast(`${nc} lead(s) no funil${nl?` · lista criada com ${nl} contato(s) — está PAUSADA: revise e toque em Retomar para começar`:''}.`)}
    catch(err){toast('Erro: '+(err.message||err));el.disabled=false}}
});
