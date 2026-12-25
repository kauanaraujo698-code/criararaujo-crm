# Código do CRM dividido em partes

O `index.html` publicado é **gerado** a partir destas partes. Não edite o `index.html` direto.

1. Edite a parte certa em `src/` (`css/` estilos, `js/` funções por assunto, `html/` estrutura).
2. Rode `python3 tools/montar.py` — ele junta tudo, na ordem de `src/ordem.txt`, no `index.html`.
3. Publique como sempre (GitHub e artefato).

Para criar uma parte nova: crie o arquivo e coloque o nome dele em `src/ordem.txt`, na posição desejada.
