/* ===== WhatsApp: mídia, áudio, figurinhas, responder e reagir ===== */
function waFigurinhas(){const vis=new Set();(wa.msgs||[]).concat(wa.stkCache||[]).forEach(m=>{if(m&&m.midia&&m.midia.tipo==='figurinha')vis.add(m.midia.path)});return [...vis].slice(-40).reverse()}
async function waCarregarFigurinhas(){try{const {data}=await sb.from('registros').select('data').eq('col','wa_msgs').eq('data->midia->>tipo','figurinha').order('atualizado',{ascending:false}).limit(60);wa.stkCache=(data||[]).map(r=>r.data)}catch{}}
function waTipoArq(f){const t=f.type||'';if(t==='image/webp')return 'figurinha';if(t.startsWith('image/'))return 'imagem';if(t.startsWith('video/'))return 'video';if(t.startsWith('audio/'))return 'audio';return 'documento'}
async function waSubir(blob,nome){const path=`${sbUser.id}/out/${String(wa.atual).replace(/[^0-9a-z._-]/gi,'_')}/${Date.now().toString(36)}_${String(nome||'arquivo').normalize('NFD').replace(/[^\w.-]+/g,'_').slice(-60)}`;
  const {error}=await sb.storage.from('wa-midia').upload(path,blob,{contentType:blob.type||'application/octet-stream',upsert:false});if(error)throw new Error(error.message);return path}
async function waEnviarMidia(blob,nome,tipo,legenda,pathPronto){if(!wa.atual)return;const chat=wa.atual;const resp=wa.resp;
  const tmp={id:'tmp'+Date.now(),de:'eu',texto:legenda||`[${tipo==='audio'?'áudio':tipo}]`,em:new Date().toISOString(),midia:null};wa.msgs.push(tmp);render();
  try{const path=pathPronto||await waSubir(blob,nome);const mime=blob?blob.type:(tipo==='figurinha'?'image/webp':'');
    const r=await chamarFn('whatsapp',{acao:'enviarMidia',chatId:chat,path,tipo,mime,nome,legenda,...(resp?{replyTo:resp.id}:{})});
    const midia={path,mime,tipo,nome,tam:blob?blob.size:0};const texto=legenda||`[${tipo==='audio'?'áudio':tipo}]`;const em=new Date().toISOString();
    await sbSet('wa_msgs',(r&&r.id)||'crm_'+Date.now().toString(36),{chatId:chat,de:'eu',texto,em,crm:true,midia,...(resp?{cita:{id:resp.id,texto:resp.texto}}:{})});
    await waSalvarChat(chat,{ultima:tipo==='audio'?'🎙️ Áudio':tipo==='imagem'?'📷 '+(legenda||'Foto'):tipo==='video'?'🎥 '+(legenda||'Vídeo'):tipo==='figurinha'?'🧩 Figurinha':'📄 '+(nome||'Arquivo'),ultimaEm:em,ultimaDe:'eu',naoLidas:0});
    wa.resp=null}catch(err){toast('Não enviado: '+(err.message||err))}
  wa.msgs=wa.msgs.filter(m=>m!==tmp);wa.sig='';waTick(false)}
function waPrevia(f){const tipo=waTipoArq(f);const u=URL.createObjectURL(f);
  abrir(`<h2>Enviar ${tipo==='imagem'?'foto':tipo==='video'?'vídeo':tipo==='audio'?'áudio':tipo==='figurinha'?'figurinha':'arquivo'}</h2>
  <div style="text-align:center;margin-bottom:10px">${tipo==='imagem'||tipo==='figurinha'?`<img src="${u}" style="max-width:100%;max-height:50vh;border-radius:10px">`:tipo==='video'?`<video src="${u}" controls style="max-width:100%;max-height:50vh"></video>`:tipo==='audio'?`<audio src="${u}" controls></audio>`:`<div class="pn">📄 ${esc(f.name)} · ${Math.round(f.size/1024)} KB</div>`}</div>
  ${tipo==='audio'||tipo==='figurinha'?'':`<label>Legenda (opcional)<input id="waLeg" placeholder="Escreva uma legenda"></label>`}
  ${tipo==='imagem'&&f.type==='image/webp'?'':''}
  <div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" data-act="wa-anexo-ok">Enviar</button></div>`);wa.arq=f}
