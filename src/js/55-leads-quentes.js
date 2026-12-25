/* ================= Leads quentes ================= */
const QUENTE_RX=/(quanto|valor|pre[çc]o|or[çc]amento|proposta|interess|fechar|fechamos|contrat|pix|como funciona|pacote|plano|quando (come[çc]a|pode))/i;
function scoreChat(c){const cc=c.clienteId&&cli(c.clienteId);if(cc&&(cc.etapa==='fechado'||cc.etapa==='perdido'))return 0;
  let s=0;const d=haDias(c.ultimaEm||0);if(c.ultimaDe==='contato')s+=40;if(c.naoLidas)s+=15;if(QUENTE_RX.test(c.ultima||''))s+=30;
  s+=d<1?20:d<3?10:d>14?-25:0;if(cc&&(cc.etapa==='proposta'||cc.etapa==='negociacao'))s+=15;if(cc&&cc.etapa==='contato')s+=5;return Math.max(0,Math.min(100,s))}
const waQuente=c=>scoreChat(c)>=60;
function blocoQuentes(){const L=dedupChats(wa.chats).map(c=>[c,scoreChat(c)]).filter(x=>x[1]>=50).sort((a,b)=>b[1]-a[1]).slice(0,6);if(!L.length)return '';
  return `<div class="pn lq"><h3>🔥 Leads quentes — chame hoje</h3>${L.map(([c,s])=>`<div class="li"><div><b>${esc(waNome(c))}</b> <span class="tag ${s>=80?'bad':''}">${s>=80?'muito quente':'quente'}</span><div class="sm mu">${c.ultimaDe==='contato'?'Respondeu':'Você falou por último'} · ${esc(String(c.ultima||'').slice(0,70))}</div></div><button class="btn s" data-act="lq-abrir" data-id="${esc(c.chatId)}">Abrir conversa</button></div>`).join('')}</div>`}
