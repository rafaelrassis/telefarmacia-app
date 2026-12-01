# Especificação: Toda a documentação dentro da plataforma

**Branch**: `main`
**Criada em**: 2026-12-01
**Status**: Implementada
**Entrada**: "Toda documentação deve ficar na https://telefarmacia-app.vercel.app/documentacao"

> Verificada contra a Constituição v1.0.0. O ponto sensível é o Princípio VII
> (privacidade por padrão): TECHNICAL.md e OPERACOES.md descrevem env vars, modelo de
> segurança, colunas-sombra e runbook de backup. Esse material **não** entra no bundle
> público — é servido pelo backend atrás do guard de admin.

---

## Etapa 0 — validação do estado do repositório

```bash
node scripts/docs-sync.mjs --check                                     # esperado: OK, 37 documentos
grep -c "admin/docs-md" backend/src/routes/adminRoutes.js              # esperado: 2 rotas
grep -rn "TECHNICAL\|OPERACOES\|constitution" frontend/src --include=*.jsx || echo "OK - doc restrita nao referenciada no frontend"
ls frontend/src/content/docs/                                          # só navegacao.md, design.md, navegacao.graph.json, manifest.json
node -e "const m=require('./frontend/src/content/docs/manifest.json'); if(m.some(d=>d.acesso!=='publico')) {console.error('VAZAMENTO'); process.exit(1)} console.log('OK - manifesto publico so tem doc publica')"
cd frontend && npm run build 2>&1 | tail -3
```

---

## Cenários de uso

### História 1 — A equipe lê a documentação onde o produto está (P1)

Hoje a documentação vive em `docs/`, `especificacoes/`, `casos-de-uso/` e `specs/`, espalhada
pelo GitHub. Quem não é dev não acha, e quem é dev precisa sair do produto.

**Critérios de aceite**:

1. **Dado** `/documentacao`, **então** existem três seções: Produto, Mapa de navegação e Biblioteca.
2. **Dado** a Biblioteca, **então** todo `.md` de documentação do repo aparece listado por grupo.
3. **Dado** um link `/documentacao?secao=biblioteca&doc=tecnico`, **então** abre direto nesse documento.

### História 2 — Mapa de navegação navegável, não só diagrama (P1)

O grafo em markdown resolve leitura; não resolve exploração. A equipe precisa clicar numa tela
e ver de onde se chega nela e para onde ela leva.

**Critérios de aceite**:

1. **Dado** o explorador, **então** a barra lateral lista os 6 domínios com a contagem de telas.
2. **Dado** uma tela selecionada, **então** as colunas "Entram de" e "Leva para" mostram as telas
   vizinhas com o gatilho da ligação (guarda, aba, modal, navegação, via backend).
3. **Dado** um clique numa tela vizinha, **então** a seleção muda para ela — navegação pelo grafo.
4. **Dado** `docs/navegacao.graph.json`, **então** o CI falha se alguma ligação apontar para tela
   inexistente ou alguma tela apontar para arquivo que não existe no repo.

### História 3 — Documentação sensível não vaza (P1)

**Critérios de aceite**:

1. **Dado** um visitante anônimo, **quando** baixa todo o bundle, **então** não encontra
   TECHNICAL.md, OPERACOES.md, constituição, specs nem casos de uso.
2. **Dado** um paciente logado, **quando** chama `/api/admin/docs-md`, **então** recebe 403.
3. **Dado** um admin, **então** lista e lê os documentos restritos.
4. **Dado** `GET /api/admin/docs-md/../../package.json`, **então** 400 ou 404 — o `:id` é
   resolvido por allowlist do manifesto, nunca concatenado como caminho.

### História 4 — Mobile não paga pela documentação (P1)

mermaid, cytoscape, katex e react-markdown somam ~3,6 MB. A base é mobile-first (Princípio VIII).

**Critérios de aceite**:

1. **Dado** o build, **então** esses pacotes ficam em `assets/docs/`, carregados só em `/documentacao`.
2. **Dado** o `index.html`, **então** não há `modulepreload` para nada em `assets/docs/`.
3. **Dado** o service worker, **então** o precache não cresce em relação à main anterior
   (medido: 1024,12 KiB antes → 1019,26 KiB depois, 16 entradas nos dois casos).

---

## Requisitos funcionais

- **RF-01** `scripts/docs-sync.mjs` copia os `.md` do repo para `frontend/src/content/docs/`
  (acesso `publico`) e `backend/src/content/docs/` (acesso `admin`), com manifesto em cada destino.
  A fonte de verdade continua sendo o arquivo original.
- **RF-02** `--check` falha quando a cópia diverge da fonte; roda como job no CI.
- **RF-03** O script aborta se algum documento `admin` for parar no destino público.
- **RF-04** `GET /api/admin/docs-md` e `GET /api/admin/docs-md/:id` atrás de `authMiddleware + adminMiddleware`,
  com allowlist por manifesto e erro logado com contexto (Princípio VI).
- **RF-05** `/documentacao` tem seções em `?secao=` e documento aberto em `?doc=` — deep link real.
- **RF-06** O explorador consome `docs/navegacao.graph.json` (75 telas, 119 ligações, 6 domínios),
  validado no CI.
- **RF-07** Diagramas Mermaid dentro dos `.md` renderizam na página, com `securityLevel: 'strict'`
  e import dinâmico.

## Inventário de funcionalidade preservada

| Precisa continuar igual | Prova |
|---|---|
| Conteúdo de produto do `/documentacao` | `ProdutoDoc.jsx` tem as 12 seções originais, texto idêntico |
| Aba "Doc. técnica" do painel admin | `GET /api/admin/docs` intocado; `DocsTecnicoTab.jsx` não alterado |
| Build do frontend | `cd frontend && npm run build` |
| Precache do service worker não regride | `precache N entries (… KiB)` na saída do build |
| `ConsultaModal.jsx` e chaves `@Telefarmacia:` | não aparecem no diff |

## Novas dependências (Princípio IX)

| Pacote | Justificativa | Custo |
|---|---|---|
| `react-markdown` + `remark-gfm` | renderizar os `.md` do repo sem reimplementar parser | chunk `assets/docs/`, sob demanda |
| `mermaid` | os grafos de `NAVEGACAO.md` já são Mermaid; renderizar na página evita manter duas versões | chunk `assets/docs/`, import dinâmico |

Nenhuma delas entra no bundle principal nem no precache.

## Critérios de sucesso

- Um link de documentação pode ser mandado para a equipe e abre no documento certo.
- Editar um `.md` e esquecer o sync quebra o CI, não o site.
- Paciente logado continua recebendo 403 em toda rota `/api/admin/*`.
- `/documentacao` não muda o peso do app instalado.

## Backlog decorrente

1. Gerar `navegacao.graph.json` por AST, em vez de curadoria manual.
2. Busca full-text na Biblioteca (hoje a busca só existe no explorador de navegação).
3. Mostrar o SHA do commit ao lado de cada documento, para o leitor saber de qual versão é.
4. Avaliar liberar as especificações para o ambiente `farmaceutico` quando a equipe crescer.
