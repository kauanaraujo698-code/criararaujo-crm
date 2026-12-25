/* ===== Colunas do funil de vendas (adicionar, renomear, reordenar, remover) ===== */
let fnEd=null;
function fnModal(){if(!fnEd)fnEd=ETAPAS.map(x=>x.slice());
  abrir(`<h2>Colunas do funil</h2><p class="sm mu" style="margin-top:-6px">Renomeie, reordene, adicione ou remova etapas. Leads de uma coluna removida vão para a primeira coluna. As etapas marcadas com 🔒 são usadas pelo sistema (novo lead, cliente fechado e perdido): dá para renomear e mover, mas não remover.</p>
  <div id="fnL">${fnEd.map(([k,l],i)=>{const n=S.clientes.filter(c=>etapaDe(c)===k).length;return `<div class="bar" style="margin-bottom:6px;flex-wrap:nowrap"><input data-fnn="${i}" value="${esc(l)}" style="flex:1" maxlength="40"><span class="sm mu" style="min-width:52px;text-align:right">${n} lead${n===1?'':'s'}</span><button class="ic" data-act="fn-up" data-i="${i}" aria-label="Subir" ${i?'':'disabled'}>↑</button><button class="ic" data-act="fn-dn" data-i="${i}" aria-label="Descer" ${i<fnEd.length-1?'':'disabled'}>↓</button>${ETAPAS_FIXAS.has(k)?`<span class="ic" title="Usada pelo sistema" style="display:inline-grid;place-items:center">🔒</span>`:`<button class="ic" data-act="fn-rm" data-i="${i}" aria-label="Remover etapa">✕</button>`}</div>`}).join('')}</div>
  <div class="bar" style="margin-top:8px;flex-wrap:nowrap"><input id="fnNova" placeholder="Nova etapa (ex.: Reunião marcada)" style="flex:1" maxlength="40"><button class="btn g" data-act="fn-add">+ Adicionar</button></div>
  <div class="ft"><button class="btn g" data-act="fn-pad">Restaurar padrão</button><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" data-act="fn-salvar">Salvar</button></div>`)}
const fnLer=()=>document.querySelectorAll('[data-fnn]').forEach(x=>{const v=x.value.trim();if(v)fnEd[+x.dataset.fnn][1]=v});
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,i=+el.dataset.i;
  if(a==='fn-cols'){fnEd=null;fnModal();return}
  if(!/^fn-/.test(a)||!fnEd)return;fnLer();
  if(a==='fn-up'&&i>0){[fnEd[i-1],fnEd[i]]=[fnEd[i],fnEd[i-1]];fnModal()}
  if(a==='fn-dn'&&i<fnEd.length-1){[fnEd[i+1],fnEd[i]]=[fnEd[i],fnEd[i+1]];fnModal()}
  if(a==='fn-rm'&&!ETAPAS_FIXAS.has(fnEd[i][0])){const n=S.clientes.filter(c=>etapaDe(c)===fnEd[i][0]).length;fnEd.splice(i,1);fnModal();if(n)toast(n+' lead(s) irão para "'+fnEd[0][1]+'" ao salvar.')}
  if(a==='fn-add'){const v=$('#fnNova').value.trim();if(!v){$('#fnNova').focus();return}if(fnEd.some(x=>x[1].toLowerCase()===v.toLowerCase())){toast('Já existe uma etapa com esse nome.');return}if(fnEd.length>=12){toast('Máximo de 12 etapas.');return}fnEd.push(['e'+Date.now().toString(36),v]);fnModal();setTimeout(()=>$('#fnNova')?.focus(),0)}
  if(a==='fn-pad'){fnEd=ETAPAS_PAD.map(x=>x.slice());fnModal()}
  if(a==='fn-salvar'){for(const k of ETAPAS_FIXAS)if(!fnEd.some(x=>x[0]===k))fnEd.push(ETAPAS_PAD.find(x=>x[0]===k).slice());
    const ks=new Set(fnEd.map(x=>x[0]));const mover=S.clientes.filter(c=>c.etapa&&!ks.has(c.etapa));
    for(const c of mover)await salvar('clientes',{...c,etapa:fnEd[0][0]});
    await salvarConfig({etapas:fnEd});fnEd=null;fechar();render();toast('Etapas do funil salvas.'+(mover.length?' '+mover.length+' lead(s) movido(s).':''))}
});
document.addEventListener('keydown',e=>{if(e.target.id==='fnNova'&&e.key==='Enter'){e.preventDefault();document.querySelector('[data-act=fn-add]')?.click()}});
