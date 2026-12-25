/* ================= PROSPECÇÃO (dados reais do OpenStreetMap, sem chave) ================= */
const NICHOS=[
 ['Barbearias e salões de beleza',['shop:hairdresser','shop:beauty'],['barbearia','salão','cabeleireiro','studio','beauty','hair']],
 ['Clínicas de estética',['shop:beauty','shop:cosmetics'],['estética','clínica','beauty','spa','studio','depilação']],
 ['Restaurantes',['amenity:restaurant'],['restaurante','cozinha','grill','pizzaria','sushi','churrascaria']],
 ['Hamburguerias e lanchonetes',['amenity:fast_food'],['burger','hamburgueria','lanches','lanchonete','pastel','açaí']],
 ['Cafés e padarias',['amenity:cafe','shop:bakery','shop:pastry'],['café','padaria','panificadora','doceria','confeitaria','coffee']],
 ['Bares',['amenity:bar','amenity:pub'],['bar','boteco','pub','choperia','cervejaria']],
 ['Academias e estúdios',['leisure:fitness_centre','leisure:sports_centre'],['academia','fitness','crossfit','studio','pilates','gym']],
 ['Dentistas',['amenity:dentist','healthcare:dentist'],['odonto','dentista','sorriso','clínica','oral']],
 ['Clínicas e consultórios',['amenity:clinic','amenity:doctors','healthcare:physiotherapist'],['clínica','consultório','centro','saúde','fisioterapia']],
 ['Pet shops e veterinários',['shop:pet','amenity:veterinary'],['pet','veterinária','agropet','dog','animal']],
 ['Imobiliárias',['office:estate_agent'],['imobiliária','imóveis','corretor','negócios']],
 ['Advogados',['office:lawyer'],['advogados','advocacia','escritório','jurídico']],
 ['Contabilidade',['office:accountant','office:tax_advisor'],['contabilidade','contábil','escritório','assessoria']],
 ['Lojas de roupas e calçados',['shop:clothes','shop:shoes','shop:boutique'],['moda','store','boutique','calçados','loja','fashion']],
 ['Óticas e joalherias',['shop:optician','shop:jewelry'],['ótica','óculos','joias','joalheria']],
 ['Oficinas e autopeças',['shop:car_repair','shop:car_parts','shop:tyres'],['auto','oficina','mecânica','pneus','center','car']],
 ['Móveis e decoração',['shop:furniture','shop:interior_decoration','shop:kitchen'],['móveis','decoração','planejados','casa','design']],
 ['Hotéis e pousadas',['tourism:hotel','tourism:guest_house','tourism:hostel'],['hotel','pousada','hostel','inn','flat']],
 ['Escolas e cursos',['amenity:school','amenity:language_school','amenity:driving_school'],['escola','colégio','idiomas','autoescola','curso','instituto']],
 ['Mercados e conveniências',['shop:supermarket','shop:convenience','shop:greengrocer'],['mercado','supermercado','empório','conveniência','hortifruti']],
 ['Farmácias',['amenity:pharmacy'],['farmácia','drogaria','droga']],
 ['Floriculturas e presentes',['shop:florist','shop:gift'],['flores','floricultura','presentes','gift']],
 ['Construção e materiais',['shop:hardware','shop:doityourself','shop:paint','shop:trade'],['materiais','construção','tintas','ferragens','home']],
 ['Personalizado (buscar por nome)',null,null]
];
let prosp={nicho:NICHOS[0][0],cidade:'Campinas, SP',termo:'',soTel:false,leads:[],busy:false,iaBusy:false,erro:'',sel:new Set(),info:''};
try{const s=JSON.parse(localStorage.getItem('crm-prosp')||'null');if(s){Object.assign(prosp,s,{busy:false,iaBusy:false,sel:new Set()})}}catch(e){}
const salvarProsp=()=>{try{const {sel,busy,iaBusy,...r}=prosp;localStorage.setItem('crm-prosp',JSON.stringify(r))}catch(e){}};
const jaNoCRM=l=>S.clientes.some(c=>norm(c.nome)===norm(l.nome)||(c.empresa&&norm(c.empresa)===norm(l.nome)));
function telWa(t){let d=String(t||'').split(/[;,/]/)[0].replace(/\D/g,'');if(!d)return '';if(d.startsWith('0'))d=d.replace(/^0+/,'');if(!d.startsWith('55')&&(d.length===10||d.length===11))d='55'+d;return d.length>=12?d:''}
function oportunidades(l){const o=[];if(!l.site)o.push('Sem site');if(!l.instagram)o.push('Instagram não encontrado');if(!l.telefone&&!l.whatsapp)o.push('Sem telefone público');if(l.site&&l.instagram)o.push('Presença digital ativa → tráfego pago');return o}
function servicoSugerido(l){if(!l.site)return 'Criação de site';if(!l.instagram)return 'Social media';return 'Tráfego pago'}
function msgPadrao(l){const nome=(emp().rep||'Kauan').split(' ')[0];const s=l.servico||servicoSugerido(l);
  return `Olá! Tudo bem? Aqui é o ${nome}, da Criar Araújo, agência de marketing e audiovisual de Campinas. Conheci a ${l.nome} e vi uma oportunidade de atrair mais clientes com ${s.toLowerCase()}. Posso te mandar uma ideia rápida, sem compromisso?`}
