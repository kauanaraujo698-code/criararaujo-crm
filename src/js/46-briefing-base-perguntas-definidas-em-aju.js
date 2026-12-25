/* ---------- Briefing (base: perguntas definidas em Ajustes) ---------- */
let pergBriefing=()=>String(S.config.briefingPerguntas||'').split('\n').map(x=>x.trim()).filter(Boolean);
let abaBriefing=function(id){const Q=pergBriefing();const b=S.briefings.find(x=>x.clienteId===id)||{};const R=b.respostas||{};
  if(!Q.length)return `<div class="empty">O briefing ainda não foi definido.<br><span class="sm">Quando você definir as perguntas em <a href="#ajustes">Ajustes → Briefing</a>, elas aparecem aqui. O link para o cliente preencher sozinho entra numa próxima etapa.</span></div>`;
  return `<div class="pn"><h3>Briefing ${b.atualizado?`<span class="sm mu">atualizado ${esc(fd(b.atualizado.slice(0,10)))}</span>`:''}</h3><form id="brF" class="fm" style="grid-template-columns:1fr">${Q.map((q,i)=>`<label>${esc(q)}<textarea name="q${i}">${esc(R[q]||'')}</textarea></label>`).join('')}</form>
  <div class="bar" style="justify-content:flex-end;margin-top:8px"><button class="btn g" disabled title="Em breve">Link para o cliente preencher (em breve)</button><button class="btn" data-act="br-salvar" data-cli="${esc(id)}">Salvar briefing</button></div></div>`}
