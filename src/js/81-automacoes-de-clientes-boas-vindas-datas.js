/* ===== Automações de clientes (boas-vindas, datas especiais, renovação) ===== */
const ONB_ITENS_PAD='Logo em boa qualidade (PNG ou PDF)\nAcesso ao Instagram e Facebook da empresa\nFotos e vídeos do negócio e dos produtos\nCores e fontes da marca (se tiver)';
const ONB_MSG_PAD='Oi, {nome}! Seja muito bem-vindo(a) à Criar Araújo 🎉 Que alegria começar esse trabalho com vocês!\n\nPra gente já sair produzindo, preciso de algumas coisinhas:\n{itens}\n\nResponde esse briefing rapidinho (5 min): {briefing}\n\nE aqui fica o seu portal, onde você acompanha tudo e manda os arquivos: {portal}';
function ajustesAutoCli(){const A=S.config.autoCli||{};const ck=(n,v,t)=>`<label class="full" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="${n}" style="width:auto;min-height:0"${v!==false?' checked':''}> ${t}</label>`;
  return `<div class="pn" style="margin-top:14px"><h3>Automações de clientes</h3><form id="acF" class="fm">
  ${ck('onboarding',A.onboarding,'<b>Boas-vindas automáticas</b> quando um lead vira <b>Cliente ativo</b>: manda briefing, portal e a lista do que ele precisa enviar. Se em 3 dias faltar algo, te avisa.')}
  <label class="full">O que o cliente precisa enviar (um por linha)<textarea name="onbItens" style="min-height:90px">${esc(A.onbItens||ONB_ITENS_PAD)}</textarea></label>
  <label class="full">Mensagem de boas-vindas (use {nome}, {empresa}, {itens}, {briefing}, {portal}; linha em branco = mensagem separada)<textarea name="onbMsg" style="min-height:140px">${esc(A.onbMsg||ONB_MSG_PAD)}</textarea></label>
  ${ck('datas',A.datas,'<b>Datas especiais</b>: parabéns no WhatsApp no aniversário do responsável e no aniversário da empresa (preencha as datas no cadastro do cliente). Você recebe uma ideia de post.')}
  ${ck('renov',A.renov,'<b>Renovação de contrato</b>: te avisa antes do contrato acabar, com sugestão de renovação ou pacote maior.')}
  <label>Avisar quantos dias antes<input name="renovDias" type="number" min="7" max="90" value="${esc(A.renovDias||30)}"></label>
  </form><p class="sm mu">Clientes que já estavam ativos antes de ligar as boas-vindas não recebem a mensagem.</p><div class="bar" style="justify-content:flex-end"><button class="btn" data-act="ac-salvar">Salvar</button></div></div>`}
const ajR3=ajustesRotina;ajustesRotina=()=>ajR3()+ajustesAutoCli();
function onbPainel(id){const c=cli(id);const o=c&&c.onb;if(!o||o.ignorado)return '';
  if(o.erro)return `<div class="pn" style="margin-top:14px"><h3>Boas-vindas</h3><p class="sm" style="color:var(--wa)">Não consegui mandar: ${esc(o.erro)}</p><button class="btn g s" data-act="onb-reenv" data-id="${esc(id)}">Tentar de novo</button></div>`;
  const it=o.itens||[];const ok=it.filter(x=>x.ok).length;
  return `<div class="pn" style="margin-top:14px"><h3>Boas-vindas ${o.completo?'<span class="tag ok">completo</span>':`<span class="tag">${ok}/${it.length}</span>`}</h3><p class="sm mu" style="margin-top:-4px">Enviadas em ${esc(fd(o.enviadoEm))}. Marque o que o cliente já mandou (ele também pode marcar no portal).</p>
  ${it.map((x,i)=>`<label class="sm" style="display:flex;gap:8px;align-items:center;margin:4px 0"><input type="checkbox" style="width:auto;min-height:0" data-chg="onb-it" data-id="${esc(id)}" data-i="${i}"${x.ok?' checked':''}> ${esc(x.t)}</label>`).join('')}</div>`}
const abaPortalB=abaPortal;abaPortal=function(id){return abaPortalB(id)+onbPainel(id)};
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='ac-salvar'){const F=$('#acF');const o={};F.querySelectorAll('[name]').forEach(x=>{o[x.name]=x.type==='checkbox'?x.checked:x.type==='number'?+x.value:x.value.trim()});await salvarConfig({autoCli:{...(S.config.autoCli||{}),...o}});toast('Automações salvas.')}
  if(a==='onb-reenv'){const c=cli(el.dataset.id);const {onb,...r}=c;await salvar('clientes',r);toast('Vou reenviar as boas-vindas nos próximos minutos.');render()}});
document.addEventListener('change',async e=>{const el=e.target;if(el.dataset.chg!=='onb-it')return;const c=cli(el.dataset.id);if(!c||!c.onb)return;const it=(c.onb.itens||[]).map((x,i)=>i===+el.dataset.i?{...x,ok:el.checked}:x);await salvar('clientes',{...c,onb:{...c.onb,itens:it}});render()});
