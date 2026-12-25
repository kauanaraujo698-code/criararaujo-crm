/* ===== Comando de voz: grava o áudio e transcreve no servidor (Groq Whisper / Gemini) — funciona no celular ===== */
let voz=null;
function vozBtns(on,txt){document.querySelectorAll('[data-act=voz]').forEach(x=>{const ativo=voz&&x.dataset.alvo===voz.alvoId;x.classList.toggle('on',!!(on&&ativo));x.textContent=ativo&&txt?txt:'🎤'})}
async function vozIniciar(b){
  const alvo=document.getElementById(b.dataset.alvo);if(!alvo||alvo.disabled)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){toast('Este navegador não grava áudio. Use o 🎤 do teclado do celular.');return}
  let st;try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}
  catch(e){toast(e&&e.name==='NotAllowedError'?'Microfone bloqueado. Libere o microfone para este site nas permissões do navegador.':'Não consegui abrir o microfone ('+(e&&e.name||'erro')+'). Se estiver dentro do Claude, abra o CRM pelo link do site.');return}
  const tipos=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'];const mime=tipos.find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t))||'';
  const rec=new MediaRecorder(st,mime?{mimeType:mime}:undefined);const partes=[];
  voz={rec,st,alvoId:b.dataset.alvo,auto:!!b.dataset.auto,t0:Date.now(),tm:null};
  rec.ondataavailable=e=>{if(e.data&&e.data.size)partes.push(e.data)};
  rec.onstop=()=>vozFim(partes,rec.mimeType||mime||'audio/webm');
  rec.start(500);vozBtns(true,'⏹ 0s');toast('Gravando… toque em ⏹ para parar.');
  voz.tm=setInterval(()=>{if(!voz)return;const s=Math.round((Date.now()-voz.t0)/1000);vozBtns(true,'⏹ '+s+'s');if(s>=60)vozParar()},1000);
}
function vozParar(){if(!voz)return;clearInterval(voz.tm);try{voz.rec.state!=='inactive'&&voz.rec.stop()}catch(e){}try{voz.st.getTracks().forEach(t=>t.stop())}catch(e){}}
async function vozFim(partes,mime){const v=voz;if(!v)return;const curto=Date.now()-v.t0<700;
  vozBtns(false,'…');
  try{
    const blob=new Blob(partes,{type:mime});if(curto||blob.size<1500){toast('Áudio muito curto. Toque no 🎤, fale e depois toque em ⏹.');return}
    const b64=await new Promise((ok,er)=>{const fr=new FileReader();fr.onload=()=>ok(String(fr.result).split(',')[1]||'');fr.onerror=er;fr.readAsDataURL(blob)});
    toast('Transcrevendo…');
    const r=await chamarFn('ia',{acao:'transcrever',audio:b64,mime});
    const txt=String(r&&r.texto||'').trim();
    if(!txt){toast(r&&r.error?r.error:'Não entendi o áudio. Tente de novo.');return}
    const alvo=document.getElementById(v.alvoId);if(!alvo){toast('Texto: '+txt);return}
    alvo.value=(alvo.value?alvo.value.replace(/\s*$/,' '):'')+txt;alvo.dispatchEvent(new Event('input',{bubbles:true}));
    if(v.auto){const f=alvo.closest('form');if(f){f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))}}else alvo.focus();
  }catch(e){toast('Falha ao transcrever: '+(e&&e.message||e))}
  finally{voz=null;vozBtns(false)}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act=voz]');if(!b)return;e.preventDefault();e.stopPropagation();
  if(voz){if(voz.rec&&voz.rec.state==='recording')vozParar();return}
  vozIniciar(b)});
