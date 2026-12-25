/* ---------- toast / modal ---------- */
let tT,undoFn=null;
function toast(m,undo){$('#tmsg').textContent=m;undoFn=undo||null;$('#tbtn').hidden=!undo;$('#toast').classList.add('on');clearTimeout(tT);tT=setTimeout(()=>$('#toast').classList.remove('on'),undo?7000:3500)}
$('#tbtn').onclick=()=>{if(undoFn)undoFn();undoFn=null;$('#toast').classList.remove('on')};
function abrir(html,wide){$('#md').className='md'+(wide?' wide':'');$('#md').innerHTML=html;$('#ov').classList.add('on');setTimeout(()=>{ajustarPapel();const f=$('#md input,#md select,#md textarea');if(f&&!matchMedia('(pointer:coarse)').matches)f.focus()},30)}
function fechar(){$('#ov').classList.remove('on');$('#md').innerHTML=''}
$('#ov').addEventListener('mousedown',e=>{if(e.target.id==='ov')fechar()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#ov').classList.contains('on'))fechar()});
function confirmar(msg,ok){abrir(`<h2>Confirmar</h2><p>${esc(msg)}</p><div class="ft"><button class="btn g" data-act="fechar">Cancelar</button><button class="btn" id="cfOk" style="background:var(--bad)">Excluir</button></div>`);$('#cfOk').onclick=()=>{fechar();ok()}}
