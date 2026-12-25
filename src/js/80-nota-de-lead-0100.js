/* ===== Nota de lead (0–100) ===== */
var fnOrdem=(()=>{try{return localStorage.getItem('crm-fn-ordem')||'nota'}catch(e){return 'nota'}})();
function notaLead(c){if(!c||c.etapa==='fechado'||c.etapa==='perdido')return null;
  const ch=(wa.chats||[]).find(x=>x.clienteId===c.id);let s=ch?scoreChat(ch):0;const et=(ch&&ch.etiquetas)||[];
  if(ch&&(ch.agente==='agendado'||et.includes('Agendado')))s+=25;
  if(et.some(t=>/sem interesse|bloqueio|não entregue/i.test(t)))s=Math.min(s,5);
  if(c.potencial)s=Math.max(s,Math.round(+c.potencial*0.6));
  if(!ch){s+=c.etapa==='proposta'?35:c.etapa==='negociacao'?45:c.etapa==='contato'?15:5;if(c.ultimoContato&&haDias(c.ultimoContato)<3)s+=10}
  return Math.max(0,Math.min(100,Math.round(s)))}
function notaTag(c){const n=notaLead(c);if(n==null)return '';const cl=n>=70?'q3':n>=40?'q2':'q1';return `<span class="lnota ${cl}" title="Nota do lead: respostas, interesse, etapa e há quanto tempo falou">${n>=70?'🔥 ':''}${n}</span>`}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act="fn-ordem"]');if(!el)return;fnOrdem=fnOrdem==='nota'?'normal':'nota';try{localStorage.setItem('crm-fn-ordem',fnOrdem)}catch(x){}render()});
