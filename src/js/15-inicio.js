{
const $=s=>document.querySelector(s);
const urlOk=v=>{const s=String(v||'').trim();if(!s)return '#';if(/^(https?:|mailto:|tel:|blob:|#)/i.test(s))return s;if(/^[a-z][a-z0-9+.-]*:/i.test(s))return '#';return 'https://'+s.replace(/^\/+/,'')};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const hoje=()=>dstr(new Date());
const fd=s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'—';
const COLS=['propostas','clientes','trabalhos','pagamentos','notas','arquivos','contratos','relatorios','contas','pesquisas','agenda','posts','briefings','despesas','avaliacoes','tarefas','rv_perfis','rv_pesquisas','rv_roteiros','planos','depoimentos'];
const S={propostas:[],rv_perfis:[],rv_pesquisas:[],rv_roteiros:[],tarefas:[],despesas:[],avaliacoes:[],agenda:[],posts:[],briefings:[],clientes:[],trabalhos:[],pagamentos:[],notas:[],arquivos:[],contratos:[],relatorios:[],contas:[],pesquisas:[],config:{moeda:'BRL',nome:'Criar Araújo CRM',servicos:'Produção audiovisual, Tráfego pago, Social media, Logotipo e identidade visual, Fotografia, Edição de vídeo'}};
const ETAPAS_PAD=[['lead','Lead'],['contato','Contato feito'],['proposta','Proposta enviada'],['negociacao','Negociação'],['fechado','Cliente ativo'],['perdido','Perdido']];
const ETAPAS=ETAPAS_PAD.map(x=>x.slice());
const ETAPAS_FIXAS=new Set(['lead','fechado','perdido']); // usadas pelo sistema (novo lead, fechamento, perda)
const etapaDe=c=>{const e=(c&&c.etapa)||'lead';return ETAPAS.some(x=>x[0]===e)?e:ETAPAS[0][0]};
const ST_PAD=[['afazer','Pré-produção'],['andamento','Gravação / produção'],['revisao','Edição / revisão'],['concluido','Entregue']];
const ST=ST_PAD.map(x=>x.slice());
const stDe=t=>ST.some(s=>s[0]===t.status)?t.status:ST[0][0];
const PRI=[['baixa','Baixa'],['media','Média'],['alta','Alta']];
const MET=['Pix','Transferência','Dinheiro','Cartão','Boleto','Outro'].map(x=>[x,x]);
const ORI=['Indicação','Instagram','Site','WhatsApp','Google','Outro'].map(x=>[x,x]);
const lab=(arr,k)=>(arr.find(a=>a[0]===k)||[k,k||'—'])[1];
let fBusArq='';
let db=null,assets=null,modo='carregando',aba='trabalhos',busca='',fEtapa='',fCli='',fPag='todos',fTipo='',fPasta='';
const PASTAS=['Entregas','Logo e identidade','Fotos','Vídeos brutos','Documentos','Enviados pelo cliente'];
const pastaArq=a=>a.pasta||(a.doCliente?'Enviados pelo cliente':a.tipo==='pdf'?'Documentos':'Entregas');
const LS='crm-dados-v1';

const money=v=>{try{return new Intl.NumberFormat('pt-BR',{style:'currency',currency:S.config.moeda||'BRL',maximumFractionDigits:S.config.moeda==='PYG'?0:2}).format(+v||0)}catch(e){return (+v||0).toFixed(2)}};
const cli=id=>S.clientes.find(c=>c.id===id);
const trab=id=>S.trabalhos.find(t=>t.id===id);
const cliNome=id=>cli(id)?.nome||'Sem cliente';
const atrasado=p=>p.status!=='pago'&&p.vencimento&&p.vencimento<hoje();
const servicos=()=>String(S.config.servicos||'').split(',').map(s=>s.trim()).filter(Boolean);
const urlArq=a=>a.storage==='supa'?(SIGN[a.assetId]||''):(a.url||(a.assetId?'/_blob/'+a.assetId:a.link||''));
const logoSrc=()=>{const pd=document.getElementById('logoImg').dataset.pad;return S.config.logoPath?(SIGN[S.config.logoPath]||pd):S.config.logoId?'/_blob/'+S.config.logoId:pd};
const tipoArq=(ct,nome)=>{ct=ct||'';nome=(nome||'').toLowerCase();if(ct.startsWith('image/'))return'foto';if(ct.startsWith('video/'))return'vídeo';if(ct.includes('pdf')||nome.endsWith('.pdf'))return'pdf';if(ct.includes('html')||/\.html?$/.test(nome))return'html';return'outro'};
