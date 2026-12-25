/* ================= Tarefas do dia ================= */
let tarDia='';
function blocoTarefas(){const h=hoje(),d=tarDia||h;
  const L=S.tarefas.filter(t=>t.data===d).sort((a,b)=>(a.feita-b.feita)||String(a.hora||'99').localeCompare(String(b.hora||'99')));
  const atr=d===h?S.tarefas.filter(t=>!t.feita&&t.data&&t.data<h).sort((a,b)=>a.data.localeCompare(b.data)):[];
  const feitas=L.filter(t=>t.feita).length;
  const item=(t,velha)=>`<div class="tar${t.feita?' ok':''}"><button class="tchk" data-act="tar-ok" data-id="${esc(t.id)}" aria-label="${t.feita?'Desmarcar':'Concluir'}">${t.feita?'✓':''}</button><div class="tt"><b>${esc(t.titulo)}</b><small>${t.hora?esc(t.hora):''}${velha?(t.hora?' · ':'')+'ficou de '+esc(fd(t.data)):''}${t.origem==='WhatsApp'?(t.hora||velha?' · ':'')+'via WhatsApp':''}</small></div>${t.feita?'':`<button class="btn g s" data-act="tar-amanha" data-id="${esc(t.id)}" title="Passar para amanhã">Amanhã</button>`}<button class="ic" data-act="tar-del" data-id="${esc(t.id)}" aria-label="Excluir">✕</button></div>`;
  return `<div class="pn tars"><div class="tarh"><h3>📋 Tarefas ${d===h?'de hoje':'de '+esc(fd(d))}</h3><span class="mu sm">${feitas}/${L.length} feitas</span><div class="bar" style="margin-left:auto"><button class="btn g s" data-act="tar-dia" data-k="-1">‹</button><button class="btn g s" data-act="tar-dia" data-k="0">Hoje</button><button class="btn g s" data-act="tar-dia" data-k="1">›</button></div></div>
  ${L.length?`<div class="tbar"><i style="width:${L.length?Math.round(feitas/L.length*100):0}%"></i></div>`:''}
  <form class="tadd" data-act="tar-form"><input id="tarNova" placeholder="Nova tarefa… (ex.: ligar pro Lauro)" autocomplete="off"><input id="tarHora" type="time" title="Horário (opcional)"><button class="btn" data-act="tar-add">Adicionar</button></form>
  ${L.map(t=>item(t)).join('')||'<p class="mu sm" style="margin:6px 0">Nada para este dia. Mande pelo WhatsApp: “hoje: editar vídeo do Jorge, ligar pro Lauro 15h”.</p>'}
  ${atr.length?`<p class="sm" style="margin:12px 0 4px;color:var(--bad)">Ficaram de dias anteriores</p>${atr.map(t=>item(t,1)).join('')}`:''}</div>`}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el||!el.dataset.act.startsWith('tar-'))return;const a=el.dataset.act,id=el.dataset.id,t=S.tarefas.find(x=>x.id===id);
  if(a==='tar-add'){e.preventDefault();const ti=$('#tarNova').value.trim();if(!ti){$('#tarNova').focus();return}await salvar('tarefas',{id:uid(),titulo:ti,data:tarDia||hoje(),hora:$('#tarHora').value||'',feita:false,origem:'CRM',criado:new Date().toISOString()});const n=$('#tarNova');if(n){n.value='';n.focus()}}
  if(a==='tar-ok'&&t)salvar('tarefas',{...t,feita:!t.feita,feitaEm:t.feita?'':new Date().toISOString()});
  if(a==='tar-amanha'&&t)salvar('tarefas',{...t,data:addDias(1)});
  if(a==='tar-del'&&t)remover('tarefas',id);
  if(a==='tar-dia'){const k=+el.dataset.k;tarDia=k?(()=>{const d=new Date((tarDia||hoje())+'T12:00');d.setDate(d.getDate()+k);return d.toISOString().slice(0,10)})():'';render()}
});
document.addEventListener('submit',e=>{if(e.target.matches('.tadd')){e.preventDefault();document.querySelector('[data-act=tar-add]').click()}});
