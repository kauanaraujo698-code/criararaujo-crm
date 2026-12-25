/* ================= EXTENSÕES: contratos, relatórios, contas, recibos, IA ================= */
const EMP_PAD={razao:'Criar Araújo',nome:'Criar Araújo – Kauan Araujo Meira (responsável)',doc:'CNPJ 68.597.501/0001-30',cnpj:'CNPJ 68.597.501/0001-30',cnpjNum:'68.597.501/0001-30',end:'',tel:'(19) 99339-2003',cpfRep:'',rep:'Kauan Araujo Meira',contato:'criararaujo.com.br',cidade:'Campinas/SP'};
const emp=()=>({...EMP_PAD,...(S.config.empresa||{})});
const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const dataExt=s=>{const d=s?new Date(String(s).slice(0,10)+'T12:00'):new Date();return d.getDate()+' de '+MESES[d.getMonth()]+' de '+d.getFullYear()};
const num2=v=>(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const SYM={BRL:'R$',PYG:'₲',USD:'US$',EUR:'€',ARS:'$'};
const sym=()=>SYM[S.config.moeda]||'R$';
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
const nomeArq=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w .-]+/g,'').replace(/\s+/g,' ').trim();
const docSrc=()=>{try{return logoSrc()}catch(e){return ''}};

function extenso(v){
  const U=['','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','catorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
  const D=['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
  const C=['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
  const a999=n=>{if(!n)return'';if(n===100)return'cem';const p=[],c=Math.floor(n/100),r=n%100;if(c)p.push(C[c]);if(r){if(r<20)p.push(U[r]);else{const d=Math.floor(r/10),u=r%10;p.push(u?D[d]+' e '+U[u]:D[d])}}return p.join(' e ')};
  const inteiro=n=>{if(!n)return'zero';const g=[[Math.floor(n/1e9),' bilhão',' bilhões'],[Math.floor(n%1e9/1e6),' milhão',' milhões'],[Math.floor(n%1e6/1e3),' mil',' mil'],[n%1e3,'','']].filter(x=>x[0]);
    const parts=g.map(([q,s1,s2])=>s1===' mil'&&q===1?'mil':a999(q)+(q>1?s2:s1));const last=g[g.length-1][0];
    if(parts.length===1)return parts[0];const fim=parts.pop();return parts.join(' ')+((last<100||last%100===0)?' e ':' ')+fim};
  const nomes={BRL:['real','reais',1],PYG:['guarani','guaranis',0],USD:['dólar','dólares',1],EUR:['euro','euros',1],ARS:['peso','pesos',1]}[S.config.moeda||'BRL']||['real','reais',1];
  const tot=Math.round((+v||0)*100),r=Math.floor(tot/100),c=nomes[2]?tot%100:0;
  const R=r?inteiro(r)+((r%1e6===0&&r>=1e6)?' de ':' ')+(r===1?nomes[0]:nomes[1]):'';const Cc=c?a999(c)+(c===1?' centavo':' centavos'):'';
  return R&&Cc?R+' e '+Cc:(R||Cc||'zero '+nomes[1]);
}
