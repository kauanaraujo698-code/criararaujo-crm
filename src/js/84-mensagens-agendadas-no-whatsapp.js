/* ===== Mensagens agendadas no WhatsApp ===== */
var WAG={L:[],ok:false};
async function waAgCarregar(){try{const {data}=await sb.from('registros').select('id,data').eq('col','wa_agendadas').eq('data->>status','pendente');WAG.L=(data||[]).map(r=>({id:r.id,...r.data}));WAG.ok=true}catch(e){}}
function waAgHTML(){if(!WAG.ok){WAG.ok=true;waAgCarregar().then(()=>{if(rota()==='whatsapp')render()})}
  const L=WAG.L.filter(x=>x.chatId===wa.atual).sort((a,b)=>a.quando.localeCompare(b.quando));if(!L.length)return '';
  return `<div class="wagl">${L.map(x=>`<div class="wag"><span>⏰ ${esc(new Date(x.quando).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))}</span><span class="wagt">${esc(String(x.texto).slice(0,90))}</span><button type="button" class="ic" data-act="wa-ag-x" data-id="${esc(x.id)}" title="Cancelar">✕</button></div>`).join('')}</div>`}
function waAgForm(){if(!wa.atual)return;const t=$('#waForm textarea,#waForm input[type=text]');const d=new Date(Date.now()+864e5);d.setHours(9,0,0,0);const v=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);
  abrir(`<h2>Agendar mensagem</h2><p class="sm mu" style="margin-top:-6px">Para ${esc(waNome(wa.chats.find(c=>c.chatId===wa.atual)||{}))}. Sai sozinha no horário, mesmo com o CRM fechado.</p>
  <label>Quando<input type="datetime-local" id="agQ" value="${v}"></label><label class="full">Mensagem (linha em branco = mensagens separadas)<textarea id="agT" style="min-height:120px">${esc(t?t.value:'')}</textarea></label>
  <div class="bar" style="margin-top:6px">${[['Amanhã 9h',1,9],['Amanhã 14h',1,14],['Segunda 9h','seg',9]].map(([l,dd,h])=>`<button type="button" class="btn g s" data-act="ag-rap" data-d="${dd}" data-h="${h}">${l}</button>`).join('')}</div>
  <div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" data-act="ag-ok">Agendar</button></div>`)}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='wa-ag')waAgForm();
  if(a==='ag-rap'){const d=new Date();if(el.dataset.d==='seg'){d.setDate(d.getDate()+((8-d.getDay())%7||7))}else d.setDate(d.getDate()+(+el.dataset.d));d.setHours(+el.dataset.h,0,0,0);$('#agQ').value=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)}
  if(a==='ag-ok'){const q=$('#agQ').value,t=$('#agT').value.trim();if(!q||!t){toast('Escolha o horário e escreva a mensagem.');return}const quando=new Date(q);if(quando<new Date(Date.now()+6e4)){toast('Escolha um horário no futuro.');return}
    const id='ag_'+uid();const o={chatId:wa.atual,texto:t,quando:quando.toISOString(),status:'pendente',criado:new Date().toISOString()};try{await sbSet('wa_agendadas',id,o);WAG.L.push({id,...o});const f=$('#waForm textarea,#waForm input[type=text]');if(f)f.value='';fechar();toast('Mensagem agendada para '+quando.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+'.');render()}catch(err){toast('Erro: '+(err.message||err))}}
  if(a==='wa-ag-x'){const x=WAG.L.find(y=>y.id===el.dataset.id);if(!x||!confirm('Cancelar esta mensagem agendada?'))return;const {id,...d}=x;await sbSet('wa_agendadas',id,{...d,status:'cancelada'});WAG.L=WAG.L.filter(y=>y.id!==id);render()}});
}