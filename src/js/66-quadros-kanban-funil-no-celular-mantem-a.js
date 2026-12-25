/* ===== Quadros (Kanban/Funil) no celular: mantém a coluna ao mover cartões + atalhos de colunas ===== */
const boardPos={};
const renderBoard=render;render=function(){const b=document.querySelector('.board');if(b)boardPos[location.hash]=b.scrollLeft;const r=renderBoard.apply(this,arguments);try{ajustarQuadros()}catch(e){}return r};
function ajustarQuadros(){document.querySelectorAll('.board').forEach(b=>{const k=location.hash;const cols=[...b.children].filter(c=>c.classList.contains('col'));if(!cols.length)return;
  if(boardPos[k]!=null)b.scrollLeft=boardPos[k];
  const altQ=()=>{if(matchMedia('(max-width:760px)').matches){b.style.maxHeight='';return}const t=b.getBoundingClientRect().top+scrollY,h=Math.max(320,innerHeight-Math.max(0,t-scrollY)-18);b.style.maxHeight=h+'px';b.querySelectorAll(':scope>.col').forEach(c=>c.style.maxHeight=(h-14)+'px')};altQ();if(!b._rz){b._rz=1;addEventListener('resize',altQ)}
  if(b.previousElementSibling&&b.previousElementSibling.classList.contains('bchips'))return;
  const nav=document.createElement('div');nav.className='bchips';
  nav.innerHTML='<button type="button" class="bseta" data-s="-1" aria-label="Colunas anteriores">‹</button>'+cols.map((c,i)=>{const h=c.querySelector('h3'),sp=c.querySelector('header span');return `<button type="button" data-i="${i}">${esc(h?h.textContent:'Coluna '+(i+1))}<small>${esc(sp?sp.textContent.split('·')[0].trim():'')}</small></button>`}).join('')+'<button type="button" class="bseta" data-s="1" aria-label="Próximas colunas">›</button>';
  b.before(nav);altQ();
  const x0=()=>cols[0].offsetLeft;
  const ativa=()=>{const x=b.scrollLeft;let best=0,d=1e9;cols.forEach((c,i)=>{const dd=Math.abs(c.offsetLeft-x0()-x);if(dd<d){d=dd;best=i}});nav.querySelectorAll('button[data-i]').forEach((t,i)=>t.classList.toggle('on',i===best));const on=nav.querySelector(`button[data-i="${best}"]`);if(on)nav.scrollTo({left:on.offsetLeft-nav.clientWidth/2+on.clientWidth/2,behavior:'smooth'})};
  nav.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.s){b.scrollBy({left:+t.dataset.s*Math.max(260,b.clientWidth*0.8),behavior:'smooth'});return}b.scrollTo({left:cols[+t.dataset.i].offsetLeft-x0(),behavior:'smooth'})});
  let arr=null;b.addEventListener('mousedown',e=>{if(e.button!==0||e.target.closest('.cd,button,a,input,select,textarea'))return;arr={x:e.clientX,l:b.scrollLeft};b.classList.add('arr')});
  addEventListener('mousemove',e=>{if(arr){b.scrollLeft=arr.l-(e.clientX-arr.x)}});addEventListener('mouseup',()=>{if(arr){arr=null;b.classList.remove('arr')}});
  let tm;b.addEventListener('scroll',()=>{boardPos[k]=b.scrollLeft;clearTimeout(tm);tm=setTimeout(ativa,80)},{passive:true});ativa();
})}
setTimeout(()=>{try{ajustarQuadros()}catch(e){}},0);
