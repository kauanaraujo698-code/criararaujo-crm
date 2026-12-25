/* ---------- render ---------- */
function rota(){return (location.hash||'#painel').slice(1)}
const GRUPOS={funil:[['funil','Funil'],['kanban','Kanban'],['prospeccao','Prospecção'],['whatsapp','WhatsApp'],['agente','Agente IA'],['site','Leads do site'],['marketing','Marketing da agência'],['modelos','Modelos por nicho']],clientes:[['clientes','Clientes'],['contratos','Contratos'],['planos','Planos mensais'],['pagamentos','Pagamentos'],['lucro','Lucro e despesas'],['contas','Contas dos clientes'],['posts','Calendário de posts']]};
let ultMain='',renderPend=false,mainSujo=false,mainObs=null;document.addEventListener('visibilitychange',()=>{if(!document.hidden&&renderPend){renderPend=false;render()}});
