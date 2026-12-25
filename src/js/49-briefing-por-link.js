/* ---------- Briefing por link ---------- */
const BRIEF_PAD={titulo:'BRIEFING INICIAL – CRIAR ARAÚJO',intro:'Queremos conhecer melhor sua empresa para desenvolver soluções alinhadas aos seus objetivos.',perguntas:[
 {q:'Qual é o nome da sua empresa?'},{q:'Qual é o segmento de atuação da empresa?'},{q:'Quais são os principais produtos ou serviços oferecidos?'},{q:'Há quanto tempo sua empresa está no mercado?'},{q:'Qual é o Instagram e o site da empresa (se possuir)?'},{q:'Qual é o principal diferencial da sua empresa em relação aos concorrentes?'},{q:'Quem é o público que você deseja alcançar?'},{q:'Qual é a região de atendimento da empresa?'},
 {q:'Qual é o seu principal objetivo neste momento?',ops:['Aumentar as vendas.','Atrair novos clientes.','Fortalecer a marca.','Melhorar a presença digital.','Organizar processos.','Outro.']},
 {q:'Qual é a sua maior dificuldade atualmente?'},{q:'Como os clientes chegam até sua empresa hoje?'},{q:'Já investiu em marketing digital? Como foram os resultados?'},{q:'Quais empresas ou marcas você utiliza como referência?'},{q:'O que você espera alcançar com nosso trabalho?'},{q:'Existe alguma informação importante que deveríamos saber sobre sua empresa?'}],
 rodape:'CRIAR ARAÚJO | Marketing e Tecnologia\nObrigado por dedicar alguns minutos para responder! Essas informações serão fundamentais para começarmos nosso trabalho.'};
const formBrief=()=>S.config.briefingForm||BRIEF_PAD;
pergBriefing=()=>formBrief().perguntas.map(p=>p.q);
const briefTxt=f=>f.perguntas.map(p=>p.q+(p.ops?'\n'+p.ops.map(o=>'* '+o).join('\n'):'')).join('\n');
const briefParse=t=>{const P=[];String(t).split('\n').map(x=>x.trim()).filter(Boolean).forEach(l=>{if(/^[*•-]\s*/.test(l)&&P.length){(P[P.length-1].ops=P[P.length-1].ops||[]).push(l.replace(/^[*•-]\s*/,''))}else P.push({q:l.replace(/^\d+[.)]\s*/,'')})});return P};
const tok36=()=>{const a=new Uint8Array(18);crypto.getRandomValues(a);return [...a].map(b=>b.toString(16).padStart(2,'0')).join('')};
const baseSite=()=>'https://crm.criararaujo.com.br/';
async function linkBriefCli(cid){const c=cli(cid);if(!c)return '';let t=c.briefToken;if(!t){t=tok36();await salvar('clientes',{...c,briefToken:t})}return baseSite()+'briefing.html?t='+t}
async function linkBriefGeral(){let t=S.config.briefToken;if(!t){t=tok36();await salvarConfig({briefToken:t})}return baseSite()+'briefing.html?t='+t}
abaBriefing=function(id){const Q=pergBriefing();const b=S.briefings.find(x=>x.clienteId===id)||{};const R=b.respostas||{};
  return `<div class="pn"><h3>Briefing ${b.respondidoEm?`<span class="tag ok">respondido pelo cliente em ${esc(fd(b.respondidoEm.slice(0,10)))}</span>`:b.atualizado?`<span class="sm mu">atualizado ${esc(fd(b.atualizado.slice(0,10)))}</span>`:'<span class="tag">ainda não respondido</span>'}</h3>
  <div class="bar" style="margin:-4px 0 12px"><button class="btn" data-act="br-wa" data-cli="${esc(id)}">Mandar link no WhatsApp</button><button class="btn g" data-act="br-link" data-cli="${esc(id)}">Copiar link do briefing</button></div>
  <form id="brF" class="fm" style="grid-template-columns:1fr">${Q.map((q,i)=>`<label>${i+1}. ${esc(q)}<textarea name="q${i}">${esc(R[q]||'')}</textarea></label>`).join('')}</form>
  <div class="bar" style="justify-content:flex-end;margin-top:8px"><button class="btn g" data-act="br-salvar" data-cli="${esc(id)}">Salvar alterações</button></div></div>`};
