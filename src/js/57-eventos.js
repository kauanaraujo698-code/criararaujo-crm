/* ================= eventos ================= */
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,id=el.dataset.id;
  if(a==='tm'){e.stopPropagation();const t=trab(id);if(!t)return;if(t.timerIni)salvarB('trabalhos',{...t,tempo:Math.round(tmSeg(t)),timerIni:''});else{const o=S.trabalhos.find(x=>x.timerIni&&x.id!==id);if(o)await salvarB('trabalhos',{...o,tempo:Math.round(tmSeg(o)),timerIni:''});salvarB('trabalhos',{...t,timerIni:new Date().toISOString()})}}
  if(a==='nova-desp')form('despesa',null,{data:hoje(),categoria:'Ferramentas e assinaturas'});
  if(a==='edit-desp')form('despesa',S.despesas.find(d=>d.id===id));
  if(a==='del-desp'){const d=S.despesas.find(x=>x.id===id);if(d&&d.recorrente==='mensal'&&lcMes>(d.data||'').slice(0,7)){salvar('despesas',{...d,fimMes:addMes(lcMes,-1)});toast('Despesa recorrente encerrada a partir deste mês.')}else confirmar('Excluir esta despesa?',()=>remover('despesas',id))}
  if(a==='pt-login'){const c=cli(id);if(!c)return;const sug=(c.portalLogin||String(c.email||'').toLowerCase()||String(c.empresa||c.nome||'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'').slice(0,30));
    const al='abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';const rnd=crypto.getRandomValues(new Uint8Array(10));const sen=[...rnd].map(x=>al[x%al.length]).join('');
    abrir(`<h2>Login do portal – ${esc(c.nome)}</h2><p class="sm mu">O cliente entra em <b>${esc(urlPub('portal.html'))}</b> com estes dados e pode trocar a senha depois.</p>
     <label class="sm mu">Usuário (e-mail ou nome sem espaço)</label><input id="ptU" value="${esc(sug)}" autocomplete="off">
     <label class="sm mu" style="display:block;margin-top:10px">Senha (mínimo 6 caracteres)</label><input id="ptS" value="${esc(sen)}" autocomplete="off">
     <p class="sm mu" style="margin-top:8px">A senha não fica salva no CRM: só uma versão embaralhada dela. Anote ou mande agora para o cliente.</p>
     <div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn g" data-act="pt-login-ok" data-id="${esc(id)}" data-env="0">Só salvar</button><button class="btn" data-act="pt-login-ok" data-id="${esc(id)}" data-env="1">Salvar e mandar no WhatsApp</button></div>`)}
  if(a==='pt-login-ok'){const c=cli(id);const u=($('#ptU')||{}).value||'',p=($('#ptS')||{}).value||'';if(!c)return;el.disabled=true;
    try{const {data:{session}}=await sb.auth.getSession();if(!session)throw new Error('Entre na sua conta do CRM.');
      const r=await fetch('https://aacqnlqoodsqnoitoesn.supabase.co/functions/v1/publico',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({acao:'portalDefinirSenha',cid:id,login:u,senha:p})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Erro '+r.status);
      if(el.dataset.env==='1')await mandarPartes(id,[`Oi ${pNome(c.responsavel||c.nome)}! 😊 Seu acesso ao portal da Criar Araújo, onde você acompanha o que está em produção, o que já foi entregue e os pagamentos:`,`🔗 ${urlPub('portal.html')}\n👤 Usuário: ${j.login}\n🔑 Senha: ${p}`,'Depois de entrar, você pode trocar a senha por uma sua.']);
      fechar();toast(el.dataset.env==='1'?'Login criado e enviado no WhatsApp.':'Login do portal salvo.')}catch(x){toast('Não consegui salvar: '+(x.message||x));el.disabled=false}}
  if(a==='pt-copy')cpTxt(await linkPortal(cli(id)),'Link do portal copiado.');
  if(a==='pt-abrir'){const w=window.open('about:blank','_blank');const l=await linkPortal(cli(id));if(w)w.location.href=l;else location.href=l}
  if(a==='pt-env'){const c=cli(id),l=await linkPortal(c);const txt=`Oi ${pNome(c.responsavel||c.nome)}! 😊\n\nCriei uma página só sua pra acompanhar tudo do nosso trabalho: andamento, posts pra aprovar, arquivos e pagamentos.\n\n${l}`;try{await mandarPartes(id,txt.split(/\n\n/));toast('Link do portal enviado.')}catch(x){cpTxt(txt,'Sem WhatsApp do cliente: mensagem copiada.')}}
  if(a==='av-copy')cpTxt(await linkAval(cli(id)),'Link de avaliação copiado.');
  if(a==='av-env')pedirAval(id);
  if(a==='nps-salvar'){const g=$('#gReview').value.trim();if(g&&!/^https:\/\//i.test(g)){toast('O link do Google precisa começar com https://');return}await salvarConfig({reciboAuto:!!($('#reciboAuto')||{}).checked,npsAuto:$('#npsAuto').checked,googleReview:g,msgNps:$('#msgNps').value});toast('Avaliação salva.')}
  if(a==='lq-abrir'){location.hash='whatsapp';wa.atual=id;wa.msgs=[];await waMsgs();render();const c=$('#waMsgs');if(c)c.scrollTop=c.scrollHeight}
  if(a==='mn-nicho'){mnNicho=el.dataset.k;render()}
  if(a==='mn-copy')cpTxt($('#mn_'+el.dataset.k).value,'Copiado.');
  if(a==='mn-salvar'||a==='mn-pad'){const M={...(S.config.modelos||{})};if(a==='mn-pad')delete M[mnNicho];else M[mnNicho]={pros:$('#mn_pros').value,fu:$('#mn_fu').value,prop:$('#mn_prop').value,brief:$('#mn_brief').value};await salvarConfig({modelos:M});render();toast(a==='mn-pad'?'Modelo padrão restaurado.':'Modelos salvos.')}
  if(a==='mn-brief'){const f=formBrief(),novas=$('#mn_brief').value.split('\n').map(x=>x.trim()).filter(Boolean).filter(q=>!f.perguntas.some(p=>p.q===q));if(!novas.length){toast('Essas perguntas já estão no briefing.');return}await salvarConfig({briefingForm:{...f,perguntas:[...f.perguntas,...novas.map(q=>({q}))]}});toast(novas.length+' pergunta(s) adicionada(s) ao briefing.')}
});
document.addEventListener('change',async e=>{const el=e.target;const k=el.dataset&&el.dataset.chg;if(!k)return;
  if(k==='lc-mes'){lcMes=el.value;render()}
  if(k==='pt-arq'){const c=cli(el.dataset.id);if(c)salvar('clientes',{...c,portalArq:el.checked})}});
const addMes=(m,n)=>{const d=new Date(m+'-01T12:00');d.setMonth(d.getMonth()+n);return d.toISOString().slice(0,7)};
function depoisHd(h,ins){const i=h.indexOf('<div class="hd">');if(i<0)return ins+h;let d=0,re=/<div\b|<\/div>/g;re.lastIndex=i;let m;while((m=re.exec(h))){d+=m[0]==='</div>'?-1:1;if(!d)return h.slice(0,re.lastIndex)+ins+h.slice(re.lastIndex)}return h+ins}
const ajR=ajustesRotina;ajustesRotina=()=>ajR()+ajustesNovos();
