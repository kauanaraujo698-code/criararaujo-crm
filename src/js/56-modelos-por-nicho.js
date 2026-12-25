/* ================= Modelos por nicho ================= */
const MODS_NICHO={
 'Hamburguerias':{pros:'Oi, {nome}! Tudo bem? Sou o Kauan, da Criar Araújo 🍔\n\nVi o perfil de vocês e o hambúrguer tem cara de ser muito bom. Só achei que as fotos e os anúncios não mostram isso como deveriam.\n\nPosso te mostrar em 5 min como outras hamburguerias aqui de Campinas estão enchendo o delivery com tráfego pago?',
   fu:'Oi {nome}! Passando só pra não deixar a conversa morrer 😄 Fim de semana é quando o delivery bomba, quer que eu monte uma ideia de campanha pra vocês testarem?',
   prop:'• Cardápio digital interativo com botão de pedido no WhatsApp\n• Social media com foco em fotos/vídeos de produto (o hambúrguer é o protagonista)\n• Tráfego pago local (raio de entrega) nos horários de pico: 11h–14h e 18h–23h\n• Argumento: cada R$ 1 em anúncio bem segmentado costuma voltar como pedido no mesmo dia',
   brief:'Quais são os 3 lanches mais vendidos?\nTrabalham com iFood ou só delivery próprio?\nQual o ticket médio do pedido?\nQual o raio de entrega?\nQuais os dias e horários de maior movimento?'},
 'Lanchonetes':{pros:'Oi, {nome}! Tudo certo? Sou o Kauan, da Criar Araújo 👋\n\nTrabalho com lanchonetes aqui da região deixando o Instagram com cara de "dá vontade de pedir agora".\n\nPosso te mandar 2 ideias rápidas pro perfil de vocês, sem compromisso?',
   fu:'Oi {nome}! Conseguiu ver minha mensagem? Separei uma ideia de promoção pro horário do almoço que tá funcionando muito bem, posso te mandar?',
   prop:'• Social media com cardápio do dia e promoções\n• Tráfego pago local no horário de almoço e lanche da tarde\n• Cardápio digital com pedido pelo WhatsApp\n• Argumento: presença diária no Instagram = cliente lembra de você na hora da fome',
   brief:'Quais produtos vendem mais?\nTêm promoção fixa (combo, prato do dia)?\nAtendem delivery, balcão ou os dois?\nQuais horários têm mais movimento?'},
 'Imobiliárias':{pros:'Olá, {nome}! Tudo bem? Sou o Kauan, da Criar Araújo.\n\nAjudo imobiliárias aqui de Campinas a gerar contatos qualificados de compradores e locatários com tráfego pago e vídeos de imóveis.\n\nFaz sentido conversarmos 10 minutos esta semana?',
   fu:'Olá {nome}! Retomando nosso contato: tenho um modelo de campanha de captação de leads para imóveis que está trazendo contatos a menos de R$ 10. Posso te apresentar?',
   prop:'• Site com vitrine de imóveis e filtros (bairro, valor, tipo)\n• Vídeos e tours dos imóveis para Reels\n• Tráfego pago com formulário de lead (Meta) por bairro/faixa de preço\n• Argumento: lead qualificado direto no WhatsApp do corretor',
   brief:'Trabalham mais com venda, locação ou os dois?\nQuais bairros/regiões são foco?\nQuantos corretores atendem os leads?\nQual a faixa de valor dos imóveis principais?\nUsam algum sistema/CRM imobiliário?'},
 'Barbearias':{pros:'Fala, {nome}! Tudo certo? Sou o Kauan, da Criar Araújo 💈\n\nVi o trabalho de vocês, os cortes são top. Faço o Instagram e os anúncios de algumas barbearias aqui da região pra encher a agenda nos dias fracos.\n\nBora trocar uma ideia rápida?',
   fu:'E aí, {nome}! Segunda a quarta costuma ser mais parado, né? Tenho uma ideia de campanha pra esses dias, posso te mostrar?',
   prop:'• Social media com antes/depois e vídeos de corte\n• Tráfego pago local com link direto pro agendamento\n• Site simples com agendamento e localização\n• Argumento: agenda cheia nos dias fracos e cliente novo do bairro',
   brief:'Usam algum app de agendamento?\nQuais dias da semana são mais fracos?\nTêm plano/assinatura mensal?\nQuantos barbeiros atendem?'},
 'Docerias e confeitarias':{pros:'Oi, {nome}! Tudo bem? Sou o Kauan, da Criar Araújo 🍰\n\nOs doces de vocês são lindos! Trabalho com confeitarias fazendo fotos, vídeos e anúncios pra aumentar as encomendas.\n\nPosso te mandar umas ideias pra datas como Natal, Páscoa e Dia das Mães?',
   fu:'Oi {nome}! As datas comemorativas estão chegando e quem anuncia antes pega as encomendas 😉 Quer que eu monte um calendário de posts pra vocês?',
   prop:'• Fotos e vídeos profissionais dos doces\n• Calendário de posts com datas comemorativas\n• Tráfego pago para encomendas (aniversários, festas, datas)\n• Catálogo digital com pedido pelo WhatsApp',
   brief:'Trabalham mais com encomenda ou pronta-entrega?\nQuais os produtos carro-chefe?\nQual a antecedência mínima para encomendas?\nQuais datas do ano vendem mais?'},
 'Padarias':{pros:'Bom dia, {nome}! Tudo bem? Sou o Kauan, da Criar Araújo 🥖\n\nAjudo padarias da região a aparecer mais no Instagram e trazer o cliente do bairro pra dentro da loja.\n\nPosso te mostrar como em uma conversa rápida?',
   fu:'Oi {nome}! Pão saindo do forno em vídeo vende muito 😄 Posso te mostrar uns exemplos que fiz?',
   prop:'• Social media com vídeos de fornada e café da manhã\n• Tráfego pago no raio do bairro (manhã e fim de tarde)\n• Divulgação de encomendas (tortas, salgados para festa)\n• Argumento: cliente do bairro lembra de você antes de ir pro mercado',
   brief:'Quais horários têm mais movimento?\nFazem encomendas para festas?\nTêm café/mesas no local?\nQuais produtos querem vender mais?'},
 'Clínicas odontológicas':{pros:'Olá, {nome}! Tudo bem? Sou o Kauan, da Criar Araújo.\n\nTrabalho com clínicas odontológicas atraindo pacientes para tratamentos como implante, lente e ortodontia, com site, conteúdo e tráfego pago (seguindo as regras do CFO).\n\nPodemos conversar 10 minutos?',
   fu:'Olá {nome}! Retomando: tenho um case de campanha para implantes/lentes que trouxe agendamentos já no primeiro mês. Quer que eu te apresente?',
   prop:'• Site profissional com agendamento e depoimentos\n• Conteúdo educativo e institucional (respeitando o CFO)\n• Tráfego pago por tratamento (implante, lente, ortodontia)\n• Argumento: paciente de alto ticket chegando direto no WhatsApp da recepção',
   brief:'Quais tratamentos querem priorizar?\nAtendem convênio ou só particular?\nQual o valor médio de um tratamento?\nQuem responde os contatos no WhatsApp?\nTêm fotos/vídeos autorizados de casos?'},
 'Clínicas de estética':{pros:'Oi, {nome}! Tudo bem? Sou o Kauan, da Criar Araújo ✨\n\nAjudo clínicas de estética a encher a agenda de procedimentos com Instagram profissional e anúncios.\n\nPosso te mostrar algumas ideias pro perfil de vocês?',
   fu:'Oi {nome}! Separei uma ideia de campanha pra um procedimento de vocês, posso te mandar? 😊',
   prop:'• Social media com antes/depois e explicação dos procedimentos\n• Tráfego pago por procedimento, com oferta de avaliação\n• Site/landing page com agendamento\n• Argumento: agenda previsível em vez de depender de indicação',
   brief:'Quais procedimentos dão mais lucro?\nQual o público principal (idade, região)?\nOferecem avaliação gratuita?\nTêm pacotes/planos?'}};
