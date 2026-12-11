# Protótipos — FarmaConsulta

Telas navegáveis para apresentação e alinhamento. Estático, sem build e sem
dependências: HTML, CSS e um pouco de JS.

No ar em https://farmaconsulta-prototipo.vercel.app
(projeto Vercel `farmaconsulta-prototipo`, root `prototipo/`, deploy a cada
push na `main`).

## Estrutura

```
prototipo/
├── index.html                 home: lista os protótipos
├── assets/
│   ├── proto.css              tokens e componentes, compartilhado
│   ├── proto-ui.js            camada de interação, compartilhada
│   ├── demo-mode.js           avanço automático das telas
│   ├── proto-docs.js          documentação dentro do protótipo
│   └── text-editor.js         edição de texto nas telas de documento
├── caf/                       CAF · Dispensação Assistida, modo central (16 telas)
├── farmacias-parceiras/       loja: totem, balcão assistido, estoque (43 telas)
├── remedio-em-casa/           entrega domiciliar com consulta (12 telas)
├── dispensacao-assistida/     CAF modo unidade: sem farmacêutico presente (15 telas)
├── municipio/                 canal unificado SUS: um contrato, tres pontos (12 telas)
└── plataforma/                a tese: um sistema, quatro canais (9 telas)
```

Cada protótipo é uma pasta com um `index.html`. O esqueleto é o mesmo:
`.shell` + `aside.nav` (grupos de telas, tema, dispositivo) + `main.stage`
com uma `<section class="screen" id="...">` por tela, e no fim da página um
script com o array `order`, o mapa `names`, o mapa `phoneOnly` e a função
`show()`.

## Camada de interação — `assets/proto-ui.js`

Antes de escrever JS novo numa página, verifique se a convenção já existe
aqui. O arquivo é genérico, está nos cinco protótipos e não guarda estado,
não valida formulário e não finge persistência: só faz a tela responder.

| Escreva no HTML | O que acontece |
| --- | --- |
| `.pill` irmãos | viram grupo: um ativo por vez, com a classe `.on` |
| `.pill[data-filter="x"]` + `[data-tag="x"]` nas linhas | o clique filtra as linhas da tela; `data-filter="all"` mostra todas |
| `.proc > .hd input[type=checkbox]` + `.inner` | marcar expande os campos; desmarcar esconde |
| `[data-clone=".appl"]` | clona o último bloco daquele seletor, limpa os campos e renumera |
| `.appl .del` | remove o bloco, mantendo pelo menos um |
| `input[data-keep]` dentro de um bloco clonado | mantém o valor na cópia (ex.: nome do responsável) |
| `.drop` + `[data-attach-list]` | a área de upload anexa um documento fictício na lista |
| `button.item` dentro de `.list`, sem `data-go` | marca seleção (`.sel`) entre os irmãos |
| `[data-exclusive-group]` + `input[data-exclusive]` | checkbox exclusivo: "nenhum dos anteriores" desmarca os outros, e vice-versa |
| `[data-async]` + `[data-async-warn]` dentro do grupo acima | qualquer marcação desabilita (`.off`) a opção e exibe o aviso |
| `[data-toggle="#id"]` | mostra/esconde o alvo |
| `.btn` sem `data-go` e sem `id` | aviso discreto: "ação ilustrativa · protótipo sem backend" |

Além disso, o `hashchange` passa a navegar: voltar/avançar do navegador e
link direto numa tela (`.../farmacias-parceiras/#b5`) funcionam.

Para avançar de tela, continua valendo `data-go="id"`, tratado pelo script
da própria página.

## Notas

- **Todos os dados são fictícios.** Nenhum dado real de paciente. Marque o
  que é fictício com a classe `.mock`.
- **Nenhum número é resultado medido.** O produto é pré-lançamento:
  indicadores entram como "metas do piloto", com aviso na tela.
- Os QR codes são ilustrativos: não apontam para lugar nenhum.
- Os tokens de cor e tipografia e os componentes replicam
  `frontend/src/index.css` e `frontend/src/components/ui/`. Não inventar
  visual novo: o valor do protótipo é parecer o produto.
- Cada protótipo pode acrescentar uma seção própria no fim do
  `proto.css` — nunca alterar as seções de cima.
- Telas mocadas: sem backend, autenticação, vídeo real ou persistência.
- Caminhos são relativos de propósito, para a pasta abrir também fora da raiz
  de um domínio (`file://`, subpasta, preview).
