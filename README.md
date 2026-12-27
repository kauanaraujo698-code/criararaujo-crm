# Criar Araújo CRM

CRM da Criar Araújo (produção audiovisual e marketing): clientes, trabalhos, pagamentos, arquivos (fotos, vídeos, PDF, HTML), anotações, funil de vendas e kanban de produção (Pré-produção → Gravação → Edição → Entregue).

**Acesse:** https://kauanaraujo698-code.github.io/criararaujo-crm/

- Login com e-mail e senha; dados e arquivos salvos no Supabase (projeto `criararaujo-crm`), protegidos por regras de segurança: cada conta só vê os próprios dados.
- A chave usada no código é a chave pública (anon) do Supabase, feita para ficar no navegador.
- Também funciona como artefato no Claude, salvando no armazenamento do próprio Claude.

## IA gratuita
A Criar IA e o agente de tendências usam o **Google Gemini (plano gratuito)** pela função `supabase/functions/ia`, publicada no Supabase.
- A chave fica no segredo `GEMINI_API_KEY` do Supabase, nunca no navegador.
- Só usuários logados no CRM conseguem chamar a função.
- Modelo padrão: `gemini-flash-lite-latest` (troque com o segredo `GEMINI_MODEL`, se quiser).

## Controle financeiro
App pessoal em https://financeiro.criararaujo.com.br/ (repositório `controle-financeiro`); `/financeiro/` aqui só redireciona. Usa o mesmo login do CRM e a tabela `financeiro` do Supabase, com regras que só deixam cada conta ver os próprios dados. Nenhum dado financeiro fica neste repositório.