let waRec=null;
async function waGravar(){if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){toast('Este navegador não grava áudio.');return}
  let st;try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}catch(e){toast('Libere o microfone para este site.');return}
  const tipos=['audio/ogg;codecs=opus','audio/webm;codecs=opus','audio/webm','audio/mp4'];const mime=tipos.find(t=>MediaRecorder.isTypeSupported(t))||'';
  const rec=new MediaRecorder(st,mime?{mimeType:mime}:undefined);const partes=[];rec.ondataavailable=e=>{if(e.data.size)partes.push(e.data)};
  waRec={rec,st,partes,t0:Date.now(),mime:rec.mimeType||mime||'audio/webm',tm:setInterval(()=>{const s=Math.round((Date.now()-waRec.t0)/1000);const el=$('#waGravT');if(el)el.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');if(s>=300)waGravFim(true)},500)};
  rec.start(500);wa.grav=true;render()}
function waGravFim(enviar){if(!waRec)return;const R=waRec;waRec=null;clearInterval(R.tm);wa.grav=false;
  R.rec.onstop=()=>{R.st.getTracks().forEach(t=>t.stop());if(!enviar){render();return}const blob=new Blob(R.partes,{type:R.mime.split(';')[0]});if(Date.now()-R.t0<800||blob.size<1500){toast('Áudio muito curto.');render();return}
    (async()=>{let b2=blob,nome='audio.'+(R.mime.includes('ogg')?'ogg':R.mime.includes('mp4')?'m4a':'webm');
      if(R.mime.includes('webm')){try{b2=webmParaOgg(await blob.arrayBuffer());nome='audio.ogg'}catch(e){console.warn('remux',e)}}
      waEnviarMidia(b2,nome,'audio','')})()};
  try{R.rec.stop()}catch{R.st.getTracks().forEach(t=>t.stop());render()}}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='wa-anexo'){$('#waArq')?.click()}
  if(a==='wa-anexo-ok'){const f=wa.arq;if(!f)return;const leg=($('#waLeg')?.value||'').trim();fechar();wa.arq=null;waEnviarMidia(f,f.name,waTipoArq(f),leg)}
  if(a==='wa-grav'){if(!wa.atual)return;waGravar()}
  if(a==='wa-grav-x')waGravFim(false);
  if(a==='wa-grav-ok')waGravFim(true);
  if(a==='wa-stkp'){wa.stk=!wa.stk;if(wa.stk&&!wa.stkCache)await waCarregarFigurinhas();render()}
  if(a==='wa-stk'){wa.stk=false;render();waEnviarMidia(null,'figurinha.webp','figurinha','',el.dataset.p)}
  if(a==='wa-resp'){const m=wa.msgs.find(x=>x.id===el.dataset.id);if(!m)return;wa.resp={id:m.id,texto:(m.midia&&m.midia.tipo&&/^\[/.test(m.texto)?({imagem:'📷 Foto',audio:'🎙️ Áudio',video:'🎥 Vídeo',figurinha:'🧩 Figurinha',documento:'📄 Documento'}[m.midia.tipo]||m.texto):m.texto)};render();$('#waTxt')?.focus()}
  if(a==='wa-resp-x'){wa.resp=null;render()}
  if(a==='wa-reagir'){const b=el.closest('.wab');document.querySelectorAll('.wareacp').forEach(x=>x.remove());const pk=document.createElement('div');pk.className='wareacp';pk.innerHTML=['👍','❤️','😂','😮','🙏','🔥','✕'].map(x=>`<button type="button" data-act="wa-reac" data-id="${esc(el.dataset.id)}" data-e="${x}">${x}</button>`).join('');b.appendChild(pk)}
  if(a==='wa-reac'){document.querySelectorAll('.wareacp').forEach(x=>x.remove());const m=wa.msgs.find(x=>x.id===el.dataset.id);if(!m)return;const em=el.dataset.e==='✕'?'':el.dataset.e;
    try{await chamarFn('whatsapp',{acao:'reagir',messageId:m.id,emoji:em});m.reacao=em;const {id,...d}=m;await sbSet('wa_msgs',m.id,{...d,reacao:em});wa.sig='';render()}catch(err){toast('Não deu para reagir: '+(err.message||err))}}
  if(a==='wa-ver'){const src=el.getAttribute('src');if(src)abrir(`<div style="text-align:center"><img src="${esc(src)}" style="max-width:100%;max-height:80vh;border-radius:8px"></div><div class="ft"><a class="btn g" href="${esc(src)}" target="_blank" rel="noopener" download>Baixar</a><button class="btn" data-act="fechar">Fechar</button></div>`)}
});
document.addEventListener('change',e=>{if(e.target.id==='waArq'){const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>16e6){toast('Arquivo maior que 16 MB.');return}waPrevia(f)}});
document.addEventListener('paste',e=>{if(e.target.id!=='waTxt'||!wa.atual)return;const it=[...(e.clipboardData?.items||[])].find(x=>x.kind==='file');if(!it)return;const f=it.getAsFile();if(f){e.preventDefault();waPrevia(f)}});
document.addEventListener('click',e=>{if(!e.target.closest('.wareacp,[data-act=wa-reagir]'))document.querySelectorAll('.wareacp').forEach(x=>x.remove())},true);
document.addEventListener('click',e=>{if(!matchMedia('(hover:none)').matches)return;const t=e.target.closest('.wab .wabt');if(!t||e.target.closest('a,audio,video,img,button'))return;const b=t.closest('.wab');const on=b.classList.contains('sel');document.querySelectorAll('.wab.sel').forEach(x=>x.classList.remove('sel'));if(!on)b.classList.add('sel')});

