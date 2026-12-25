/* ===== QR code do Pix ===== */
function pixModal({valor,desc,txid,pagId}={}){const E=emp();
  if(!E.pix){abrir(`<h3>QR code do Pix</h3><p>Cadastre sua chave Pix em <b>Ajustes → Dados da empresa</b> para gerar o QR code.</p><div class="ft"><button class="btn" data-act="fechar">Ok</button></div>`);return}
  const pinta=()=>{const v=+($('#pxV')||{}).value||0,d=($('#pxD')||{}).value||'';const code=pixCopiaCola(v||'',txid||semAc(d).replace(/[^A-Za-z0-9]/g,'').slice(0,20)||'CRM');
    $('#pxQr').innerHTML=qrSvg(code)||'<p class="mu sm">Não foi possível desenhar o QR (sem internet?). Use o código abaixo.</p>';$('#pxCode').textContent=code;$('#pxResumo').textContent=(v?money(v):'Valor livre (o cliente digita)')+' · '+(E.pixNome||E.razao||'');window.__pxCode=code};
  abrir(`<h3>QR code do Pix</h3>
   <div class="fm"><label>Valor (R$)<input id="pxV" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(valor||'')}" placeholder="vazio = cliente digita"></label><label>Descrição<input id="pxD" value="${esc(desc||'')}" placeholder="opcional"></label></div>
   <div style="background:#fff;border-radius:12px;padding:10px;width:240px;max-width:80%;margin:12px auto 6px" id="pxQr"></div>
   <p class="sm" style="text-align:center;margin:0" id="pxResumo"></p>
   <div class="sm mu" style="font:12px monospace;word-break:break-all;background:#111;border-radius:8px;padding:8px;margin-top:10px" id="pxCode"></div>
   <div class="ft"><button class="btn g" data-act="px-png">Baixar imagem</button><button class="btn g" data-act="px-copiar">Copiar código</button>${pagId?`<button class="btn g" data-act="pag-cobrar" data-id="${esc(pagId)}">Enviar cobrança no WhatsApp</button>`:''}<button class="btn" data-act="fechar">Fechar</button></div>`);
  pinta();$('#pxV').addEventListener('input',pinta);$('#pxD').addEventListener('input',pinta)}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='pix-avulso'){pixModal();return}
  if(a==='pag-qr'){const p=S.pagamentos.find(x=>x.id===el.dataset.id);if(p)pixModal({valor:p.valor,desc:p.descricao||'',txid:p.id,pagId:p.id});return}
  if(a==='px-copiar'){cpTxt(window.__pxCode||'');toast('Código Pix copiado.');return}
  if(a==='px-png'){const svg=$('#pxQr svg');if(!svg){toast('QR indisponível.');return}const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=c.height=600;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,600,600);g.drawImage(img,0,0,600,600);const l=document.createElement('a');l.download='pix-'+(($('#pxV')||{}).value||'valor-livre')+'.png';l.href=c.toDataURL('image/png');l.click()};img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));return}
});
