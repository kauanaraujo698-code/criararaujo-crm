/* ===== Listas de disparo (agente) ===== */
function csvLer(t){const R=[];let r=[],c='',q=false;t=String(t).replace(/^\uFEFF/,'');for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}else if(ch==='"')q=true;else if(ch===','||ch===';'){r.push(c);c=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;r.push(c);c='';if(r.some(x=>x.trim()))R.push(r);r=[]}else c+=ch}r.push(c);if(r.some(x=>x.trim()))R.push(r);if(!R.length)return[];const h=R[0].map(x=>x.trim().toLowerCase());return R.slice(1).map(l=>Object.fromEntries(h.map((k,i)=>[k,(l[i]||'').trim()])))}
function emPartes(t){t=String(t||'').trim();if(!t)return[];if(/\n\s*\n/.test(t))return t.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean).slice(0,3);
  const fr=t.split(/(?<=[.!?])\s+/).filter(Boolean);if(fr.length<=3)return fr;const tot=t.length,alvo=tot/3,P=[];let cur='';for(const f of fr){if(cur&&(cur.length+f.length>alvo*1.15)&&P.length<2){P.push(cur.trim());cur=''}cur+=(cur?' ':'')+f}if(cur)P.push(cur.trim());return P.slice(0,3)}
function agListasHTML(){const L=ag.listas||[];const hj=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
  return `<div class="pn" style="margin-top:14px"><div class="hd" style="margin-bottom:6px"><div><h3 style="margin:0">Listas de disparo</h3><p class="sm mu" style="margin:2px 0 0">1) <b>+ Nova lista</b> → importe a planilha, a imagem e defina horários e mensagens por dia. 2) Ela roda sozinha. 3) Quem responder cai em <b>Conversas</b>.</p></div><div class="bar"><button class="btn g s" data-act="ag-now">📥 Importar Assistente Now</button><button class="btn s" data-act="ag-lnova">+ Nova lista</button></div></div>
  ${L.length?L.map(l=>{const it=ag.fila.filter(f=>f.listaId===l.id),env=it.filter(f=>f.status==='enviado').length,pend=it.filter(f=>f.status==='pronto').length,err=it.filter(f=>f.status==='erro').length;const e=ag.lest[l.id]||{};const hoje=e.dia===hj?(e.enviados||0):0;const fds=[0,6].includes(new Date().getDay());const jan=fds?l.fds:l.semana;const prox=l.ativo&&e.proximo&&e.dia===hj&&new Date(e.proximo)>new Date()?new Date(e.proximo).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';const pct=it.length?Math.round(env/it.length*100):0;
    return `<div class="agl"><div class="agl-t">${l.imagem?`<img src="${esc(l.imagem)}" alt="">`:''}<div style="flex:1;min-width:0"><b>${esc(l.nome)}</b> <span class="tag ${l.ativo?'ok':''}">${l.concluida?'Concluída':l.ativo?'Ativa':'Pausada'}</span>
      <div class="sm mu">${env} de ${it.length} enviados · ${pend} na fila${err?` · ${err} sem WhatsApp/erro`:''}</div>
      <div class="agbar"><i style="width:${pct}%"></i></div>
      <div class="sm" style="margin-top:4px">Hoje: <b>${hoje}/${jan&&jan.max||0}</b>${prox?` · próximo envio ~${esc(prox)}`:''} · <span class="mu">Seg–sex ${esc(l.semana?.ini||'—')}–${esc(l.semana?.fim||'')} (${l.semana?.max||0}/dia) · Sáb/dom ${l.fds&&l.fds.max?esc(l.fds.ini)+'–'+esc(l.fds.fim)+' ('+l.fds.max+'/dia)':'não envia'}</span></div></div></div>
      ${l.ab&&l.ab.ativo?agAbResumo(l,it):''}
      <div class="bar" style="margin-top:8px"><button class="btn g s" data-act="ag-lver" data-id="${esc(l.id)}">${ag.lAbre===l.id?'Ocultar contatos':'Ver contatos'}</button><button class="btn g s" data-act="ag-ledit" data-id="${esc(l.id)}">⚙ Definições</button><button class="btn ${l.ativo?'g':''} s" data-act="ag-lonoff" data-id="${esc(l.id)}">${l.ativo?'Pausar':'Retomar'}</button><button class="btn g s" data-act="ag-ldel" data-id="${esc(l.id)}">Excluir</button></div>
      ${ag.lAbre===l.id?agLContatos(it):''}</div>`}).join(''):'<p class="mu sm">Nenhuma lista ainda. Importe uma planilha (CSV) com nome, telefone e a mensagem.</p>'}</div>`}
