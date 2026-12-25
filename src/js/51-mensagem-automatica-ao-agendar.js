/* ---------- Mensagem automática ao agendar ---------- */
const MSG_AG='Oi {nome}! 😊\n\nDeixei agendada nossa {tipo} pra {dia}, {data}{hora}{local}\n\nQualquer coisa é só me chamar por aqui!';
function msgAgenda(e){const c=cli(e.clienteId)||{};const d=new Date(e.data+'T12:00');
  const v={nome:pNome(c.responsavel||c.nome),tipo:({gravacao:'gravação',reuniao:'reunião',entrega:'entrega'})[e.tipo]||'conversa',dia:d.toLocaleDateString('pt-BR',{weekday:'long'}),data:d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}),hora:e.hora?' às '+e.hora:'',local:e.local?' em '+e.local:'',titulo:e.titulo||''};
  return String(S.config.msgAgenda||MSG_AG).replace(/\{(\w+)\}/g,(m,k)=>k in v?v[k]:m).split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean)}
F.evento.campos=(old=>()=>[...old(),['equipamentos','Equipamentos para a gravação (um por linha)','area',0,1],['roteiro','Roteiro ou link do roteiro','area',0,1],['avisar','Avisar o cliente no WhatsApp','sel',0,0,[['sim','Sim, mandar mensagem automática'],['nao','Não']]]])(F.evento.campos);
const enviarRotina=enviar;
enviar=function(){const {tipo,novo,obj}=fCtx;
  if(tipo!=='evento')return enviarRotina();
  const antes={...obj};const f={};document.querySelectorAll('#fm [name]').forEach(x=>f[x.name]=x.value.trim());
  const aberto=()=>!!document.querySelector('#fm');enviarRotina();if(aberto())return;
  if(!f.clienteId||f.avisar==='nao'||!f.data)return;
  if(!novo&&antes.data===f.data&&(antes.hora||'')===(f.hora||''))return;
  const ev={...antes,...f};
  mandarPartes(f.clienteId,msgAgenda(ev)).then(r=>toast(r==='crm'?'Cliente avisado no WhatsApp.':'Abrimos o WhatsApp com a mensagem.')).catch(err=>toast('WhatsApp: '+(err.message||err)))};
