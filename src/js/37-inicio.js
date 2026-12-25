/* ---------- início ---------- */
async function init(){
  const c=window.claude;
  if(c&&typeof c.use==='function'){
    const tm=setTimeout(()=>{if(modo==='carregando')$('#main').innerHTML='<div class="empty">Ainda conectando ao armazenamento… aguarde mais um pouco.</div>'},10000);
    try{db=await c.use('db')}catch(e){db=null}
    clearTimeout(tm);
    if(db){modo='nuvem';try{assets=await c.use('assets')}catch(e){assets=null}try{sampleFn=await c.use('sample')}catch(e){sampleFn=null}ouvir()}else{modo='local';lsLoad();setTimeout(gerarMensalidades,1500)}
  }else if(SUPA_URL.startsWith('https://')&&window.supabase){
    sb=window.supabase.createClient(SUPA_URL,SUPA_KEY);
    modo='login';
    sb.auth.onAuthStateChange((ev,ses)=>{
      if(ev==='PASSWORD_RECOVERY')setTimeout(()=>abrir(`<h2>Nova senha</h2><label class="sm">Digite a nova senha<input type="password" id="ns" minlength="6" autocomplete="new-password"></label><p id="nserr" class="sm" style="color:var(--bad)"></p><div class="ft"><button class="btn" data-act="nova-senha">Salvar senha</button></div>`),0);
      if(ses&&ses.user){if(!sbUser||sbUser.id!==ses.user.id){sbUser=ses.user;modo='nuvem';assets=supaAssets;$('#main').innerHTML='<div class="empty">Carregando seus dados…</div>';setTimeout(carregarSupa,0)}}
      else if(!(sbUser&&sbUser.offline)&&navigator.onLine){sbUser=null;assets=null;modo='login';COLS.forEach(c=>S[c]=[]);$('#main').innerHTML='';render()}
    });
    return;
  }else{modo='local';lsLoad();setTimeout(gerarMensalidades,1500)}
  render();
}
init();
if('serviceWorker' in navigator&&location.protocol==='https:'&&!window.claude){const tinha=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('message',ev=>{if(ev.data!=='crm-nova-versao')return;const livre=()=>!$('#ov').classList.contains('on')&&!(document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));if(livre())location.reload();else{toast('Nova versão do CRM disponível — atualizando quando você terminar.');const t=setInterval(()=>{if(livre()){clearInterval(t);location.reload()}},5000)}});navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});let rec=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(tinha&&!rec){rec=true;location.reload()}})}