// GERADO por tools/extrair-modelos.py — não editar à mão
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

const hojeD=()=>hoje();
const FORMA=['forma','Forma de pagamento','text','Pix'],VENC=['venc','Dia do vencimento','num','10'],MESESV=['meses','Prazo inicial (meses)','num','3'],INI=['inicio','Data de início','date',hojeD],MULTA=['multa','Multa rescisória (mensalidades)','num','1'],DOC=['data_doc','Data do contrato','date',hojeD];
const ATRASO=s=>`O atraso no pagamento sujeitará o CONTRATANTE a multa de 2% (dois por cento) e juros de 1% (um por cento) ao mês. Após 10 (dez) dias de atraso, a CONTRATADA poderá ${s} até a regularização.`;
const VIG='Este contrato vigora por {meses} ({meses_ext}) meses a partir de {inicio}, renovando-se automaticamente por iguais períodos, salvo manifestação contrária de qualquer das partes com 30 (trinta) dias de antecedência.';
const PAGAR='Efetuar os pagamentos nas datas acordadas.',PORT='A CONTRATADA poderá divulgar os trabalhos em seu portfólio, salvo solicitação contrária por escrito.';
const R1='Após o prazo inicial, qualquer parte poderá rescindir este contrato mediante aviso prévio por escrito de 30 (trinta) dias.',R2='A rescisão sem justa causa antes do término do prazo inicial sujeitará a parte que lhe der causa a multa equivalente a {multa} ({multa_extf}) mensalidade(s).',R3='Os serviços prestados até a data da rescisão serão devidos integralmente.';
const C_CONF=['DA CONFIDENCIALIDADE E PROTEÇÃO DE DADOS',['As partes manterão sigilo sobre as informações a que tiverem acesso em razão deste contrato e tratarão dados pessoais conforme a Lei nº 13.709/2018 (LGPD).']];
const C_DISP=['DAS DISPOSIÇÕES GERAIS',['Este contrato não gera vínculo empregatício ou societário entre as partes.','A tolerância de uma parte quanto ao descumprimento de qualquer cláusula não implica renúncia ou alteração deste contrato.','As partes reconhecem como válida a assinatura deste contrato em meio eletrônico.']];
const C_FORO=['DO FORO',['Fica eleito o foro da Comarca de {cidade_foro} para dirimir quaisquer questões oriundas deste contrato, com renúncia a qualquer outro, por mais privilegiado que seja.']];
const MOD={
 trafego:{nome:'Tráfego pago',titulo:'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE TRÁFEGO PAGO',desc:'Gestão de campanhas Meta Ads, Google Ads e TikTok Ads.',
  vars:[['plataformas','Plataformas','text','Meta Ads / Google Ads'],['criativos','Anúncios por mês','num','8'],['reunioes','Reuniões por mês','num','1'],['v_gestao','Gestão mensal','money',c=>c.valor||''],['v_impl','Implantação (valor único)','money','0'],['v_verba','Verba de anúncios sugerida /mês','money','0'],FORMA,VENC,MESESV,INI,MULTA,DOC],
  cl:[['DO OBJETO',['Constitui objeto deste contrato a prestação, pela CONTRATADA, de serviços de gestão de tráfego pago nas plataformas {plataformas}, compreendendo: (a) planejamento estratégico e definição de públicos; (b) criação e configuração das campanhas; (c) criação de até {criativos} anúncios por mês; (d) configuração de pixel e acompanhamento de conversões; (e) monitoramento e otimização contínuos; (f) relatório mensal de resultados e {reunioes} reunião(ões) de alinhamento por mês.','Não estão incluídos captação de fotos e vídeos, criação de site ou landing page e atendimento dos contatos gerados, que poderão ser contratados à parte.']],
   ['DO PREÇO E DA FORMA DE PAGAMENTO',['O CONTRATANTE pagará à CONTRATADA o valor mensal de {$v_gestao} pela gestão das campanhas e o valor único de {$v_impl} pela implantação.','Os pagamentos serão feitos via {forma}, com vencimento todo dia {venc} de cada mês.','A verba de anúncios, sugerida em {sym} {v_verba} por mês, será paga pelo CONTRATANTE diretamente às plataformas e não integra o valor deste contrato.',ATRASO('pausar as campanhas')]],
   ['DO PRAZO',[VIG]],
   ['DAS OBRIGAÇÕES DA CONTRATADA',['Executar os serviços com zelo, qualidade técnica e nos prazos combinados.','Manter o CONTRATANTE informado sobre o andamento e os resultados das campanhas.']],
   ['DAS OBRIGAÇÕES DO CONTRATANTE',['Conceder acesso às contas de anúncios e fornecer as informações e os materiais necessários.','Aprovar os anúncios em até 3 (três) dias úteis. Atrasos do CONTRATANTE prorrogam os prazos na mesma medida.',PAGAR]],
   ['DOS RESULTADOS',['Os resultados dependem de fatores alheios à CONTRATADA, como regras das plataformas, mercado, oferta e verba investida. A CONTRATADA obriga-se a empregar as melhores práticas, sem garantia de vendas ou de números específicos.','Bloqueios ou restrições de contas impostos pelas plataformas não são de responsabilidade da CONTRATADA.']],
   ['DA RESCISÃO',[R1,R2,R3]],
   ['DA PROPRIEDADE INTELECTUAL',['Após a quitação integral, o CONTRATANTE terá o direito de uso dos anúncios criados. As contas de anúncios e seus dados pertencem ao CONTRATANTE.',PORT]],
   C_CONF,C_DISP,C_FORO]},
 social:{nome:'Social media',titulo:'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE SOCIAL MEDIA',desc:'Gestão de redes: calendário, artes, legendas e publicação.',
  vars:[['redes','Redes sociais','text','Instagram / Facebook'],['posts','Posts no feed /mês','num','12'],['reels','Reels /mês','num','4'],['stories','Stories /mês','num','20'],['v_gestao','Valor mensal','money',c=>c.valor||''],['v_extra','Conteúdo extra (por publicação)','money','0'],FORMA,VENC,MESESV,INI,['dia_cal','Dia de envio do calendário','num','25'],['ajustes','Ajustes por publicação','num','2'],MULTA,DOC],
  cl:[['DO OBJETO',['Constitui objeto deste contrato a prestação, pela CONTRATADA, de serviços de gestão das redes sociais do CONTRATANTE em {redes}, compreendendo: (a) planejamento mensal com calendário editorial; (b) criação de artes e legendas, sendo {posts} posts no feed, {reels} reels e {stories} stories por mês; (c) agendamento e publicação dos conteúdos aprovados; (d) otimização do perfil; (e) relatório mensal de alcance, engajamento e crescimento.','Não estão incluídos captação de fotos e vídeos, tráfego pago e resposta a mensagens e comentários, que poderão ser contratados à parte.']],
   ['DO PREÇO E DA FORMA DE PAGAMENTO',['O CONTRATANTE pagará à CONTRATADA o valor mensal de {$v_gestao}.','Os pagamentos serão feitos via {forma}, com vencimento todo dia {venc} de cada mês.','Conteúdos além do previsto na cláusula 1.1 serão cobrados à parte, no valor de {sym} {v_extra} por publicação.',ATRASO('suspender as publicações')]],
   ['DO PRAZO',[VIG]],
   ['DAS OBRIGAÇÕES DA CONTRATADA',['Criar e publicar os conteúdos com qualidade e nas datas do calendário aprovado.','Manter o CONTRATANTE informado sobre o desempenho dos perfis.']],
   ['DAS OBRIGAÇÕES DO CONTRATANTE',['Conceder acesso aos perfis e fornecer as informações, fotos e produtos necessários.','Informar promoções, lançamentos e datas importantes com 7 (sete) dias de antecedência.',PAGAR]],
   ['DA APROVAÇÃO E DOS RESULTADOS',['O calendário editorial será enviado até o dia {dia_cal} do mês anterior. Sem resposta do CONTRATANTE em 3 (três) dias úteis, o conteúdo será considerado aprovado. Cada publicação inclui até {ajustes} ({ajustes_ext}) ajustes.','O alcance e o engajamento dependem dos algoritmos das plataformas. A CONTRATADA obriga-se a empregar as melhores práticas, sem garantia de seguidores, curtidas ou vendas.']],
   ['DA RESCISÃO',[R1,R2,R3]],
   ['DA PROPRIEDADE INTELECTUAL',['Após a quitação integral, o CONTRATANTE terá o direito de uso dos conteúdos criados.',PORT]],
   C_CONF,C_DISP,C_FORO]},
 audiovisual:{nome:'Captação e edição audiovisual',curto:'Audiovisual',titulo:'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CAPTAÇÃO E EDIÇÃO AUDIOVISUAL',desc:'Fotos e vídeos: pré-produção, captação, edição e entrega.',
  vars:[['finalidade','Finalidade','text','redes sociais'],['diarias','Diárias','num','1'],['horas','Horas por diária','num','4'],['local','Local da captação','text',c=>c.cidade||'Campinas/SP'],['data_capt','Data da captação','date',''],['videos','Vídeos','num','3'],['minutos','Duração máx. (min)','num','1'],['fotos','Fotos tratadas','num','20'],['formato','Formatos','text','vertical 9:16'],['rodadas','Rodadas de ajuste','num','2'],['entrega','Entrega (dias úteis)','num','7'],['v_capt','Valor da captação','money',c=>c.valor||''],['v_ed','Valor da edição','money','0'],['v_desl','Deslocamento fora de Campinas','money','0'],['sinal','Sinal na assinatura (%)','num','50'],FORMA,['taxa','Taxa de remarcação (%)','num','30'],DOC],
  soma:['v_capt','v_ed'],
  cl:[['DO OBJETO',['Constitui objeto deste contrato a produção, pela CONTRATADA, de fotos e vídeos para {finalidade}, compreendendo: (a) pré-produção, com briefing, roteiro e planejamento das cenas; (b) captação em {diarias} diária(s) de até {horas} horas, em {local}, na data de {data_capt}; (c) edição de {videos} vídeo(s) de até {minutos} minuto(s) e {fotos} fotos tratadas, nos formatos {formato}; (d) até {rodadas} ({rodadas_extf}) rodadas de ajustes por vídeo.','Não estão incluídos arquivos brutos, atores ou modelos, locação de espaço e deslocamento fora de Campinas/SP, que poderão ser contratados à parte.']],
   ['DO PREÇO E DA FORMA DE PAGAMENTO',['O CONTRATANTE pagará à CONTRATADA o valor total de {$v_total}.','O pagamento será feito via {forma}, sendo {sinal}% na assinatura deste contrato, para reserva da data, e {saldo}% na entrega do material.','Despesas de deslocamento fora de Campinas/SP, quando houver, serão pagas pelo CONTRATANTE no valor de {sym} {v_desl}.','O atraso no pagamento sujeitará o CONTRATANTE a multa de 2% (dois por cento) e juros de 1% (um por cento) ao mês, podendo a CONTRATADA reter a entrega do material até a quitação.']],
   ['DO PRAZO DE ENTREGA',['O material editado será entregue em até {entrega} dias úteis após a captação, por link para download.']],
   ['DAS OBRIGAÇÕES DA CONTRATADA',['Realizar a captação e a edição com qualidade técnica e entregar o material no prazo combinado.','Comparecer ao local e na data acordados, com os equipamentos necessários.']],
   ['DAS OBRIGAÇÕES DO CONTRATANTE',['Garantir o acesso ao local, às pessoas e aos produtos na data marcada.','Aprovar o roteiro e as edições em até 3 (três) dias úteis. Atrasos do CONTRATANTE prorrogam os prazos na mesma medida.',PAGAR]],
   ['DO USO DE IMAGEM, DA REMARCAÇÃO E DOS AJUSTES',['O CONTRATANTE é responsável pelas autorizações de uso de imagem das pessoas e dos locais gravados.','A remarcação solicitada com menos de 48 (quarenta e oito) horas de antecedência gera taxa de {taxa}% do valor da diária. Gravações externas podem ser remarcadas sem custo em caso de mau tempo.','Ajustes além das rodadas previstas e mudanças de roteiro após a captação serão cobrados à parte.']],
   ['DA RESCISÃO',['O cancelamento pelo CONTRATANTE após a assinatura deste contrato não dá direito à devolução do sinal.','As etapas já executadas até a data da rescisão serão devidas integralmente.']],
   ['DA PROPRIEDADE INTELECTUAL',['Após a quitação integral, o CONTRATANTE terá o direito de uso do material final entregue.',PORT]],
   C_CONF,C_DISP,C_FORO]},
 site:{nome:'Criação de site ou sistema',curto:'Site ou sistema',titulo:'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE DESENVOLVIMENTO DE SITE OU SISTEMA',desc:'Site institucional, landing page, loja virtual ou sistema web.',
  vars:[['tipo','Tipo de projeto','text','site institucional'],['paginas','Páginas ou funcionalidades','text','Início, Sobre, Serviços e Contato'],['rodadas','Rodadas de ajuste no layout','num','2'],['rodadas_pos','Rodadas após a publicação','num','1'],['treino','Treinamento (horas)','num','1'],['prazo','Prazo de entrega (dias úteis)','num','30'],['v_dev','Valor do desenvolvimento','money',c=>c.valor||''],['v_manut','Manutenção mensal (opcional)','money','0'],['sinal','Sinal na assinatura (%)','num','50'],['parcelas','Ou em quantas parcelas','num','2'],FORMA,['garantia','Garantia (dias)','num','30'],DOC],
  cl:[['DO OBJETO',['Constitui objeto deste contrato o desenvolvimento, pela CONTRATADA, de {tipo} para o CONTRATANTE, compreendendo: (a) as páginas ou funcionalidades {paginas}; (b) layout personalizado e responsivo para celular, tablet e computador; (c) configuração básica de SEO, Google Analytics e integração com WhatsApp e redes sociais; (d) até {rodadas} ({rodadas_extf}) rodadas de ajustes no layout e {rodadas_pos} ({rodadas_pos_extf}) após a publicação; (e) publicação no domínio do CONTRATANTE e treinamento de uso de {treino} ({treino_extf}) hora(s).','Não estão incluídos domínio, hospedagem, licenças pagas, redação de textos e manutenção após o período de garantia, que poderão ser contratados à parte.']],
   ['DO PREÇO E DA FORMA DE PAGAMENTO',['O CONTRATANTE pagará à CONTRATADA o valor total de {$v_dev} pelo desenvolvimento.','O pagamento será feito via {forma}, sendo {sinal}% na assinatura deste contrato e {saldo}% na publicação, ou em {parcelas} parcelas mensais.','A manutenção mensal, se contratada, custará {sym} {v_manut} por mês. Domínio e hospedagem serão pagos pelo CONTRATANTE diretamente aos fornecedores.','O atraso no pagamento sujeitará o CONTRATANTE a multa de 2% (dois por cento) e juros de 1% (um por cento) ao mês, podendo a CONTRATADA reter a publicação até a quitação.']],
   ['DO PRAZO DE ENTREGA',['O projeto será entregue em até {prazo} dias úteis após o recebimento de todos os materiais (textos, fotos, logotipo e acessos). Atrasos do CONTRATANTE prorrogam o prazo na mesma medida.']],
   ['DAS OBRIGAÇÕES DA CONTRATADA',['Desenvolver o projeto conforme o escopo aprovado e entregá-lo em pleno funcionamento no prazo combinado.','Manter o CONTRATANTE informado sobre o andamento de cada etapa.']],
   ['DAS OBRIGAÇÕES DO CONTRATANTE',['Enviar os materiais e acessos necessários.','Aprovar cada etapa em até 3 (três) dias úteis.',PAGAR]],
   ['DAS ALTERAÇÕES E DA GARANTIA',['Páginas ou funcionalidades novas, bem como mudanças após a aprovação do layout, serão orçadas à parte.','A CONTRATADA corrigirá gratuitamente erros de funcionamento por {garantia} ({garantia_ext}) dias após a publicação. Falhas causadas por terceiros, pela hospedagem ou por alterações do CONTRATANTE não estão cobertas pela garantia.']],
   ['DA RESCISÃO',['O cancelamento pelo CONTRATANTE após a assinatura deste contrato não dá direito à devolução do sinal, e as etapas já executadas serão devidas integralmente.','A manutenção mensal poderá ser encerrada por qualquer parte mediante aviso prévio por escrito de 30 (trinta) dias.']],
   ['DA PROPRIEDADE INTELECTUAL',['Após a quitação integral, o CONTRATANTE receberá o site ou sistema e todos os seus acessos. Bibliotecas e ferramentas de terceiros seguem suas próprias licenças.','A CONTRATADA poderá divulgar o projeto em seu portfólio, salvo solicitação contrária por escrito.']],
   C_CONF,C_DISP,C_FORO]},
 marketing:{nome:'Marketing geral',titulo:'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE MARKETING',desc:'Diagnóstico, planejamento, posicionamento e consultoria.',
  vars:[['meses_plano','Planejamento para quantos meses','num','3'],['idv','Incluir identidade visual','check',false],['reunioes','Reuniões de consultoria /mês','num','2'],['v_diag','Diagnóstico e planejamento (único)','money',c=>c.valor||''],['v_idv','Identidade visual (único)','money','0'],['v_cons','Consultoria (mensal)','money','0'],['sinal','Sinal nos valores únicos (%)','num','50'],VENC,FORMA,MESESV,INI,MULTA,DOC],
  cl:[['DO OBJETO',['?idv|Constitui objeto deste contrato a prestação, pela CONTRATADA, de serviços de estratégia e consultoria de marketing, compreendendo: (a) diagnóstico da marca, do público e dos concorrentes; (b) planejamento de marketing com metas, canais e ações para {meses_plano} meses; (c) definição de posicionamento, tom de voz e ofertas; (d) identidade visual: logotipo, paleta, tipografia e manual de marca; (e) {reunioes} reunião(ões) de consultoria por mês; (f) relatório mensal de resultados.','!idv|Constitui objeto deste contrato a prestação, pela CONTRATADA, de serviços de estratégia e consultoria de marketing, compreendendo: (a) diagnóstico da marca, do público e dos concorrentes; (b) planejamento de marketing com metas, canais e ações para {meses_plano} meses; (c) definição de posicionamento, tom de voz e ofertas; (d) {reunioes} reunião(ões) de consultoria por mês; (e) relatório mensal de resultados.','Não estão incluídos a execução de tráfego pago, social media, produção audiovisual e desenvolvimento de sites, que poderão ser contratados à parte.']],
   ['DO PREÇO E DA FORMA DE PAGAMENTO',['?idv|O CONTRATANTE pagará à CONTRATADA: (a) {$v_diag}, em parcela única, pelo diagnóstico e planejamento; (b) {$v_idv}, em parcela única, pela identidade visual; (c) {$v_cons} mensais pela consultoria.','!idv|O CONTRATANTE pagará à CONTRATADA: (a) {$v_diag}, em parcela única, pelo diagnóstico e planejamento; (b) {$v_cons} mensais pela consultoria.','Os valores únicos serão pagos {sinal}% na assinatura e {saldo}% na entrega. A mensalidade vencerá todo dia {venc}, via {forma}.',ATRASO('suspender os serviços')]],
   ['DO PRAZO',['A consultoria vigora por {meses} ({meses_ext}) meses a partir de {inicio}, renovando-se automaticamente por iguais períodos, salvo manifestação contrária de qualquer das partes com 30 (trinta) dias de antecedência.']],
   ['DAS OBRIGAÇÕES DA CONTRATADA',['Entregar o diagnóstico, o planejamento e a consultoria com qualidade técnica e nos prazos combinados.','Manter o CONTRATANTE informado sobre os resultados e os próximos passos.']],
   ['DAS OBRIGAÇÕES DO CONTRATANTE',['Fornecer as informações, os dados de vendas e os acessos necessários.','Participar das reuniões agendadas.',PAGAR]],
   ['DOS RESULTADOS',['Os resultados dependem da execução das ações pelo CONTRATANTE e de fatores de mercado. A CONTRATADA não garante faturamento ou números específicos.']],
   ['DA RESCISÃO',[R1,'A rescisão sem justa causa antes do término do prazo inicial sujeitará a parte que lhe der causa a multa equivalente a {multa} ({multa_extf}) mensalidade(s). Nos serviços de parcela única, o sinal não será devolvido.']],
   ['DA PROPRIEDADE INTELECTUAL',['Após a quitação integral, o CONTRATANTE terá o direito de uso do planejamento e da identidade visual.',PORT]],
   C_CONF,C_DISP,C_FORO]},
 pacote:{nome:'Pacote completo',titulo:'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE MARKETING – PACOTE COMPLETO',desc:'Combine tráfego, social media, audiovisual, site e marketing.',
  vars:[['chk_trafego','Tráfego pago','check',true],['chk_social','Social media','check',true],['chk_audio','Captação e edição audiovisual','check',false],['chk_site','Site ou sistema','check',false],['chk_mkt','Marketing geral','check',false],['plataformas','Plataformas (tráfego)','text','Meta Ads / Google Ads'],['posts','Conteúdos por mês (social)','num','12'],['redes','Redes (social)','text','Instagram e Facebook'],['diarias','Diárias (audiovisual)','num','1'],['videos','Vídeos (audiovisual)','num','3'],['tipo_site','Tipo de site/sistema','text','site institucional'],['rodadas','Rodadas de ajuste (site)','num','2'],['v_trafego','Tráfego pago – mensal','money',c=>c.valor||''],['v_social','Social media – mensal','money','0'],['v_audio','Audiovisual – por projeto','money','0'],['v_site','Site ou sistema – por projeto','money','0'],['v_mkt','Marketing geral – mensal','money','0'],['verba','Verba de anúncios sugerida /mês','money','0'],VENC,FORMA,['sinal','Sinal em projetos (%)','num','50'],MESESV,INI,['prazo_proj','Prazo dos projetos (dias úteis)','num','30'],MULTA,DOC],
  soma:['v_trafego','v_social','v_audio','v_site','v_mkt'],
  cl:[['DO OBJETO',[{txt:'Constitui objeto deste contrato a prestação, pela CONTRATADA, dos serviços assinalados abaixo:',lista:['{chk_trafego} Tráfego pago: planejamento, criação e gestão de campanhas em {plataformas}, com relatório mensal.','{chk_social} Social media: planejamento, criação e publicação de {posts} conteúdos por mês em {redes}.','{chk_audio} Captação e edição audiovisual: {diarias} diária(s) de captação e edição de {videos} vídeo(s).','{chk_site} Site ou sistema: desenvolvimento de {tipo_site}, com {rodadas} rodada(s) de ajustes.','{chk_mkt} Marketing geral: diagnóstico, planejamento, posicionamento e consultoria.']},'Serviços não descritos acima serão orçados à parte.']],
   ['DO PREÇO E DA FORMA DE PAGAMENTO',[{txt:'O CONTRATANTE pagará à CONTRATADA os valores abaixo, referentes aos serviços assinalados:',tabela:[['Serviço','Periodicidade','Valor ({sym})'],['Tráfego pago','Mensal','{v_trafego}'],['Social media','Mensal','{v_social}'],['Captação e edição audiovisual','Por projeto','{v_audio}'],['Site ou sistema','Por projeto','{v_site}'],['Marketing geral','Mensal','{v_mkt}'],['**Total','','{v_total}']]},'As mensalidades vencerão todo dia {venc}, via {forma}. Os serviços por projeto serão pagos {sinal}% na assinatura e {saldo}% na entrega.','A verba de anúncios, sugerida em {sym} {verba} por mês, será paga pelo CONTRATANTE diretamente às plataformas e não integra o valor deste contrato.',ATRASO('suspender os serviços')]],
   ['DO PRAZO',['Os serviços mensais vigoram por {meses} ({meses_ext}) meses a partir de {inicio}, renovando-se automaticamente por iguais períodos, salvo manifestação contrária com 30 (trinta) dias de antecedência. Os serviços por projeto serão entregues em {prazo_proj} dias úteis após o recebimento dos materiais.']],
   ['DAS OBRIGAÇÕES DAS PARTES',['A CONTRATADA executará os serviços com zelo, qualidade técnica e nos prazos combinados, mantendo o CONTRATANTE informado.','O CONTRATANTE fornecerá acessos, materiais e informações, aprovará entregas em até 3 (três) dias úteis e efetuará os pagamentos nas datas acordadas. Atrasos do CONTRATANTE prorrogam os prazos na mesma medida.']],
   ['DOS RESULTADOS E DO USO DE IMAGEM',['Os resultados de anúncios e redes sociais dependem de fatores alheios à CONTRATADA, que se obriga a empregar as melhores práticas, sem garantia de vendas ou de números específicos.','O CONTRATANTE é responsável pelas autorizações de uso de imagem das pessoas e dos locais gravados.']],
   ['DA RESCISÃO',['Após o prazo inicial, qualquer parte poderá rescindir este contrato mediante aviso prévio por escrito de 30 (trinta) dias. A rescisão sem justa causa antes desse prazo gera multa de {multa} ({multa_extf}) mensalidade(s).','Nos serviços por projeto, o sinal não será devolvido, e as etapas executadas serão devidas integralmente.']],
   ['DA PROPRIEDADE INTELECTUAL',['Após a quitação integral, o CONTRATANTE terá o direito de uso do material entregue. A CONTRATADA poderá divulgar os trabalhos em seu portfólio, salvo solicitação contrária por escrito.']],
   C_CONF,['DAS DISPOSIÇÕES GERAIS',['Este contrato não gera vínculo empregatício ou societário entre as partes. A tolerância quanto ao descumprimento de qualquer cláusula não implica renúncia ou alteração deste contrato.','As partes reconhecem como válida a assinatura deste contrato em meio eletrônico.']],C_FORO]}
};
const MODK=Object.keys(MOD);
function varsPadrao(mk,c){const m=MOD[mk],v={};c=c||{};m.vars.forEach(([k,,,d])=>{v[k]=typeof d==='function'?d(c):d});return v}
function numExt(n,fem){n=parseInt(n);if(isNaN(n))return '__';const old=S.config.moeda;S.config.moeda='PYG';let s=extenso(n).replace(/ guaranis?$/,'');S.config.moeda=old;if(n===0)s='zero';if(fem)s=s.replace(/\bum\b/g,'uma').replace(/\bdois\b/g,'duas').replace(/zentos\b/g,'zentas');return s}

