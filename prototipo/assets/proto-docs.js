/* Documento padrão de cada protótipo, pré-carregado no editor de texto.
   Conteúdo fictício — troque pelo texto real quando quiser. */
window.PROTO_DOCS = {
  'home': {
    name: 'Notas gerais.doc',
    html:
      '<h1>Tópicos gerais</h1>' +
      '<p>Anotações soltas sobre os protótipos, que não pertencem a um fluxo específico.</p>'
  },
  'caf': {
    name: 'Receita — Central de Abastecimento.doc',
    html:
      '<h1>Receita e Retirada</h1>' +
      '<p><b>Unidade:</b> Central de Abastecimento Farmacêutico &nbsp; <b>Data:</b> 08/12/2026 &nbsp; <b>Senha:</b> CAF-18</p>' +
      '<h2>Itens prescritos</h2>' +
      '<ul><li>Losartana 50mg — 1 cp 1x ao dia, 60 comprimidos</li><li>Hidroclorotiazida 25mg — 1 cp pela manhã, 30 comprimidos</li><li>Metformina 850mg — 1 cp após as refeições, 90 comprimidos</li></ul>' +
      '<h2>Retirada</h2>' +
      '<p>Dois itens entregues integralmente. Metformina entregue parcial (60 de 90 comprimidos) por estoque; retorno em 30 dias para o restante.</p>' +
      '<h2>Dúvida do paciente</h2>' +
      '<p>Horário dos medicamentos de pressão. Encaminhado pelo balcão ao farmacêutico online, no totem da unidade.</p>' +
      '<h2>Orientação registrada</h2>' +
      '<ul><li>Losartana e hidroclorotiazida juntas, pela manhã</li><li>Metformina após almoço e jantar</li><li>Resolvido sem encaminhamento médico</li></ul>' +
      '<p><i>Documento fictício, apenas para demonstração do protótipo.</i></p>'
  },
  'farmacias-parceiras': {
    name: 'Receita recebida no balcão.doc',
    html:
      '<h1>Receita — Balcão da Farmácia</h1>' +
      '<p><b>Farmácia:</b> Rede Bem-Estar, Unidade Centro &nbsp; <b>Atendente:</b> Juliana M.</p>' +
      '<h2>Itens prescritos</h2>' +
      '<ul><li>Losartana 50mg — 1x ao dia, 30 comprimidos</li><li>Hidroclorotiazida 25mg — 1x ao dia, 30 comprimidos</li></ul>' +
      '<h2>Observações do farmacêutico</h2>' +
      '<p>Paciente em acompanhamento de hipertensão. Sem interações relevantes com itens em uso contínuo. Orientado sobre horário fixo de administração.</p>' +
      '<p><b>Status:</b> Liberado para dispensação</p>' +
      '<p><i>Documento fictício, apenas para demonstração do protótipo.</i></p>'
  },
  'remedio-em-casa': {
    name: 'Plano de Uso do Medicamento.doc',
    html:
      '<h1>Plano de Uso — Remédio em Casa</h1>' +
      '<p><b>Paciente:</b> Antônio R. &nbsp; <b>Idade:</b> 78 anos &nbsp; <b>Condição:</b> acamado</p>' +
      '<h2>Medicamentos de uso contínuo</h2>' +
      '<ul><li>Metformina 850mg — 2x ao dia, após café e jantar</li><li>Sinvastatina 20mg — 1x ao dia, à noite</li><li>AAS 100mg — 1x ao dia, pela manhã</li></ul>' +
      '<h2>Consulta farmacêutica agendada</h2>' +
      '<p>Data: 10/12/2026 às 14h, junto com a entrega mensal. Revisão de adesão e possíveis efeitos colaterais.</p>' +
      '<h2>Responsável pelo cuidado</h2>' +
      '<p>Filha, Marta R., presente nos horários de administração.</p>' +
      '<p><i>Documento fictício, apenas para demonstração do protótipo.</i></p>'
  },
  'plataforma': {
    name: 'Arquitetura de Canais — nota interna.doc',
    html:
      '<h1>Arquitetura de Canais</h1>' +
      '<p>Nota de decisão: os cinco canais rodam no mesmo front-end e no mesmo back-end, parametrizados por organização. Sem fork por canal.</p>' +
      '<h2>O que varia por canal</h2>' +
      '<ul><li>Forma de acesso (e-mail, CPF, CPF no totem)</li><li>Quem agenda a consulta</li><li>Forma de cobrança (crédito, contrato, nenhuma)</li><li>Dispositivo (celular, tablet, totem)</li><li>Liberação item por item</li></ul>' +
      '<h2>O que nunca varia</h2>' +
      '<p>Fila de atendimento, sala de vídeo, conclusão com PDF, prontuário por CPF e design system. A tela do farmacêutico é a mesma em todos os canais.</p>' +
      '<h2>Pendências</h2>' +
      '<ul><li>Modelar organização e vínculo antes de implementar a cobrança real</li><li>Validar o contexto ativo no servidor a cada requisição</li><li>Paciente único por CPF, nunca duplicado por organização</li></ul>' +
      '<p><i>Documento fictício, apenas para demonstração do protótipo.</i></p>'
  },
  'municipio': {
    name: 'Programa Municipal de Assistência Farmacêutica.doc',
    html:
      '<h1>Assistência Farmacêutica Municipal</h1>' +
      '<p><b>Contrato:</b> piloto de 90 dias &nbsp; <b>Pontos habilitados:</b> central, UBS Jardim Esperança, programa domiciliar</p>' +
      '<h2>O que se contrata</h2>' +
      '<p>Orientação farmacêutica e avaliação de prescrição nos três pontos onde o município já dispensa medicamento, com fila única e plantão compartilhado.</p>' +
      '<h2>Pontos de cuidado</h2>' +
      '<ul><li>Central de Abastecimento — farmacêutico presente; o remoto orienta e resolve divergência</li><li>UBS sem farmacêutico presente — o remoto libera item por item antes da entrega</li><li>Domicílio — revisão do plano de uso junto da entrega</li></ul>' +
      '<h2>Pendências antes de assinar</h2>' +
      '<ul><li>Consulta formal ao CRF, separada por ponto de cuidado</li><li>Enquadramento da interconsulta farmacêutico-médico (CFM nº 2.314/2022)</li><li>Assinatura e guarda da prescrição corrigida pelo prescritor da rede</li></ul>' +
      '<p><i>Documento fictício, apenas para demonstração do protótipo.</i></p>'
  },
  'dispensacao-assistida': {
    name: 'Receita e Termo de Liberação.doc',
    html:
      '<h1>Receita e Termo de Liberação</h1>' +
      '<p><b>Unidade:</b> UBS Jardim Esperança &nbsp; <b>Auxiliar:</b> Carlos E. &nbsp; <b>Senha:</b> F-032</p>' +
      '<h2>Itens da receita</h2>' +
      '<ul><li>Amoxicilina 500mg — 21 cápsulas <b>(liberado)</b></li><li>Dipirona 500mg — 20 comprimidos <b>(liberado)</b></li><li>Omeprazol 20mg — 14 cápsulas <b>(pendente — farmacêutico)</b></li></ul>' +
      '<h2>Parecer do farmacêutico</h2>' +
      '<p>Omeprazol liberado após confirmação de ausência de uso concomitante com outro inibidor de bomba de prótons. Demais itens sem ressalvas.</p>' +
      '<h2>Entrega</h2>' +
      '<p>Realizada pelo auxiliar da unidade, com orientação verbal sobre posologia.</p>' +
      '<p><i>Documento fictício, apenas para demonstração do protótipo.</i></p>'
  },
};
