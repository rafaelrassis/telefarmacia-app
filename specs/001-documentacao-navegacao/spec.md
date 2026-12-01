# Especificação: Documentação de navegação e grafos de tela

**Branch**: `main` (Fase 1 entregue direto; Fases 2–4 pendentes)
**Criada em**: 2026-12-01
**Status**: Fase 1 concluída · Fases 2–4 em backlog
**Entrada**: "Utilize o SDD e melhore a documentação, criando grafo de ligação de tela e etc"

> Verificada contra a Constituição v1.0.0. Nenhum princípio violado: mudança
> somente em `docs/`, `README.md` e `specs/` — zero alteração de código de produto,
> zero toque em `ConsultaModal.jsx`, zero chave `@Telefarmacia:` renomeada.

---

## Etapa 0 — validação do estado do repositório (obrigatória)

Rode antes de qualquer alteração em qualquer fase. Divergência = **PARE e reporte**.

```bash
# Rotas e ambientes
grep -c "<Route " frontend/src/App.jsx                                 # esperado: 11
grep -c "{ id: '" frontend/src/components/AdminPanel.jsx               # esperado: 13 abas
grep -c "{ id: '" frontend/src/components/PharmacistDashboard.jsx      # esperado: 7 abas
grep -c "perfil" frontend/src/components/PharmacistDashboard.jsx       # esperado: 1 (render morto)

# Inconsistências conhecidas (gates negativos)
grep -n "path=\"login\"" frontend/src/App.jsx || echo "OK - rota /login nao existe"
grep -c "navigate('/login')" frontend/src/components/pharmacist/PharmacistSignupWizard.jsx  # esperado: 1

# Documentação existente
ls docs/                                                               # DESIGN.md OPERACOES.md TECHNICAL.md NAVEGACAO.md
grep -rl "mermaid" docs/                                               # esperado: só docs/NAVEGACAO.md
```

---

## Cenários de uso

### História 1 — Dev novo entende o app em 15 minutos (P1)

Com investidor e equipe entrando, pessoas que nunca viram o código precisam saber
onde cada tela vive e como se chega nela sem ler 161 arquivos de `frontend/src`.

**Teste independente**: abrir `docs/NAVEGACAO.md` e, sem abrir o código, responder
"como o paciente chega na triagem urgente?" e "quais abas o admin tem?".

**Critérios de aceite**:

1. **Dado** `docs/NAVEGACAO.md`, **quando** o dev procura uma rota, **então** encontra
   rota, componente, arquivo e nível de acesso em uma tabela única (§9).
2. **Dado** um grafo de ambiente, **quando** o dev segue as setas, **então** cada nó
   corresponde a um componente real do repo, com o caminho do arquivo.
3. **Dado** um fluxo crítico (urgente, agendamento, cadastro de farmacêutico),
   **então** existe diagrama ponta a ponta incluindo caminhos de erro.

### História 2 — Spec futura não parte de documentação obsoleta (P1)

A Constituição (Princípio III) trata documentação como obsoleta por padrão. O mapa
precisa de gate de drift para ser confiável como insumo de spec.

**Critérios de aceite**:

1. **Dado** o §10.4, **então** há comandos `grep` com contagens exatas que falham
   quando rota, aba ou modal mudam sem atualizar o grafo.
2. **Dado** `docs/TECHNICAL.md` §4.1 e §4.3, **então** o conteúdo reflete o repo em
   2026-12-01 (rotas `/convite/:token`, `/ajuda/notificacoes`, `/documentacao`
   incluídas; 7 abas do farmacêutico listadas).

### História 3 — Inconsistências de navegação ficam visíveis (P2)

O exercício do grafo revela nós mortos e links quebrados que não aparecem em teste.

**Critérios de aceite**:

1. **Dado** o §10, **então** cada inconsistência tem arquivo, linha, impacto no usuário
   e `grep` que a comprova.