const docTipo=d=>{const n=String(d||'').replace(/\D/g,'');return n.length===14?'CNPJ':n.length===11?'CPF':'CPF/CNPJ'};
function montarContrato(mk,v,c){
  const m=MOD[mk];c=c||{};const E=emp();v=v||{};
  const tipos={};m.vars.forEach(([k,,t])=>tipos[k]=t);
  const total=(m.soma||[]).reduce((s,k)=>s+(+v[k]||0),0);
  const val=k=>k==='v_total'?total:v[k];
  const fv=k=>{
    if(k.startsWith('$')){const b=k.slice(1);return `${sym()} ${num2(val(b))} (${extenso(val(b))})`}
    if(k.endsWith('_extf'))return numExt(v[k.slice(0,-5)],true);
    if(k.endsWith('_ext'))return numExt(v[k.slice(0,-4)],false);
    if(k==='saldo')return String(100-(+v.sinal||0));
    if(k==='sym')return sym();
    if(k==='cidade_foro')return E.cidade||'Campinas/SP';
    if(k==='v_total')return num2(total);
    const t=tipos[k],x=v[k];
    if(t==='check')return x?'(X)':'(  )';
    if(t==='money')return num2(x);
    if(t==='date')return k==='data_doc'?dataExt(x||hoje()):(x?fd(x):'[__/__/____]');
    return (x===''||x==null)?'[__]':String(x);
  };
  const t=s=>esc(s).replace(/\{(\$?\w+)\}/g,(_,k)=>esc(fv(k)));
  const ok=s=>{if(typeof s!=='string')return s;if(s.startsWith('?')||s.startsWith('!')){const i=s.indexOf('|'),f=!!v[s.slice(1,i)];return (s[0]==='?'?f:!f)?s.slice(i+1):null}return s};
  const up=s=>String(s||'').toUpperCase();
  const cNome=c.empresa||c.nome,cDoc=c.documento;
  const qualC=`<b>CONTRATADA:</b> ${esc(up(E.razao))}, inscrita no CNPJ sob o nº ${esc(E.cnpjNum)}, com sede na ${esc(E.end||'[endereço da empresa]')}, telefone ${esc(E.tel||'[telefone]')}, neste ato representada por seu responsável, ${esc(up(E.rep))}, inscrito no CPF sob o nº ${esc(E.cpfRep||'[CPF do responsável]')}.`;
  const qualK=`<b>CONTRATANTE:</b> ${esc(up(cNome)||'[NOME OU RAZÃO SOCIAL]')}, inscrito(a) no ${docTipo(cDoc)} sob o nº ${esc(cDoc||'[__________]')}, com endereço na ${esc([c.endereco,c.cidade].filter(Boolean).join(', ')||'[rua, número, bairro, cidade/UF, CEP]')}, telefone ${esc(c.telefone||'[(__) _____-____]')}, e-mail ${esc(c.email||'[__________]')}, neste ato representado(a) por ${esc(up(c.responsavel||c.nome)||'[NOME DO RESPONSÁVEL]')}, CPF nº ${esc(c.cpfResponsavel||(docTipo(cDoc)==='CPF'?cDoc:'')||'[__________]')}.`;
  let n=0;
  const corpo=m.cl.map(([tit,itens])=>{n++;let k=0;
    return `<h2>CLÁUSULA ${n}ª – ${esc(tit)}</h2>`+itens.map(ok).filter(x=>x!=null).map(it=>{k++;
      if(typeof it==='object'){let h=`<p class="ci"><b>${n}.${k}.</b> ${t(it.txt)}</p>`;
        if(it.lista)h+=`<div class="chk">${it.lista.map(l=>`<p>${t(l)}</p>`).join('')}</div>`;
        if(it.tabela)h+=`<table class="avoid">${it.tabela.map((r,i)=>{const b=r[0].startsWith('**');return `<tr>${r.map((x,j)=>{const tx=j===0&&b?x.slice(2):x;const tag=i===0?'th':'td';return `<${tag}${j===r.length-1?' class="nr"':''}>${b?'<b>':''}${t(tx)}${b?'</b>':''}</${tag}>`}).join('')}</tr>`}).join('')}</table>`;
        return h}
      return `<p class="ci"><b>${n}.${k}.</b> ${t(it)}</p>`}).join('')}).join('');
  return `${cab('Contrato de prestação de serviços')}<div class="pb ctt">
  <h1 class="cttit">${esc(m.titulo)}</h1>
  <p class="qual">${qualC}</p><p class="qual">${qualK}</p>
  <p>As partes acima qualificadas celebram o presente Contrato de Prestação de Serviços, que se regerá pelas cláusulas e condições seguintes.</p>
  ${corpo}
  <p class="avoid" style="margin-top:18px">E, por estarem assim justas e contratadas, as partes assinam o presente instrumento em 2 (duas) vias de igual teor e forma, na presença de 2 (duas) testemunhas.</p>
  <p>${esc(E.cidade)}, ${t('{data_doc}')}.</p>
  <div class="assn avoid"><div class="sg"><small>CONTRATADA</small>${sigHTML()}<div class="ln"></div><b>${esc(up(E.razao))} – ${esc(E.rep)}</b><br>${esc(E.cnpj)}</div>
  <div class="sg"><small>CONTRATANTE</small><div class="sigsp"></div><div class="ln"></div><b>${esc(up(cNome)||'[NOME OU RAZÃO SOCIAL]')}${c.responsavel?' – '+esc(c.responsavel):''}</b><br>${esc(cDoc?docTipo(cDoc)+' '+cDoc:'[CPF/CNPJ]')}</div></div>
  <div class="assn avoid"><div class="sg"><small>TESTEMUNHA 1</small><div class="sigsp"></div><div class="ln"></div><div class="tl">Nome: ______________________</div><div class="tl">CPF: ______________________</div></div>
  <div class="sg"><small>TESTEMUNHA 2</small><div class="sigsp"></div><div class="ln"></div><div class="tl">Nome: ______________________</div><div class="tl">CPF: ______________________</div></div></div></div>`;
}

export {MOD,montarContrato,varsPadrao,extenso,money,dataExt,fd,emp,hoje,num2};
