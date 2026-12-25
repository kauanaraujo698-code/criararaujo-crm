/* ================= ROTINA: Hoje, Agenda, Posts, Mensalidades, Cobrança, Briefing ================= */
const fmtD=d=>dstr(d);
const addDias=(n,base)=>{const d=new Date((base||hoje())+'T12:00');d.setDate(d.getDate()+n);return fmtD(d)};
const pNome=n=>String(n||'').trim().split(/\s+/)[0]||'';
const semAc=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'');
TIT.evento='compromisso';TIT.post='post';
const TIPOS_EV=[['gravacao','Gravação'],['reuniao','Reunião'],['entrega','Entrega'],['outro','Outro']];
const REDES=[['Instagram','Instagram'],['Facebook','Facebook'],['TikTok','TikTok'],['YouTube','YouTube'],['LinkedIn','LinkedIn'],['Google','Google']];
const FORMATOS=[['Feed','Feed'],['Carrossel','Carrossel'],['Reels','Reels'],['Stories','Stories'],['Vídeo','Vídeo']];
const ST_POST=[['ideia','Ideia'],['producao','Em produção'],['aprovacao','Aguardando aprovação'],['ajustar','Ajustar'],['aprovado','Aprovado'],['publicado','Publicado']];
const cliOpts=()=>S.clientes.map(c=>[c.id,c.nome]).sort((a,b)=>a[1].localeCompare(b[1]));
F.evento={t:'evento',campos:()=>[['titulo','Título*','text',1,1],['tipo','Tipo','sel',0,0,TIPOS_EV],['clienteId','Cliente','sel',0,0,cliOpts(),'—'],['data','Data*','date',1],['hora','Hora','time'],['duracao','Duração (min)','number'],['local','Local','text',0,1],['obs','Observações','area',0,1]]};
F.post={t:'post',campos:()=>[['clienteId','Cliente*','sel',1,1,cliOpts(),'Escolha…'],['data','Data de publicação*','date',1],['rede','Rede','sel',0,0,REDES],['formato','Formato','sel',0,0,FORMATOS],['titulo','Tema / título*','text',1,1],['legenda','Legenda','area',0,1],['link','Link da arte ou vídeo (https://…)','text',0,1],['status','Status','sel',0,0,ST_POST],['hora','Horário de publicação','time'],['quemPublica','Quem publica','sel',0,0,[['eu','Eu (Criar Araújo)'],['cliente','O próprio cliente']]],['lembrar','Lembrete no dia','sel',0,0,[['sim','Sim, avisar no WhatsApp'],['nao','Não']]],['comentario','Comentário do cliente','area',0,1]]};
const enviarBase=enviar;
enviar=function(){const {tipo,novo}=fCtx;
  if(tipo!=='evento'&&tipo!=='post')return enviarBase();
  const o={...fCtx.obj};let erro='';
  $('#fm').querySelectorAll('[name]').forEach(el=>{let v=el.value.trim();if(el.type==='number')v=v===''?'':+v;o[el.name]=v;if(el.required&&(v===''||v==null))erro='Preencha os campos com *.'});
  if(o.link&&!/^https:\/\//i.test(o.link))erro='O link precisa começar com https://';
  if(erro){$('#ferr').textContent=erro;return}
  if(novo){o.id=uid();o.criado=new Date().toISOString()}
  if(tipo==='post'&&!o.status)o.status='ideia';
  salvar(tipo==='evento'?'agenda':'posts',o);fechar();toast(tipo==='evento'?'Compromisso salvo.':'Post salvo.')};