/* WebM (Opus) → Ogg Opus, sem recodificar: o WhatsApp só mostra como áudio de voz se for Ogg/Opus */
function webmParaOgg(buf){const d=new Uint8Array(buf);let p=0;
  const vint=(keep)=>{const b=d[p];let n=1,m=0x80;while(n<=8&&!(b&m)){m>>=1;n++}let v=keep?b:(b&(m-1));for(let i=1;i<n;i++)v=v*256+d[p+i];p+=n;return {v,n,unk:!keep&&v===Math.pow(2,7*n)-1}};
  const MESTRES=new Set([0x18538067,0x1654AE6B,0xAE,0x1F43B675,0xA0]);let head=null;const pk=[];
  while(p<d.length){const id=vint(true).v;const sz=vint(false);const ini=p;
    if(MESTRES.has(id))continue; // entra no elemento
    const fim=sz.unk?d.length:Math.min(d.length,ini+sz.v);
    if(id===0x63A2)head=d.slice(ini,fim);
    else if(id===0xA3||id===0xA1){p=ini;vint(false);p+=3;pk.push(d.slice(p,fim))}
    p=fim}
  if(!head||!pk.length)throw new Error('áudio inválido');
  const T=new Uint32Array(256);for(let i=0;i<256;i++){let r=i<<24;for(let j=0;j<8;j++)r=r&0x80000000?(r<<1)^0x04C11DB7:r<<1;T[i]=r>>>0}
  const crc=a=>{let c=0;for(let i=0;i<a.length;i++)c=((c<<8)^T[((c>>>24)^a[i])&255])>>>0;return c};
  const serial=(Math.random()*0xffffffff)>>>0;let seq=0;const out=[];
  const pagina=(dados,gran,flag)=>{const seg=[];for(const x of dados){let n=x.length;while(n>=255){seg.push(255);n-=255}seg.push(n)}
    const h=new Uint8Array(27+seg.length);h.set([79,103,103,83,0,flag]);const dv=new DataView(h.buffer);dv.setUint32(6,gran%4294967296,true);dv.setUint32(10,Math.floor(gran/4294967296),true);dv.setUint32(14,serial,true);dv.setUint32(18,seq++,true);h[26]=seg.length;h.set(seg,27);
    const tot=new Uint8Array(h.length+dados.reduce((t,x)=>t+x.length,0));tot.set(h);let o=h.length;for(const x of dados){tot.set(x,o);o+=x.length}new DataView(tot.buffer).setUint32(22,crc(tot),true);out.push(tot)};
  pagina([head],0,2);const tags=new TextEncoder().encode('OpusTags');const tg=new Uint8Array(8+4+3+4);tg.set(tags);tg.set([3,0,0,0,67,82,77],8);pagina([tg],0,0);
  const amostras=x=>{const c=x[0]>>3;const ms=c<12?[10,20,40,60][c%4]:c<16?[10,20][c%2]:[2.5,5,10,20][c%4];const f=(x[0]&3)===0?1:(x[0]&3)<3?2:(x[1]&63);return ms*48*f};
  const pre=head.length>=12?(head[10]|head[11]<<8):0;let gran=0,grupo=[],tam=0;
  pk.forEach((x,i)=>{grupo.push(x);tam+=Math.ceil((x.length+1)/255);gran+=amostras(x);if(grupo.length>=40||tam>200||i===pk.length-1){pagina(grupo,Math.max(0,gran),i===pk.length-1?4:0);grupo=[];tam=0}});
  return new Blob(out,{type:'audio/ogg; codecs=opus'})}


function waAvisoBloq(at){const et=(at&&at.etiquetas)||[];let tipo=et.includes('Possível bloqueio')?'bloqueio':et.includes('Não entregue')?'nao':'';let desde='';
  const A=wa.acks||{};const eu=(wa.msgs||[]).filter(m=>m.de==='eu'&&!String(m.id||'').startsWith('tmp')).map(m=>({em:Date.parse(m.em),ack:A[String(m.id||'').split('_').pop()]})).filter(m=>m.ack!=null).sort((a,b)=>a.em-b.em);
  if(eu.length){const ult=Math.max(0,...eu.filter(m=>m.ack>=2).map(m=>m.em));const presas=eu.filter(m=>m.em>ult&&m.ack<=1);if(presas.length&&Date.now()-presas[0].em>864e5){tipo=ult?'bloqueio':'nao';desde=new Date(presas[0].em).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})}}
  if(!tipo)return '';
  return `<div class="wabloq">⚠️ ${tipo==='bloqueio'?'<b>Possível bloqueio:</b> antes suas mensagens chegavam (✓✓), mas'+(desde?' desde '+esc(desde):'')+' ficam só com ✓ (não entregues).':'<b>Mensagens não entregues:</b> nada do que foi enviado chegou ao aparelho (só ✓). O número pode estar desativado.'} ${et.includes('Possível bloqueio')||et.includes('Não entregue')?'O agente parou de mandar mensagens para esse contato.':'O agente vai parar sozinho na próxima verificação.'}</div>`}
