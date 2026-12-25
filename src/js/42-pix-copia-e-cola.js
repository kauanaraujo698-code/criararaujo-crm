/* ---------- Pix copia e cola ---------- */
function chavePix(k){k=String(k||'').trim();if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k))return k.toLowerCase();if(k.includes('@'))return k.toLowerCase();if(/^\+/.test(k))return '+'+k.replace(/\D/g,'');const d=k.replace(/\D/g,'');if(/[()]/.test(k)||(/\s/.test(k)&&d.length>=10&&d.length<=11))return '+55'+d;if(d.length===11||d.length===14)return d;return k}
function crc16(s){let c=0xFFFF;for(let i=0;i<s.length;i++){c^=s.charCodeAt(i)<<8;for(let j=0;j<8;j++)c=c&0x8000?(c<<1)^0x1021:c<<1;c&=0xFFFF}return c.toString(16).toUpperCase().padStart(4,'0')}
function pixCopiaCola(valor,txid){const E=emp();if(!E.pix)return '';
  const f=(id,v)=>id+String(v.length).padStart(2,'0')+v;const tx=semAc(txid||'CRM').replace(/[^A-Za-z0-9]/g,'').slice(0,25)||'CRM';
  const p=f('00','01')+f('26',f('00','br.gov.bcb.pix')+f('01',chavePix(E.pix)))+f('52','0000')+f('53','986')+(valor?f('54',(+valor).toFixed(2)):'')+f('58','BR')+f('59',semAc(E.pixNome||E.razao||'Criar Araujo').toUpperCase().slice(0,25))+f('60',semAc(E.pixCidade||'Campinas').toUpperCase().slice(0,15))+f('62',f('05',tx))+'6304';
  return p+crc16(p)}
async function reciboAuto(p){const c=cli(p.clienteId);if(!c)return;const chatId=waChatDo(c.id);if(!chatId){toast('Recibo não enviado: '+c.nome+' está sem WhatsApp cadastrado.');return}
  try{await chamarFn('documentos',{tipo:'recibo',pagamentoId:p.id,chatId,legenda:`Oi ${pNome(c.responsavel||c.nome)}! Recebemos o seu pagamento de ${money(p.valor)}${p.descricao?' ('+p.descricao+')':''}. Obrigado! 🙏 Segue o recibo.`});
    await salvarB('pagamentos',{...S.pagamentos.find(x=>x.id===p.id)||p,reciboEnviado:new Date().toISOString()});toast('Recibo enviado no WhatsApp de '+c.nome+'.')}
  catch(e){toast('Não consegui enviar o recibo: '+(e.message||e))}}
async function mandarPartes(cid,partes){for(let i=0;i<partes.length;i++){if(i)await new Promise(r=>setTimeout(r,900));const r=await waMandar(cid,partes[i]);if(r==='wa.me')return 'wa.me'}return 'crm'}
async function cobrar(p){const c=cli(p.clienteId);if(!c)return;
  const pix=pixCopiaCola(p.valor,p.id);
  const partes=[`Oi ${pNome(c.responsavel||c.nome)}, tudo certo? 😊`,`Passando pra lembrar do pagamento ${p.descricao?'de '+p.descricao:''} (${money(p.valor)})${p.vencimento?(atrasado(p)?', que venceu dia '+fd(p.vencimento):', vence dia '+fd(p.vencimento)):''}`];
  if(pix)partes.push('Segue o Pix copia e cola 👇\n'+pix);
  try{await mandarPartes(c.id,partes);toast(pix?'Cobrança enviada.':'Cobrança enviada. Cadastre sua chave Pix em Ajustes para mandar o Pix junto.')}catch(e){toast('WhatsApp: '+(e.message||e))}}
async function avisarPago(p){const c=cli(p.clienteId);if(!c)return;
  try{await mandarPartes(c.id,[`Recebi aqui o pagamento de ${money(p.valor)} ✅`,`Obrigado, ${pNome(c.responsavel||c.nome)}! 🙏 Se precisar do recibo é só falar`]);toast('Mensagem enviada.')}catch(e){toast('WhatsApp: '+(e.message||e))}}
