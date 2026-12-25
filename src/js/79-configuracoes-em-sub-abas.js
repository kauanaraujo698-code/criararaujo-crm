/* ===== Configurações em sub-abas ===== */
const CFG_ABAS=[['cerebro','🧠 Cérebro',/cérebro/i],['empresa','Empresa e documentos',/seu negócio|^logo|dados da empresa|assinatura/i],['whats','WhatsApp e avisos',/notifica|whatsapp/i],['clientes','Clientes e automações',/briefing|agenda|avalia|automa/i],['ia','Inteligência artificial',/intelig|central de ia/i],['sistema','Sistema e backup',/saúde|backup|segurança/i]];
var cfgAba=(()=>{try{return localStorage.getItem('crm-cfg-aba')||'empresa'}catch(e){return 'empresa'}})();
const vAjB=vAjustes;vAjustes=function(){const h=vAjB.apply(this,arguments);const bar=`<div class="tabs cfgtabs">${CFG_ABAS.map(([k,l])=>`<button type="button" class="${cfgAba===k?'on':''}" data-act="cfg-aba" data-k="${k}">${l}</button>`).join('')}</div>`;
  const i=h.indexOf('</div></div>');return i>0?h.slice(0,i+12)+bar+h.slice(i+12):bar+h};
function cfgAplicar(){if(rota()!=='ajustes')return;const re=(CFG_ABAS.find(x=>x[0]===cfgAba)||CFG_ABAS[0])[2];
  document.querySelectorAll('main .pn').forEach(pn=>{if(pn.closest('.modal,.ov'))return;const t=(pn.querySelector('h3,h2')||{}).textContent||'';const cat=CFG_ABAS.find(x=>x[2].test(t.trim()));pn.hidden=cat?!re.test(t.trim()):cfgAba!=='empresa'});
  document.querySelectorAll('main .g2').forEach(g=>{const vis=[...g.children].some(c=>!c.hidden);g.hidden=!vis})}
const renderCfg=render;render=function(){const r=renderCfg.apply(this,arguments);try{cfgAplicar()}catch(e){}return r};
document.addEventListener('click',e=>{const el=e.target.closest('[data-act="cfg-aba"]');if(!el)return;cfgAba=el.dataset.k;try{localStorage.setItem('crm-cfg-aba',cfgAba)}catch(x){}document.querySelectorAll('.cfgtabs button').forEach(b=>b.classList.toggle('on',b.dataset.k===cfgAba));cfgAplicar();scrollTo(0,0)});