async function buscarLeads(){
  if(prosp.busy)return;prosp.busy=true;prosp.erro='';prosp.info='Localizando a cidade…';render();
  try{
    const n=NICHOS.find(x=>x[0]===prosp.nicho)||NICHOS[0];
    if(!n[1]&&!prosp.termo.trim())throw new Error('Digite o nome ou palavra para buscar.');
    const g=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=pt-BR&q='+encodeURIComponent(prosp.cidade+', Brasil')).then(r=>{if(!r.ok)throw new Error('busca da cidade falhou ('+r.status+')');return r.json()});
    if(!g.length)throw new Error('Cidade ou bairro não encontrado. Tente "Bairro, Cidade, UF".');
    const lugar=g[0],bb=(lugar.boundingbox||[]).map(Number);
    let bbox=bb.length===4?[bb[2],bb[0],bb[3],bb[1]]:[+lugar.lon-.06,+lugar.lat-.06,+lugar.lon+.06,+lugar.lat+.06];
    if(bbox[2]-bbox[0]<.02){const cx=(bbox[0]+bbox[2])/2,cy=(bbox[1]+bbox[3])/2;bbox=[cx-.02,cy-.02,cx+.02,cy+.02]}
    const nomeLugar=lugar.display_name.split(',').slice(0,2).join(',');
    prosp.info='Procurando empresas em '+nomeLugar+'…';render();
    const termos=n[2]||[prosp.termo.trim()];const tags=n[1]||[];
    const urls=termos.map(t=>'https://photon.komoot.io/api/?limit=50&bbox='+bbox.map(x=>x.toFixed(5)).join(',')+'&q='+encodeURIComponent(t)+tags.map(x=>'&osm_tag='+encodeURIComponent(x)).join(''));
    const res=await Promise.all(urls.map(u=>fetch(u).then(r=>r.ok?r.json():{features:[]}).catch(()=>({features:[]}))));
    const mapa=new Map();
    res.forEach(r=>(r.features||[]).forEach(f=>{const pp=f.properties||{};if(!pp.name||!pp.osm_id)return;const k=pp.osm_type+pp.osm_id;if(!mapa.has(k))mapa.set(k,{pp,coord:(f.geometry||{}).coordinates||[]})}));
    if(!mapa.size){prosp.leads=[];prosp.info='Nenhuma empresa encontrada. Tente outro nicho, bairro ou cidade vizinha.';salvarProsp();prosp.busy=false;render();return}
    prosp.info=`Encontrei ${mapa.size} empresas. Buscando telefones, sites e Instagram…`;render();
    const ids={N:[],W:[]};[...mapa.values()].forEach(({pp})=>{if(ids[pp.osm_type])ids[pp.osm_type].push(pp.osm_id)});
    const det={};
    const lote=async(tipo,plural,lista)=>{for(let i=0;i<lista.length;i+=100){const part=lista.slice(i,i+100);try{const j=await fetch(`https://api.openstreetmap.org/api/0.6/${plural}.json?${plural}=${part.join(',')}`).then(r=>r.ok?r.json():{elements:[]});(j.elements||[]).forEach(e=>det[tipo+e.id]=e.tags||{})}catch(x){}}};
    await Promise.all([lote('N','nodes',ids.N),lote('W','ways',ids.W)]);
    const vistos=new Set();
    const leads=[...mapa.entries()].map(([k,{pp,coord}])=>{const t=det[k]||{};const site=t.website||t['contact:website']||t.url||'';const ig=t['contact:instagram']||t.instagram||(/instagram\.com/i.test(site)?site:'');
      return {oid:k,nome:t.name||pp.name,telefone:t.phone||t['contact:phone']||t['contact:mobile']||t.mobile||'',whatsapp:t['contact:whatsapp']||'',site:/instagram\.com/i.test(site)?'':site,instagram:ig,facebook:t['contact:facebook']||t.facebook||'',email:t.email||t['contact:email']||'',
        endereco:[[pp.street||t['addr:street'],pp.housenumber||t['addr:housenumber']].filter(Boolean).join(', '),pp.district||pp.locality||t['addr:suburb']].filter(Boolean).join(' – '),cidade:pp.city||t['addr:city']||nomeLugar.split(',')[0],horario:t.opening_hours||'',lat:coord[1],lon:coord[0]}})
      .filter(l=>l.nome&&!vistos.has(norm(l.nome))&&vistos.add(norm(l.nome)));
    leads.forEach(l=>{l.oport=oportunidades(l);l.servico=servicoSugerido(l);l.score=(l.telefone||l.whatsapp?4:0)+(!l.site?3:0)+(!l.instagram?2:0)+(l.email?1:0)});
    leads.sort((a,b)=>b.score-a.score||a.nome.localeCompare(b.nome));
    prosp.leads=leads;prosp.sel=new Set();prosp.info=`${leads.length} empresas encontradas em ${nomeLugar} (${leads.filter(l=>l.telefone||l.whatsapp).length} com telefone).`;
    salvarProsp();
  }catch(e){prosp.erro=(e.message||String(e)).includes('Failed to fetch')?(window.claude?'A prospecção busca dados no mapa e funciona no site/app do CRM (aqui no Claude a internet externa é bloqueada).':'Sem conexão com o servidor de mapas. Tente de novo.'):(e.message||String(e));prosp.info=''}
  prosp.busy=false;render();
}
async function qualificarIA(){
  if(prosp.iaBusy)return;const alvo=(prosp.sel.size?prosp.leads.filter(l=>prosp.sel.has(l.oid)):prosp.leads.filter(l=>!l.ia)).slice(0,20);
  if(!alvo.length){toast('Nada para analisar.');return}
  prosp.iaBusy=true;render();
  try{
    const lista=alvo.map(l=>({id:l.oid,nome:l.nome,telefone:!!(l.telefone||l.whatsapp),site:l.site||null,instagram:l.instagram||null,facebook:!!l.facebook,bairro:l.endereco||''}));
    const sys=`Você é o agente de prospecção da Criar Araújo, agência de ${emp().cidade} que oferece: ${servicos().join(', ')}. Responda APENAS com JSON válido.`;
    const txt=await iaChamar([{role:'user',content:`Nicho: ${prosp.nicho}${prosp.termo?' ('+prosp.termo+')':''}. Cidade: ${prosp.cidade}.
Para cada empresa abaixo, avalie a chance de virar cliente (nota 1 a 10, considerando a presença digital: sem site/Instagram = mais oportunidade; com telefone = mais fácil de contatar), diga a principal oportunidade em 1 frase, o serviço mais indicado da lista e escreva uma primeira mensagem de WhatsApp curta (até 350 caracteres), educada, personalizada pelo nome e nicho, assinada por ${(emp().rep||'Kauan').split(' ')[0]} da Criar Araújo, sem prometer resultados e sem inventar fatos sobre a empresa.
Formato: {"leads":[{"id":"...","nota":7,"oportunidade":"...","servico":"...","mensagem":"..."}]}
Empresas: ${JSON.stringify(lista)}`}],{system:sys,max:6000,formato:'json'});
    const res=lerJSON(txt);const arr=Array.isArray(res)?res:(res&&res.leads)||[];
    let n=0;arr.forEach(x=>{const l=prosp.leads.find(y=>y.oid===x.id);if(l){l.ia=true;if(x.nota)l.nota=+x.nota;if(x.oportunidade)l.oportIA=x.oportunidade;if(x.servico)l.servico=x.servico;if(x.mensagem)l.msg=x.mensagem;n++}});
    prosp.leads.sort((a,b)=>(b.nota||0)-(a.nota||0)||b.score-a.score);
    salvarProsp();toast(n?`IA analisou ${n} empresa(s).`:'A IA não devolveu análises. Tente de novo.');
  }catch(e){toast('IA: '+(e.message||e))}
  prosp.iaBusy=false;render();
}
function leadParaCRM(l){
  if(jaNoCRM(l))return null;
  const links=[l.site&&'Site: '+l.site,l.instagram&&'Instagram: '+l.instagram,l.facebook&&'Facebook: '+l.facebook].filter(Boolean).join('\n');
  const o={id:uid(),criado:new Date().toISOString(),nome:l.nome,empresa:l.nome,telefone:l.whatsapp||l.telefone||'',email:l.email||'',endereco:l.endereco||'',cidade:l.cidade||'',origem:'Prospecção',etapa:'lead',tags:'prospecção, '+prosp.nicho.toLowerCase(),
    obs:[`Prospectado em ${fd(hoje())} – ${prosp.nicho}.`,l.oportIA||(l.oport||[]).join(' · '),'Serviço sugerido: '+(l.servico||servicoSugerido(l)),links,'Mensagem sugerida:\n'+(l.msg||msgPadrao(l))].filter(Boolean).join('\n\n')};
  salvar('clientes',o);
  if(l.instagram)salvar('contas',{id:uid(),clienteId:o.id,plataforma:'Instagram',usuario:String(l.instagram).replace(/^https?:\/\/(www\.)?instagram\.com\//i,'@').replace(/\/$/,''),link:/^https:/.test(l.instagram)?l.instagram:'',criado:o.criado});
  if(l.site)salvar('contas',{id:uid(),clienteId:o.id,plataforma:'Site / hospedagem',usuario:l.site,link:/^https:/.test(l.site)?l.site:'',criado:o.criado});
  return o;
}
function vProspeccao(){
  const L=prosp.leads.filter(l=>!prosp.soTel||l.telefone||l.whatsapp);
  const pers=prosp.nicho===NICHOS[NICHOS.length-1][0];
  return `<div class="hd"><div><h2>Prospecção</h2><p>Escolha o nicho e a cidade: o agente encontra empresas reais no mapa, analisa a presença digital, escreve a primeira mensagem e coloca os leads no seu funil.</p></div></div>
  <div class="pn prf"><form id="prForm" class="fm">
    <label>Nicho<select id="prNicho">${opts(NICHOS.map(n=>[n[0],n[0]]),prosp.nicho)}</select></label>
    <label>Cidade ou bairro<input id="prCid" data-keep value="${esc(prosp.cidade)}" placeholder="ex.: Cambuí, Campinas, SP"></label>
    ${pers?`<label class="full">Palavra no nome<input id="prTermo" data-keep value="${esc(prosp.termo)}" placeholder="ex.: pizzaria, studio, tattoo"></label>`:''}
    <div class="full bar"><button class="btn" type="submit"${prosp.busy?' disabled':''}>${prosp.busy?'Buscando…':'Buscar empresas'}</button>${prosp.leads.length?`<button class="btn g" type="button" data-act="pr-ia"${prosp.iaBusy||!iaOk()?' disabled':''}>${prosp.iaBusy?'IA analisando…':'✦ Agente IA: analisar e escrever mensagens'}</button>`:''}</div>
  </form>${prosp.info?`<p class="sm mu" style="margin:10px 0 0">${esc(prosp.info)}</p>`:''}${prosp.erro?`<p class="sm" style="color:var(--bad);margin:10px 0 0">${esc(prosp.erro)}</p>`:''}</div>
  ${prosp.leads.length?`<div class="bar prb"><label class="ck2 sm"><input type="checkbox" id="prSoTel"${prosp.soTel?' checked':''}> Só com telefone</label><span class="sm mu">${prosp.sel.size} selecionada(s)</span><button class="btn g s" data-act="pr-todos">${prosp.sel.size?'Limpar seleção':'Selecionar todas'}</button><button class="btn s" data-act="pr-add-sel"${prosp.sel.size?'':' disabled'}>Levar selecionadas ao CRM</button><button class="btn s g" data-act="ag-prosp-sel"${prosp.sel.size?'':' disabled'}>🤖 Mandar ao agente</button></div>
  <div class="leads">${L.map(l=>{const no=jaNoCRM(l),wa=telWa(l.whatsapp||l.telefone),msg=l.msg||msgPadrao(l);const mapa='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(l.nome+' '+(l.cidade||prosp.cidade));
    return `<div class="lead${prosp.sel.has(l.oid)?' on':''}"><div class="lt"><label class="ck2"><input type="checkbox" data-pr="${esc(l.oid)}"${prosp.sel.has(l.oid)?' checked':''}${no?' disabled':''}></label><div style="flex:1"><b>${esc(l.nome)}</b><div class="sm mu">${esc(l.endereco||l.cidade||'')}</div></div>${l.nota?`<span class="nota">${esc(l.nota)}/10</span>`:''}</div>
    <div class="meta">${l.telefone||l.whatsapp?`<span class="tag ok">${esc(l.whatsapp||l.telefone)}</span>`:'<span class="tag">sem telefone</span>'}${l.site?'<span class="tag">tem site</span>':'<span class="tag wa">sem site</span>'}${l.instagram?'<span class="tag">Instagram</span>':''}<span class="tag pri">${esc(l.servico||'')}</span></div>
    ${l.oportIA?`<p class="sm" style="margin:8px 0 0">${esc(l.oportIA)}</p>`:''}
    <details class="sm"><summary>Mensagem sugerida${l.msg?' (IA)':''}</summary><p style="white-space:pre-wrap;margin:6px 0">${esc(msg)}</p></details>
    <div class="bar" style="margin-top:8px">${no?'<span class="tag ok">✓ já está no CRM</span>':`<button class="btn s" data-act="pr-add" data-id="${esc(l.oid)}">+ CRM</button>`}${wa?`<a class="btn g s" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a>`:''}${/^https:\/\//i.test(l.site)?`<a class="btn g s" href="${esc(urlOk(l.site))}" target="_blank" rel="noopener">Site</a>`:''}<a class="btn g s" href="${esc(urlOk(mapa))}" target="_blank" rel="noopener">Mapa</a></div></div>`}).join('')}</div>
  <p class="sm mu">Dados do OpenStreetMap: nem toda empresa tem telefone ou Instagram cadastrado. Confira no mapa antes de entrar em contato.</p>`
  :(!prosp.busy&&!prosp.erro?'<div class="empty">Escolha um nicho e uma cidade e clique em “Buscar empresas”.</div>':'')}`;
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='pag-aba'){pagAba=el.dataset.k;if(rota()==='recibos'&&pagAba==='lanc')location.hash='#pagamentos';else render()}
  if(a==='pr-ia')qualificarIA();
  if(a==='pr-add'){const l=prosp.leads.find(x=>x.oid===el.dataset.id);if(l){const o=leadParaCRM(l);toast(o?'Lead adicionado ao funil: '+l.nome:'Essa empresa já está no CRM.')}}
  if(a==='pr-add-sel'){let n=0;prosp.leads.filter(l=>prosp.sel.has(l.oid)).forEach(l=>{if(leadParaCRM(l))n++});prosp.sel=new Set();render();toast(n+' lead(s) levados ao funil de vendas.')}
  if(a==='pr-todos'){if(prosp.sel.size)prosp.sel=new Set();else prosp.leads.filter(l=>(!prosp.soTel||l.telefone||l.whatsapp)&&!jaNoCRM(l)).forEach(l=>prosp.sel.add(l.oid));render()}
});
document.addEventListener('change',e=>{const t=e.target;
  if(t.dataset&&t.dataset.eqok){const ev=S.agenda.find(x=>x.id===t.dataset.eqok);if(ev){const ok={...(ev.eqOk||{})};ok[t.dataset.i]=t.checked;salvar('agenda',{...ev,eqOk:ok});const h=t.closest('.pn')&&t.closest('.pn').querySelector('h3 span');if(h){const tot=t.closest('.pn').querySelectorAll('[data-eqok]'),n=[...tot].filter(x=>x.checked).length;h.textContent=n+'/'+tot.length}}}
  if(t.dataset&&t.dataset.pr){t.checked?prosp.sel.add(t.dataset.pr):prosp.sel.delete(t.dataset.pr);render()}
  if(t.id==='prNicho'){prosp.nicho=t.value;render()}
  if(t.id==='prSoTel'){prosp.soTel=t.checked;render()}
});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='prCid')prosp.cidade=t.value;if(t.id==='prTermo')prosp.termo=t.value});
document.addEventListener('submit',e=>{if(e.target.id==='prForm'){e.preventDefault();buscarLeads()}});
ACOES.prospectar=a=>{const n=NICHOS.find(x=>norm(x[0]).includes(norm(a.nicho||'').split(' ')[0]));if(n)prosp.nicho=n[0];else{prosp.nicho=NICHOS[NICHOS.length-1][0];prosp.termo=a.nicho||''}if(a.cidade)prosp.cidade=a.cidade;setTimeout(buscarLeads,50);return {txt:'Prospecção iniciada: '+(a.nicho||prosp.nicho)+' em '+prosp.cidade,go:'prospeccao'}};