2. **Dado** que são bugs de produto, **então** o documento **não** os corrige
   (escopo fechado, Princípio IX) — vira backlog com fase própria.

---

## Requisitos funcionais

- **RF-01** `docs/NAVEGACAO.md` documenta: grafo de rotas, tabela de guardas, grafo
  por ambiente (paciente/farmacêutico/admin), camada global (Layout/Navbar), árvore
  de modais, fluxos ponta a ponta, índice tela→arquivo, inconsistências e manutenção.
- **RF-02** Diagramas em **Mermaid** (renderizam no GitHub e no mobile, sem imagem
  externa e sem ferramenta paga).
- **RF-03** Toda afirmação é verificável por `grep`/`sed` no repo — nada de memória.
- **RF-04** `README.md` ganha índice de documentação com "quando usar" cada arquivo.
- **RF-05** `docs/TECHNICAL.md` deixa de duplicar navegação: aponta para `NAVEGACAO.md`
  e corrige §4.1/§4.3.
- **RF-06** Nenhuma alteração em `frontend/` ou `backend/` nesta fase.

## Inventário de funcionalidade preservada

| Precisa continuar igual | Prova |
|---|---|
| Build do frontend | `cd frontend && npm run build` |
| Zero mudança de código de produto | `git diff --stat` toca só `docs/`, `README.md`, `specs/` |
| `ConsultaModal.jsx` intocado (Princípio II.1) | `git diff --name-only \| grep ConsultaModal \|\| echo OK` |
| Chaves `@Telefarmacia:` intactas (Princípio II.2) | `grep -rc "@Telefarmacia:" frontend/src \| grep -v ":0"` |
| Meet não reintroduzido (Princípio II.3) | `grep -ril "meet" docs/ README.md \|\| echo OK` |

## Fases

| Fase | Escopo | Status |
|---|---|---|
| 1 | `docs/NAVEGACAO.md` + correção de `TECHNICAL.md` §4.1/§4.3 + índice no README + esta spec | ✅ concluída |
| 2 | Corrigir `navigate('/login')` → `/entrar` e decidir o destino de `PharmacistProfileEditor` (expor aba ou remover render morto) | backlog |
| 3 | Teste de fumaça Vitest: renderiza cada rota de `App.jsx` e falha se algum `navigate()` do código aponte para rota inexistente | backlog |
| 4 | Rotas para abas (`/dashboard/:env/:aba`) + `?modal=` para triagem e atendimento — habilita deep link, botão voltar coerente no Android e analytics por tela | backlog |

Fase 2 é pré-requisito de Fase 3 só no sentido inverso: a Fase 3 **deve falhar**
antes da Fase 2 (prova que o teste pega o bug) e passar depois.

## Critérios de sucesso

```bash
# Fase 1
test -f docs/NAVEGACAO.md && echo OK
grep -c '```mermaid' docs/NAVEGACAO.md                                  # esperado: >= 8
grep -c "NAVEGACAO.md" README.md docs/TECHNICAL.md                      # esperado: >= 1 em cada
grep -n "ajuda/notificacoes" docs/TECHNICAL.md                          # §4.1 atualizado
git log origin/main -1                                                  # push confirmado (Princípio IV)
```

- **Medida 1**: dev novo responde "como o paciente chega na triagem urgente?" só com o doc.
- **Medida 2**: os `grep` de drift do §10.4 quebram se uma aba for adicionada sem atualizar o grafo.
- **Medida 3**: nenhuma spec futura precisa reauditar rotas do zero — basta rodar a Etapa 0 deste doc.

## Premissas

- Mermaid é suportado no render de Markdown do GitHub (confirmado) e é a única
  dependência de diagrama — nada novo na stack (Princípio IX).
- O grafo descreve o frontend. Contratos de API continuam em `TECHNICAL.md` §2 e §5.
- Abas e modais não têm URL hoje; o documento registra isso como característica
  atual, não como desejo de produto.
