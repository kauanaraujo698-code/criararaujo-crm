# Gera supabase/functions/documentos/modelos.js a partir do index.html (modelos de contrato idênticos ao CRM)
import re,sys,os
R=os.path.dirname(os.path.abspath(__file__))+'/..'
L=open(R+'/index.html',encoding='utf-8').read().split('\n')
def idx(pref):
  for i,l in enumerate(L):
    if l.startswith(pref):return i
  raise SystemExit('marcador não achado: '+pref)
a=idx('function extenso(v){');b=idx('/* ---------- carregar biblioteca')
c=idx('const hojeD=');d=idx('/* ---------- aba Contratos')
ext='\n'.join(L[a:b]);mod='\n'.join(L[c:d])
mod=re.sub(r"^const sigHTML=.*$","",mod,flags=re.M)
out='''// GERADO por tools/extrair-modelos.py — não editar à mão
let S={config:{}};let LOGO='';let SIG='';
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const hoje=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fd=s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'—';
const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const dataExt=s=>{const d=s?new Date(String(s).slice(0,10)+'T12:00'):new Date(hoje()+'T12:00');return d.getDate()+' de '+MESES[d.getMonth()]+' de '+d.getFullYear()};
const EMP_PAD={razao:'Criar Araújo',nome:'Criar Araújo – Kauan Araujo Meira (responsável)',doc:'CNPJ 68.597.501/0001-30',cnpj:'CNPJ 68.597.501/0001-30',cnpjNum:'68.597.501/0001-30',end:'',tel:'(19) 99339-2003',cpfRep:'',rep:'Kauan Araujo Meira',contato:'criararaujo.com.br',cidade:'Campinas/SP'};
const emp=()=>({...EMP_PAD,...(S.config.empresa||{})});
const num2=v=>(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const SYM={BRL:'R$',PYG:'₲',USD:'US$',EUR:'€',ARS:'$'};
const sym=()=>SYM[S.config.moeda]||'R$';
const money=v=>{try{return new Intl.NumberFormat('pt-BR',{style:'currency',currency:S.config.moeda||'BRL',maximumFractionDigits:S.config.moeda==='PYG'?0:2}).format(+v||0)}catch(e){return (+v||0).toFixed(2)}};
const cab=(rot)=>`<div class="ph"><img src="LOGO" alt="Criar Araújo"><span>${esc(rot)}</span></div>`;
const sigHTML=()=>S.config.assinatura?'<img class="sig" src="SIG" alt="Assinatura">':'<div class="sigsp"></div>';
export function configurar(cfg){S.config=cfg||{}}
'''+ext+'\n'+mod+'''
export {MOD,montarContrato,varsPadrao,extenso,money,dataExt,fd,emp,hoje,num2};
'''
out=out.replace("function varsPadrao(mk,cid){const m=MOD[mk],c=cli(cid)||{},v={};","function varsPadrao(mk,c){const m=MOD[mk],v={};c=c||{};")
open(R+'/supabase/functions/documentos/modelos.js','w',encoding='utf-8').write(out)
print('ok',len(out))