function agLForm(l){l=l||{};const s=l.semana||{ini:'09:00',fim:'18:00',max:20},f=l.fds||{ini:'08:00',fim:'12:00',max:15};
  abrir(`<h2>${l.id?'Editar lista':'Nova lista de disparo'}</h2><form id="agLF" class="fm">
  <label class="full">Nome da lista*<input name="nome" value="${esc(l.nome||'')}" placeholder="Ex.: Centro de Campinas – fim de ano" required></label>
  ${l.id?'':`<label class="full">Planilha CSV* (colunas: nome, telefone, nicho e texto ou parte1/parte2/parte3)<input type="file" name="csv" accept=".csv,text/csv"></label>`}
  <label class="full">Imagem enviada junto (URL pública, opcional)<input name="imagem" value="${esc(l.imagem||'')}" placeholder="https://…/panfleto.png"></label>
  <label class="full">Contexto da campanha para o agente (o que o lead recebeu)<textarea name="contexto" style="min-height:70px">${esc(l.contexto||'')}</textarea></label>
  <label>Seg–sex: início<input name="sIni" type="time" value="${esc(s.ini)}"></label><label>Seg–sex: fim<input name="sFim" type="time" value="${esc(s.fim)}"></label><label>Seg–sex: mensagens/dia<input name="sMax" type="number" min="0" max="40" value="${esc(s.max)}"></label>
  <label>Sáb/dom: início<input name="fIni" type="time" value="${esc(f.ini)}"></label><label>Sáb/dom: fim<input name="fFim" type="time" value="${esc(f.fim)}"></label><label>Sáb/dom: mensagens/dia (0 = não envia)<input name="fMax" type="number" min="0" max="40" value="${esc(f.max)}"></label>
  <div class="full abf"><label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="abOn" style="width:auto;min-height:0"${l.ab&&l.ab.ativo?' checked':''}> <b>Teste A/B de mensagens</b> <span class="sm mu">(metade recebe a A, metade a B — e o CRM mede qual traz mais respostas)</span></label>
   <div class="abx"${l.ab&&l.ab.ativo?'':' hidden'}><p class="sm mu" style="margin:2px 0 6px">Use <b>{nome}</b> para o nome do negócio. Um parágrafo = troca só a 1ª mensagem. Separe por linha em branco para trocar a sequência toda (até 3 mensagens).</p>
   <label class="full">Mensagem A<textarea name="abA" style="min-height:80px" placeholder="Oi, {nome}! Tudo bem? Aqui é o Kauan, da Criar Araújo 👋">${esc(l.ab?.a||'')}</textarea></label>
   <label class="full">Mensagem B<textarea name="abB" style="min-height:80px" placeholder="Oi! É da {nome}? Kauan aqui, da Criar Araújo 😊">${esc(l.ab?.b||'')}</textarea></label>
   <label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="abAuto" style="width:auto;min-height:0"${!l.ab||l.ab.auto!==false?' checked':''}> Escolher a vencedora sozinho depois de <input name="abMin" type="number" min="5" max="100" value="${esc(l.ab?.min||15)}" style="width:70px"> envios de cada</label>
   ${l.ab&&l.ab.vencedora?`<p class="sm">🏆 Vencedora atual: <b>${esc(l.ab.vencedora)}</b> (todo o resto da lista recebe ela) · <a href="#" data-act="ag-abreset" data-id="${esc(l.id)}">recomeçar teste</a></p>`:''}</div></div>
  </form><p class="sm mu">Os envios são espalhados ao longo do horário (com variação aleatória) para parecer natural e proteger o número. Telefones fixos sem WhatsApp são pulados sozinhos.</p>
  <div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" data-act="ag-lsalvar" data-id="${esc(l.id||'')}">${l.id?'Salvar':'Importar e iniciar'}</button></div>`)}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,id=el.dataset.id;if(!a.startsWith('ag-l'))return;
  try{
  if(a==='ag-lnova')agLForm();
  if(a==='ag-ledit')agLForm(ag.listas.find(x=>x.id===id));
  if(a==='ag-lver'){ag.lAbre=ag.lAbre===id?'':id;render()}
  if(a==='ag-lonoff'){const l=ag.listas.find(x=>x.id===id);const {id:_,_c,...d}=l;await sbSet('ag_listas',id,{...d,ativo:!l.ativo,concluida:''});await agCarregar();toast(l.ativo?'Lista pausada.':'Lista retomada.')}
  if(a==='ag-ldel'){if(!confirm('Excluir a lista e os contatos que ainda não foram chamados? (as conversas já iniciadas continuam)'))return;for(const f of ag.fila.filter(x=>x.listaId===id&&x.status!=='enviado'))await agApagar('ag_fila',f.id);await agApagar('ag_listas',id);await agCarregar();toast('Lista excluída.')}
  if(a==='ag-lsalvar'){const F=$('#agLF');const g=n=>F.querySelector(`[name=${n}]`)?.value.trim()||'';const nome=g('nome');if(!nome){toast('Dê um nome para a lista.');return}
    const im=g('imagem');if(im&&!/^https:\/\//i.test(im)){toast('A imagem precisa ser um link https://');return}
    const base={nome,imagem:im,contexto:g('contexto'),semana:{ini:g('sIni')||'09:00',fim:g('sFim')||'18:00',max:Math.max(0,Math.min(40,+g('sMax')||0))},fds:{ini:g('fIni')||'08:00',fim:g('fFim')||'12:00',max:Math.max(0,Math.min(40,+g('fMax')||0))}};
    const abOn=F.querySelector('[name=abOn]')?.checked;if(abOn&&(!g('abA')||!g('abB'))){toast('Preencha as mensagens A e B (ou desligue o teste A/B).');return}
    const abAnt=id?(ag.listas.find(x=>x.id===id)||{}).ab||{}:{};base.ab={...abAnt,ativo:!!abOn,a:g('abA'),b:g('abB'),auto:!!F.querySelector('[name=abAuto]')?.checked,min:Math.max(5,Math.min(100,+g('abMin')||15))};if(abAnt.a!==base.ab.a||abAnt.b!==base.ab.b){delete base.ab.vencedora}
    if(id){const l=ag.listas.find(x=>x.id===id);const {id:_,_c,...d}=l;await sbSet('ag_listas',id,{...d,...base});fechar();await agCarregar();toast('Lista salva.');return}
    const arq=F.querySelector('[name=csv]').files[0];if(!arq){toast('Escolha a planilha CSV.');return}
    const linhas=csvLer(await arq.text());const vistos=new Set(wa.chats.map(c=>String(c.chatId||'').replace(/\D/g,'').slice(-8)));ag.fila.forEach(f=>vistos.add(String(f.telefone||'').replace(/\D/g,'').slice(-8)));
    const lid='l_'+uid();let n=0,pul=0;el.disabled=true;el.textContent='Importando…';
    for(const r of linhas){const tel=String(r.telefone||r.whatsapp||r.celular||'').replace(/\D/g,'');const k=tel.slice(-8);const nm=r.nome||r.empresa||'';
      const partes=[r.parte1,r.parte2,r.parte3].filter(Boolean).length?[r.parte1,r.parte2,r.parte3].filter(Boolean):emPartes(r.texto||r.mensagem||'');
      if(tel.length<10||!nm||!partes.length||vistos.has(k)){pul++;continue}vistos.add(k);
      await sbSet('ag_fila','f_'+uid(),{listaId:lid,ordem:n++,nome:nm,telefone:'+'+(tel.startsWith('55')?tel:'55'+tel),nicho:r.nicho||'',endereco:r.endereco||'',obs:r.obs||'',partes,status:'pronto',criado:new Date().toISOString()})}
    await sbSet('ag_listas',lid,{...base,ativo:true,criado:new Date().toISOString()});fechar();await agCarregar();toast(`${n} contatos importados${pul?` (${pul} sem telefone, repetidos ou já chamados ficaram de fora)`:''}. O disparo começa no próximo horário.`)}
  }catch(err){toast('Erro: '+(err.message||err))}
});
