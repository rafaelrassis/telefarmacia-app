/* Documento padrão de cada protótipo, pré-carregado no editor de texto.
   Conteúdo fictício — troque pelo texto real quando quiser. */
window.PROTO_DOCS = {
  'home': {
    name: 'Notas gerais.doc',
    html:
      '<h1>Tópicos gerais</h1>' +
      '<p>Anotações soltas sobre os protótipos, que não pertencem a um fluxo específico.</p>'
  },
  'pronto-atendimento': {
    name: 'Ficha de Triagem — UPA.doc',
    html:
      '<h1>Ficha de Triagem e Atendimento</h1>' +
      '<p><b>Unidade:</b> UPA Vila Nova &nbsp; <b>Data:</b> 03/12/2026 &nbsp; <b>Senha:</b> 014</p>' +
      '<h2>Classificação de risco</h2>' +
      '<p><b>Cor:</b> Verde — pouco urgente<br><b>Sinais vitais:</b> PA 122/78 mmHg · FC 82 bpm · Temp 36,8°C · SatO₂ 98%</p>' +
      '<h2>Queixa principal</h2>' +
      '<p>Paciente relata dor de garganta e tosse seca há 3 dias, sem febre. Nega outras comorbidades.</p>' +
      '<h2>Conduta</h2>' +
      '<ul><li>Encaminhado para atendimento farmacêutico via FarmaConsulta</li><li>Orientação de hidratação e repouso</li><li>Retorno à UPA se houver febre ou piora em 48h</li></ul>' +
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
