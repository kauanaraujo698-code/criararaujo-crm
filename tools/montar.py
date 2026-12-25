# Junta as partes de src/ (na ordem de src/ordem.txt) e gera index.html. Rodar sempre depois de editar algo em src/.
import os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
ordem=[l.strip() for l in open('src/ordem.txt') if l.strip()]
out='\n'.join(open('src/'+n,encoding='utf-8').read() for n in ordem)
open('index.html','w',encoding='utf-8').write(out)
print('index.html montado com',len(ordem),'partes')
