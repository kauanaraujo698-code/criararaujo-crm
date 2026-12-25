/* ===== Modo offline: abre sem internet com os dados salvos e envia as alterações quando a conexão voltar ===== */
const offK=t=>sbUser?'crm-'+t+'-'+sbUser.id:'';
const offEhRede=e=>!navigator.onLine||/fetch|network|Failed|Load failed|timeout|NetworkError/i.test(String(e&&(e.message||e)));
function offFila(){try{return JSON.parse(localStorage.getItem(offK('fila'))||'[]')}catch(e){return []}}
function offGuardar(L){try{localStorage.setItem(offK('fila'),JSON.stringify(L))}catch(e){}offIndicador()}
function offSalvarCache(){if(!sbUser||sbUser.offline)return;try{const o={em:new Date().toISOString(),config:S.config};COLS.forEach(c=>o[c]=S[c]);localStorage.setItem(offK('cache'),JSON.stringify(o));localStorage.setItem('crm-ultimo-user',JSON.stringify({id:sbUser.id,email:sbUser.email}))}catch(e){}}
function offCarregarCache(){try{const o=JSON.parse(localStorage.getItem(offK('cache'))||'null');if(!o)return false;COLS.forEach(c=>S[c]=Array.isArray(o[c])?o[c]:[]);Object.assign(S.config,o.config||{});OFFST.cacheEm=o.em;offAplicarFila();render();offIndicador();toast('Sem internet: mostrando os dados salvos neste aparelho.');return true}catch(e){return false}}
function offAplicarFila(){for(const op of offFila()){if(!S[op.col]&&op.col!=='config')continue;if(op.col==='config'){if(op.op==='set')Object.assign(S.config,op.d);continue}
  const L=S[op.col];const i=L.findIndex(x=>x.id===op.id);if(op.op==='del'){if(i>=0)L.splice(i,1)}else{const o={...op.d,id:op.id};if(i>=0)L[i]=o;else L.push(o)}}}
const OFFST={enviando:false,cacheEm:'',avisou:0};
function offEnfileirar(op){const L=offFila().filter(x=>!(x.col===op.col&&x.id===op.id));L.push({...op,em:new Date().toISOString()});offGuardar(L);
  if(Date.now()-OFFST.avisou>20000){OFFST.avisou=Date.now();toast('Sem internet: alteração salva no aparelho. Envio automático quando a conexão voltar.')}}
const sbSetRede=sbSet,sbDelRede=sbDel;
sbSet=async function(col,id,d){if(sbUser&&sbUser.offline||!navigator.onLine)return offEnfileirar({op:'set',col,id,d});try{await sbSetRede(col,id,d)}catch(e){if(offEhRede(e))return offEnfileirar({op:'set',col,id,d});throw e}};
sbDel=async function(col,id){if(sbUser&&sbUser.offline||!navigator.onLine)return offEnfileirar({op:'del',col,id});try{await sbDelRede(col,id)}catch(e){if(offEhRede(e))return offEnfileirar({op:'del',col,id});throw e}};
async function offEnviar(){if(OFFST.enviando||!navigator.onLine||!sb||!sbUser||sbUser.offline)return;let L=offFila();if(!L.length)return offIndicador();
  OFFST.enviando=true;offIndicador();let ok=0;
  while(L.length){const op=L[0];try{if(op.op==='del')await sbDelRede(op.col,op.id);else await sbSetRede(op.col,op.id,op.d);ok++}catch(e){if(offEhRede(e))break;console.warn('fila: descartado',op.col,op.id,e)}L=L.slice(1);offGuardar(L)}
  OFFST.enviando=false;offIndicador();if(ok){toast(`✅ ${ok} alteração(ões) feitas sem internet foram enviadas.`);offSalvarCache()}}
function offIndicador(){let el=document.getElementById('offPill');const n=sbUser?offFila().length:0,off=!navigator.onLine||(sbUser&&sbUser.offline);
  if(!off&&!n&&!OFFST.enviando){if(el)el.remove();return}
  if(!el){el=document.createElement('div');el.id='offPill';el.className='offpill';document.body.appendChild(el)}
  el.textContent=OFFST.enviando?'⏳ Enviando alterações…':off?`📴 Sem internet${n?' · '+n+' alteração(ões) aguardando':''}${OFFST.cacheEm?' · dados de '+new Date(OFFST.cacheEm).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):''}`:`⏳ ${n} alteração(ões) aguardando envio`}
let offT;const renderOff=render;render=function(){const r=renderOff.apply(this,arguments);if(modo==='nuvem'&&sbUser&&!sbUser.offline){clearTimeout(offT);offT=setTimeout(offSalvarCache,2500)}return r};
window.addEventListener('online',()=>{if(sbUser&&sbUser.offline){location.reload();return}offIndicador();offEnviar()});
window.addEventListener('offline',offIndicador);
// abriu sem internet: usa o último usuário e os dados salvos no aparelho
setTimeout(()=>{if(sbUser||navigator.onLine||!sb)return;try{const u=JSON.parse(localStorage.getItem('crm-ultimo-user')||'null');if(!u)return;sbUser={...u,offline:true};modo='nuvem';if(!offCarregarCache()){sbUser=null;modo='login';render()}}catch(e){}},2500);
setInterval(()=>{if(offFila().length)offEnviar()},60000);