let mnNicho=Object.keys(MODS_NICHO)[0];
const modTxt=(n,k)=>((S.config.modelos||{})[n]||{})[k]??MODS_NICHO[n][k];
function vModelos(){const N=Object.keys(MODS_NICHO),C=[['pros','Primeira mensagem (prospecção)'],['fu','Follow-up'],['prop','Serviços e argumentos para a proposta'],['brief','Perguntas extras de briefing']];
  return `<div class="hd"><div><h2>Modelos por nicho</h2><p>Mensagens, proposta e briefing prontos para cada tipo de cliente. Edite do seu jeito e salve. Use {nome} para o nome do contato.</p></div></div>
  <div class="tabs" style="margin-top:0;flex-wrap:wrap">${N.map(n=>`<button class="${n===mnNicho?'on':''}" data-act="mn-nicho" data-k="${esc(n)}">${esc(n)}</button>`).join('')}</div>
  <div class="g2">${C.map(([k,l])=>`<div class="pn"><h3>${l}</h3><textarea id="mn_${k}" style="min-height:170px">${esc(modTxt(mnNicho,k))}</textarea><div class="bar" style="justify-content:flex-end;margin-top:8px"><button class="btn g s" data-act="mn-copy" data-k="${k}">Copiar</button>${k==='brief'?`<button class="btn g s" data-act="mn-brief">Adicionar ao briefing</button>`:''}</div></div>`).join('')}</div>
  <div class="bar" style="justify-content:flex-end;margin-top:12px"><button class="btn g" data-act="mn-pad">Restaurar padrão deste nicho</button><button class="btn" data-act="mn-salvar">Salvar modelos</button></div>`}
