/* ---------- carregar biblioteca de PDF sob demanda ---------- */
let libP=null;
function libPDF(){if(window.html2pdf)return Promise.resolve();if(!libP)libP=new Promise((ok,er)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';s.onload=ok;s.onerror=()=>{libP=null;er(new Error('não foi possível carregar o gerador de PDF'))};document.head.appendChild(s)});return libP}
async function baixarPDF(html,nome,ficha){
  toast('Gerando PDF…');
  const wrap=document.createElement('div');wrap.style.cssText='position:absolute;left:0;top:0;width:794px;background:#fff;z-index:-1;pointer-events:none';const sx=window.scrollX,sy=window.scrollY;window.scrollTo(0,0);
  wrap.innerHTML=`<div class="paper pdf">${html}</div>`;document.body.appendChild(wrap);
  try{
    await libPDF();
    const el=wrap.firstElementChild;el.querySelectorAll('[contenteditable]').forEach(x=>x.removeAttribute('contenteditable'));
    const fH=ficha?Math.ceil(el.scrollHeight)+4:0;
    const w=window.html2pdf().set({margin:ficha?0:[0,0,8,0],filename:nome,image:{type:'jpeg',quality:.95},html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff',scrollX:0,scrollY:0,width:794,windowWidth:794},jsPDF:ficha?{unit:'px',format:[794,fH],orientation:'landscape',hotfixes:['px_scaling']}:{unit:'mm',format:'a4',orientation:'portrait'},pagebreak:ficha?{mode:[]}:{mode:['css','legacy'],avoid:['tr','li','h2','.ass','.avoid']}}).from(el);
    let dl=null;if(window.claude&&window.claude.use){try{dl=await window.claude.use('downloads')}catch(e){}}
    if(dl){const blob=await w.outputPdf('blob');await dl.save({filename:nome,data:blob})}else await w.save();
    toast('PDF pronto: '+nome);
  }catch(e){toast('Erro ao gerar PDF: '+(e.message||e))}finally{wrap.remove();window.scrollTo(sx,sy)}
}
const cab=(rot)=>`<div class="ph"><img src="${esc(docSrc())}" alt="Criar Araújo"><span>${esc(rot)}</span></div>`;
