// Backup do CRM Criar Araújo -> Google Drive. Recebe o backup semanal do CRM e guarda na pasta abaixo (mantém os 12 mais recentes).
const PASTA = 'Backups CRM Criar Araújo';
function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    const nome = String(b.nome || '');
    if (!/^backup-\d{4}-\d{2}-\d{2}-[a-z0-9]+\.json$/.test(nome)) return saida({ ok: false, erro: 'nome inválido' });
    const txt = String(b.conteudo || '');
    if (txt.length > 25e6) return saida({ ok: false, erro: 'arquivo grande demais' });
    const dados = JSON.parse(txt);
    if (!dados || dados.versao !== 2 || !dados.criado) return saida({ ok: false, erro: 'conteúdo não é um backup do CRM' });
    const it = DriveApp.getFoldersByName(PASTA);
    const pasta = it.hasNext() ? it.next() : DriveApp.createFolder(PASTA);
    const f = pasta.createFile(nome, txt, 'application/json');
    const arquivos = []; const L = pasta.getFiles(); while (L.hasNext()) arquivos.push(L.next());
    arquivos.sort((x, y) => y.getDateCreated() - x.getDateCreated()).slice(12).forEach((x) => x.setTrashed(true));
    return saida({ ok: true, url: f.getUrl() });
  } catch (err) { return saida({ ok: false, erro: String(err).slice(0, 200) }); }
}
function doGet() { return saida({ ok: true, servico: 'backup CRM Criar Araújo' }); }
function saida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
