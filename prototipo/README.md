# Protótipo — FarmaConsulta na UPA

Protótipo navegável das telas propostas para o pronto-atendimento, feito para
apresentação ao investidor. Página única, sem build e sem dependências.

Abra `index.html` no navegador, ou use o link publicado.

## O que tem

| Fluxo | Telas |
| --- | --- |
| Abertura | A proposta em uma tela (antes/depois do fluxo) |
| Triagem · enfermagem | Identificar paciente · Classificação e sinais vitais · Encaminhar |
| Paciente · cabine | Entrada por CPF · Confirmar e consentir · Sala de espera · Atendimento em vídeo · Desfecho resolvido · Desfecho encaminhado |
| Farmacêutico | Fila de PA · Atendimento e checklist · Conclusão · Encaminhamento enviado |
| Gestão | Painel de SLA e indicadores |

## Como navegar

- Menu lateral: pula para qualquer tela
- `Anterior` / `Próxima`: percorre na ordem
- Botões dentro das telas seguem o fluxo real
- Seletor **Tema**: claro e escuro (item do backlog do produto)
- Seletor **Tela**: cabine (desktop) e celular

## Notas

- **Todos os dados são fictícios.** Nenhum dado real de paciente.
- Os tokens de cor, tipografia e os componentes replicam
  `frontend/src/index.css` e `frontend/src/components/ui/` do app.
- Telas mocadas: não há backend, autenticação, vídeo real nem persistência.
- O que o protótipo mostra como pendente na proposta continua pendente:
  como os sinais vitais chegam ao farmacêutico e a API da Calltech.
