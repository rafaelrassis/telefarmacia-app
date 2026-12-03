# Protótipos — FarmaConsulta

Telas navegáveis para apresentação e alinhamento. Estático, sem build e sem
dependências: HTML, CSS e um pouco de JS.

No ar em https://farmaconsulta-prototipo.vercel.app
(projeto Vercel `farmaconsulta-prototipo`, root `prototipo/`, deploy a cada
push na `main`).

## Estrutura

```
prototipo/
├── index.html              home: lista os protótipos
├── assets/proto.css        tokens e componentes, compartilhado
└── pronto-atendimento/     o fluxo do paciente na UPA, com o painel de SLA da gestão (8 telas)
```

## Pronto-atendimento

| # | Tela | Onde |
| --- | --- | --- |
| 1 | Triagem: classificação, sinais vitais, destino | Tablet da enfermagem |
| 2 | QR code na unidade, com opção de pedir cadastro | Totem / sala de espera |
| 3 | Cadastro por tablet, assistido pela equipe | Recepção |
| 4 | Login por CPF, com teclado na tela | Cabine |
| 5 | Espera na fila | Celular |
| 6 | Home do paciente, só "Falar com farmacêutico" | Celular |
| 7 | Atendimento em vídeo | Cabine ou celular |
| 8 | Painel de SLA: resolutividade, tempos por etapa, retorno em 72h | Gestão, desktop |

A tela do farmacêutico não entra: ela é a que já existe no app, sem alteração.

## Notas

- **Todos os dados são fictícios.** Nenhum dado real de paciente.
- O QR code da tela 2 é ilustrativo: não aponta para lugar nenhum.
- Os tokens de cor e tipografia e os componentes replicam
  `frontend/src/index.css` e `frontend/src/components/ui/`.
- Telas mocadas: sem backend, autenticação, vídeo real ou persistência.
- Caminhos são relativos de propósito, para a pasta abrir também fora da raiz
  de um domínio (`file://`, subpasta, preview).
