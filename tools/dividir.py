# Uso único: divide index.html em partes dentro de src/ (o montar.py junta de volta)
import re,os,unicodedata
L=open('index.html',encoding='utf-8').read().split('\n')
def slug(t):
    t=unicodedata.normalize('NFKD',t).encode('ascii','ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+','-',t).strip('-')[:40] or 'parte'
cuts=[]  # (linha_inicial, pasta, nome)
st=0;ins=False;scr=False;css_n=0
for i,l in enumerate(L):
    s=l.strip()
    if s=='<style>': cuts.append((i+1,'css',f'estilo-{css_n+1:02d}')); css_n+=1; ins=True
    elif s=='</style>' and ins: cuts.append((i,'html','pagina')); ins=False
    elif s=='<script>' and i>600: cuts.append((i+1,'js','inicio')); scr=True
    elif scr and s=='</script>': cuts.append((i,'html','fim')); scr=False
    elif scr and (l.startswith('/* =====') or l.startswith('/* ----------')):
        m=re.match(r'/\* [=-]+\s*(.*?)\s*[=-]+ \*/',l); cuts.append((i,'js',slug(m.group(1) if m else 'parte')))
cuts=[(0,'html','topo')]+cuts
os.makedirs('src',exist_ok=True);ordem=[];usados={}
for k,(ini,p,n) in enumerate(cuts):
    fim=cuts[k+1][0] if k+1<len(cuts) else len(L)
    if p=='html': n=n
    nome=f'{p}/{k:02d}-{n}.{ "html" if p=="html" else p}'
    os.makedirs('src/'+p,exist_ok=True)
    open('src/'+nome,'w',encoding='utf-8').write('\n'.join(L[ini:fim]))
    ordem.append(nome)
open('src/ordem.txt','w').write('\n'.join(ordem)+'\n')
print(len(ordem),'partes')
