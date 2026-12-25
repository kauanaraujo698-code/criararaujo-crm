/* ===== Direct do Instagram a partir do WhatsApp ===== */
function igNaoLidas(){try{return (IG.conv||[]).reduce((n,c)=>n+(+c.naoLidas||0),0)}catch(e){return 0}}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act="ig-direct-ir"]');if(!el)return;try{IG.aba='direct'}catch(x){}});
