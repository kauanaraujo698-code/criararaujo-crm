/* ---------- armazenamento ---------- */
function lsLoad(){try{const o=JSON.parse(localStorage.getItem(LS)||'{}');COLS.forEach(c=>S[c]=o[c]||[]);if(o.config)Object.assign(S.config,o.config)}catch(e){}}
function lsSave(){try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}}
/* Supabase (versão do GitHub Pages) */
const SUPA_URL='https://aacqnlqoodsqnoitoesn.supabase.co',SUPA_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFhY3FubHFvb2RzcW5vaXRvZXNuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5ODM4NzgsImV4cCI6MjExMjU1OTg3OH0.gthGZWKdTd0tjx5En-yef7HTh1uLk9O57ouAtwU3I2A';
let sb=null,sbUser=null;const SIGN={};
const BKT='arquivos';
const supaAssets={
  async upload(f){const safe=f.name.normalize('NFD').replace(/[^\w.-]+/g,'_').slice(-80);const p=sbUser.id+'/'+Date.now()+'-'+safe;const {error}=await sb.storage.from(BKT).upload(p,f,{contentType:f.type||undefined});if(error)throw error;const {data}=await sb.storage.from(BKT).createSignedUrl(p,86400);if(data)SIGN[p]=data.signedUrl;return {id:p,url:'',sizeBytes:f.size,contentType:f.type,supa:true}},
  async delete(p){await sb.storage.from(BKT).remove([p])}
};
async function sbDel(col,id){const {error}=await sb.from('registros').delete().match({col,id});if(error)throw error}
async function sbSet(col,id,d){const {error}=await sb.from('registros').upsert({col,id,data:d,user_id:sbUser.id,atualizado:new Date().toISOString()},{onConflict:'user_id,col,id'});if(error)throw error}
async function carregarSupa(){
  const {data,error}=await sb.from('registros').select('col,id,data').in('col',[...COLS,'config']);
  if(error){if(offEhRede(error)&&offCarregarCache())return;toast('Erro ao carregar: '+error.message);return}
  COLS.forEach(c=>S[c]=[]);
  (data||[]).forEach(r=>{if(r.col==='config')Object.assign(S.config,r.data);else if(S[r.col])S[r.col].push({...r.data,id:r.id})});
  offAplicarFila();offSalvarCache();setTimeout(offEnviar,500);
  render();assinar();setTimeout(gerarMensalidades,1500);
}
async function assinar(){
  const ps=[...S.arquivos.filter(a=>a.storage==='supa').map(a=>a.assetId),S.config.logoPath].filter(p=>p&&!SIGN[p]);
  if(!ps.length||!sb)return;
  const {data}=await sb.storage.from(BKT).createSignedUrls(ps,86400);
  (data||[]).forEach(d=>{if(d.signedUrl)SIGN[d.path]=d.signedUrl});render();
}
async function salvar(col,obj){
  const i=S[col].findIndex(x=>x.id===obj.id);if(i>=0)S[col][i]=obj;else S[col].push(obj);
  render();
  try{const {id,...d}=obj;if(db)await db.doc(col+'/'+id).set(d);else if(sb){await sbSet(col,id,d);if(col==='arquivos')assinar()}else lsSave()}catch(e){toast('Não foi possível salvar: '+(e.message||e))}
}
async function remover(col,id){
  S[col]=S[col].filter(x=>x.id!==id);render();
  try{if(db)await db.doc(col+'/'+id).delete();else if(sb){await sbDel(col,id)}else lsSave()}catch(e){toast('Não foi possível excluir: '+(e.message||e))}
}
async function salvarConfig(c){
  Object.assign(S.config,c);render();
  try{if(db)await db.doc('config/geral').set({...S.config});else if(sb){await sbSet('config','geral',{...S.config});assinar()}else lsSave()}catch(e){toast('Erro: '+(e.message||e))}
}
function ouvir(){
  COLS.forEach(c=>{try{db.collection(c).onSnapshot(sn=>{S[c]=sn.docs.map(d=>({...d.data(),id:d.id}));render()},e=>toast('Erro ao ler '+c+': '+(e.message||e)))}catch(e){}});
  try{db.doc('config/geral').onSnapshot(sn=>{if(sn.exists)Object.assign(S.config,sn.data());render()},()=>{})}catch(e){}
}
function vLogin(){
  return `<div class="pn" style="max-width:420px;margin:6vh auto"><img src="${$('#logoImg').dataset.pad||$('#logoImg').src}" alt="Criar Araújo" style="height:70px;display:block;margin:0 auto 14px"><h2 style="font-size:24px;text-align:center;margin-bottom:6px">Entrar no CRM</h2><p class="mu sm" style="text-align:center;margin:0 0 16px">Seus dados ficam salvos na nuvem e aparecem em qualquer dispositivo.</p>
  <form id="login" class="fm" style="grid-template-columns:1fr"><label>E-mail<input type="email" name="email" autocomplete="email" required></label><label>Senha<input type="password" name="senha" autocomplete="current-password" minlength="6" required></label><button class="btn" type="submit" data-m="entrar">Entrar</button><div class="bar" style="justify-content:space-between"><button class="btn g s" type="button" data-act="esqueci">Esqueci a senha</button></div></form><p id="lmsg" class="sm" style="margin:12px 0 0"></p></div>`;
}
function lval(){const f=$('#login');return {email:f.email.value.trim(),senha:f.senha.value}}
function lmsg(t,bad){const m=$('#lmsg');if(m){m.textContent=t;m.style.color=bad?'var(--bad)':'var(--ok)'}}
const voltar=()=>location.origin+location.pathname;