/* ================= MENU DO CELULAR ================= */
const MAIS=[['hoje','Hoje'],['instagram','Instagram'],['radar','Radar Viral'],['agenda','Agenda'],['posts','Calendário de posts'],['funil','Funil de vendas'],['kanban','Kanban'],['prospeccao','Prospecção'],['pagamentos','Pagamentos'],['lucro','Lucro e despesas'],['agente','Agente IA'],['modelos','Modelos por nicho'],['contratos','Contratos'],['contas','Contas dos clientes'],['relatorios','Relatórios'],['arquivos','Arquivos'],['ia','Criar IA'],['ajustes','Configurações']];
function abrirMais(){abrir(`<h2>Menu</h2><div class="maisg">${MAIS.map(([k,l])=>`<a href="#${k}" class="mais" data-act="fechar-nav">${document.querySelector('#nav a[data-v="'+k+'"] svg')?.outerHTML||''}<span>${esc(l)}</span></a>`).join('')}</div><div class="ft"><button class="btn g" data-act="fechar">Fechar</button></div>`)}
function abrirNovo(){abrir(`<h2>Adicionar</h2><div class="maisg"><button class="mais" data-act="novo-cliente">＋<span>Cliente</span></button><button class="mais" data-act="novo-trab">＋<span>Trabalho</span></button><button class="mais" data-act="novo-pag">＋<span>Pagamento</span></button><a class="mais" href="#contratos" data-act="fechar-nav">＋<span>Contrato</span></a><a class="mais" href="#prospeccao" data-act="fechar-nav">＋<span>Prospectar leads</span></a><button class="mais" data-act="nova-conta">＋<span>Conta de cliente</span></button></div><div class="ft"><button class="btn g" data-act="fechar">Fechar</button></div>`)}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='m-mais'){e.preventDefault();abrirMais()}
  if(a==='m-novo'){e.preventDefault();abrirNovo()}
  if(a==='fechar-nav'){e.preventDefault();const hr=el.getAttribute('href');fechar();if(hr)location.hash=hr}
},true);
function processarAssinatura(file){return new Promise((ok,er)=>{const img=new Image(),u=URL.createObjectURL(file);
  img.onload=()=>{const W=img.naturalWidth,H=img.naturalHeight,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');x.drawImage(img,0,0);const d=x.getImageData(0,0,W,H),p=d.data;let x0=W,y0=H,x1=0,y1=0;
    for(let i=0;i<W*H;i++){const a=p[i*4+3]/255,ink=a*Math.max(0,Math.min(1,(255-(p[i*4]+p[i*4+1]+p[i*4+2])/3)/255*1.3)),A=ink>.06?ink:0;p[i*4]=15;p[i*4+1]=20;p[i*4+2]=55;p[i*4+3]=Math.round(A*255);if(A){const xx=i%W,yy=(i/W)|0;if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(yy<y0)y0=yy;if(yy>y1)y1=yy}}
    URL.revokeObjectURL(u);if(x1<=x0||y1<=y0){er(new Error('Não encontrei a assinatura na imagem.'));return}
    x.putImageData(d,0,0);const pd=8;x0=Math.max(0,x0-pd);y0=Math.max(0,y0-pd);x1=Math.min(W-1,x1+pd);y1=Math.min(H-1,y1+pd);
    const h2=140,w2=Math.max(1,Math.round((x1-x0)*h2/(y1-y0))),o=document.createElement('canvas');o.width=w2;o.height=h2;o.getContext('2d').drawImage(cv,x0,y0,x1-x0,y1-y0,0,0,w2,h2);ok(o.toDataURL('image/png'))};
  img.onerror=()=>{URL.revokeObjectURL(u);er(new Error('Imagem inválida.'))};img.src=u})}
function ajustarPapel(){document.querySelectorAll('.pv .paper').forEach(p=>{p.classList.remove('fluido');const w=p.parentElement.clientWidth;p.style.zoom=w&&w<794?(w/794).toFixed(4):''})}
let rzT;window.addEventListener('resize',()=>{clearTimeout(rzT);rzT=setTimeout(ajustarPapel,120)});
