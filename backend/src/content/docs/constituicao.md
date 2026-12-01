# Constituição — FarmaConsulta (telefarmacia-app)

**Versão:** 1.0.0
**Ratificada em:** 2026-11-30
**Última emenda:** 2026-11-30

Este documento é a autoridade máxima do projeto. Toda spec, plano, task e
implementação gerada por qualquer agente deve ser verificável contra os
princípios abaixo. Em caso de conflito entre um pedido e esta constituição,
o agente **para e pergunta** — não decide sozinho.

---

## Contexto do produto

FarmaConsulta é uma PWA brasileira de telefarmácia que conecta pacientes a
farmacêuticos clínicos para consultas remotas. Opera sob a **Resolução CFF
nº 727/2022**.

- Modelo **por fila**, não por agendamento: o paciente envia triagem, paga via
  PIX e recebe orientação do farmacêutico pelo WhatsApp.
- Papéis: `PACIENTE`, `FARMACEUTICO`, admin (derivado de env, ver Princípio V).
- Produto **pré-lançamento** — sem usuários reais ainda, mas já com investidor
  e equipe entrando. Nada de atalhos que não escalem para mais de um dev.
- Repositório: `rafaelrassis/telefarmacia-app` (monorepo `frontend/` + `backend/`).
- Especificações e commits em **português**.

### Stack canônica

| Camada | Tecnologia |
|---|---|
| Frontend | React 18 + Vite, Tailwind CSS v4, Workbox SW — deploy Vercel |
| Backend | Node.js + Express + Prisma 5.22 + PostgreSQL — deploy Railway |
| Auth | Google OAuth 2.0, JWT, TOTP (`otplib`) opcional |
| Pagamento | PIX (hoje simulado), Mercado Pago planejado |
| Infra | Uploads em S3 privado (`sa-east-1`, SSE + versionamento) via `utils/storage.js`; Sentry; GitHub Actions + Vitest/Supertest |
| Pacotes | **npm** (nunca yarn/pnpm) |

Mudar qualquer item desta tabela exige emenda a esta constituição.

---

## Princípios

### I. Compliance em saúde não é negociável

Nenhum dado exibido ao usuário pode ser fabricado. Estrelas, avaliações,
depoimentos, contadores de atendimento, selos de segurança e qualquer número
de prova social só entram na UI se vierem do banco de dados com origem
verificável.

**Regra:** se o dado não existe, o componente não existe. Não se usa
placeholder "realista", mock visual nem valor de exemplo em tela de produção.

Textos de consentimento de telefarmácia, termos LGPD e o modelo de afiliados
"Onde Comprar" **não podem ir ao ar sem validação jurídica**. Features nesse
grupo nascem atrás de flag em `false`.

### II. Guardrails absolutos de código

Estes pontos são intocáveis sem autorização explícita do dono do produto em
cada pedido. Um agente que precise mexer aqui deve parar e perguntar antes.

1. **`ConsultaModal.jsx`** — o botão único de WhatsApp e a geração automática
   de PDF não se alteram. Nada de refatorar "de passagem".
2. **Chaves de `localStorage` com prefixo `@Telefarmacia:`** —
   `token`, `user`, `env`, `muteSom` são imutáveis. Renomear desloga todos
   os usuários.
3. **Google Meet não volta.** Foi removido do produto. Nenhum import,
   componente, rota, texto ou link de Meet é reintroduzido.
4. **Timezone `America/Sao_Paulo`** é a referência de todo cálculo de data.
   Nada de `new Date()` sem timezone explícito em lógica de negócio.
5. **PIX permanece simulado** até a implementação do Mercado Pago ser aprovada
   como fase própria.

### III. Etapa 0 obrigatória: validar antes de tocar

Nenhuma spec é executável sem um bloco **Etapa 0** no início, com validação
por `grep` do estado real do repositório e **contagens exatas embutidas**,
para que o agente executor detecte drift antes de alterar qualquer arquivo.

Formato mínimo:

```bash
# Etapa 0 — valide TUDO antes de editar. Qualquer divergência: PARE e reporte.
grep -c "termoEsperado" caminho/do/arquivo.jsx      # esperado: 3
grep -n "termoQueNaoDeveExistir" caminho/arquivo.js || echo "OK - nao existe"
```

Regras:

- **Grep negativo é gate.** Confirmar que algo *não* existe vale tanto quanto
  confirmar que existe.
- Documentação e memória do projeto são frequentemente **obsoletas** em relação
  ao repo. O repositório é a única fonte de verdade. Audite primeiro, sempre.
- Toda spec carrega um **inventário de funcionalidade preservada**: o que deve
  continuar funcionando exatamente como antes, com o grep que prova isso.
- Critérios de aceite são verificáveis por `grep`/comando, nunca por
  "verifique visualmente se está bonito".

### IV. Fases, commits e push confirmado

- Trabalho grande é quebrado em **fases numeradas**; **um commit por fase**.
- O gate de regressão antes de cada commit é:
  ```bash
  cd frontend && npm ci --silent 2>&1 | tail -5 && npm run build 2>&1 | tail -15
  ```
  Build quebrado = não commita. Sem exceção.
- `npm install` **não** roda no diretório `backend/` em ambiente de agente
  (restrição de download de binário do Prisma).
- Branches em kebab-case: `feature/totp-2fa-opcional`, `fix/mobile-admin-overflow`.
- O trabalho **não está pronto sem push confirmado**. Critério formal de aceite:
  ```bash
  git log origin/<branch> -1
  ```
  mais o link do PR. Terminar local sem publicar é falha de entrega.
- O dono do produto trabalha **exclusivamente no mobile**: upload de arquivo é
  impossível. Todo entregável é um artefato único de copiar e colar.

### V. Fatos de arquitetura que a spec não pode contrariar

- **Não existe role de admin no schema Prisma.** Admin é derivado da env
  `ADMIN_EMAILS`. Nenhuma spec assume `role === 'ADMIN'` no banco.
- **Colunas-sombra são risco real:** parte do backend usa SQL cru referenciando
  colunas criadas por scripts `migrate-*.mjs` que o `prisma migrate deploy`
  **não** executa. Isso já causou 500 em produção. Toda mudança de schema
  declara explicitamente como a coluna chega ao banco de produção.
- **Props de duplo propósito** (ex.: `onClose`) exigem guardrail quando se
  remove UI que as chama.
- **Rate limiters compartilhados** entre endpoints de auth fazem cadastro e
  login consumirem a mesma cota. Novo endpoint sensível = limiter próprio.

### VI. Falha silenciosa é bug

`catch` que engole erro é proibido em código novo. Todo erro é logado com
contexto suficiente para diagnóstico e, quando relevante para o usuário,
reportado na UI. Isso é especialmente obrigatório em push notifications,
webhook de pagamento e upload de arquivo — áreas onde a falha silenciosa já
custou tempo de depuração.

Para pagamento, além do log: **validação de assinatura de webhook** e
**idempotência** são requisitos, não melhorias.

### VII. Privacidade por padrão

Todo endpoint e toda query que devolve dado de consulta, documento ou perfil
filtra por `userId`/perfil do solicitante. Já houve bug de paciente vendo
consulta de outro paciente — isso é falha crítica, não bug comum.

Toda spec que toque dados de paciente declara: quem pode ler, quem pode
escrever, e o grep que prova o filtro.

Dados de saúde não vão para log, Sentry, analytics ou mensagem de erro.

### VIII. Mobile e dark mode são requisito, não polimento

A base de usuários é mobile-first. Toda tela entregue funciona em viewport
pequena, sem overflow horizontal, e legível em dark mode.

- Usar **tokens semânticos** de cor, não `gray-*` hardcoded. Existem ~310
  ocorrências legadas a limpar — não adicione novas.
- Exceção conhecida: o QR Code do PIX exige fundo claro mesmo em dark mode.
- Chrome não reabre prompt de push/instalação por ~90 dias após o usuário
  dispensar. Nenhum código contorna isso — a UI deve ter estado de bloqueio
  explicado (`PushBlockedHelp`), não tentar forçar o prompt.

### IX. Simplicidade e escopo fechado

A spec entrega o que foi pedido e nada além. Sem refatoração oportunista, sem
troca de biblioteca, sem "já que estou aqui". Melhoria percebida fora de
escopo vira item de backlog proposto no fim da spec, não código no meio dela.

Nova dependência exige justificativa de uma linha e aprovação. O padrão é
resolver com o que já está na stack.

---

## Workflow

1. Rafael dá a direção.
2. O agente **audita o repositório** (clone `--depth 1`, sweeps de `grep -rln`,
   leitura alvo com `sed -n`) antes de escrever qualquer linha de spec.
3. Quando falta contexto visual, **mockup HTML antes da spec**. Com contexto
   claro, pula o mockup.
4. O agente produz a spec: Etapa 0, inventário preservado, guardrails, fases,
   critérios de aceite por grep, confirmação de push.
5. Rafael roda a spec no Claude Code.
6. Checklist de verificação formal quando a mudança é ampla.

---

## Governança

- Esta constituição **supera** qualquer convenção não escrita, hábito anterior
  ou preferência de agente.
- Toda spec, plano e PR é verificável contra os Princípios I a IX. Um plano que
  viole um princípio é rejeitado, não negociado no código.
- Violação consciente de um guardrail do Princípio II exige autorização
  explícita do dono do produto **no pedido específico** — permissão passada não
  vale para o pedido seguinte.
- Emendas: alteração de princípio ou da stack canônica requer bump de versão
  aqui, com data e justificativa de uma linha.
- Versionamento desta constituição: semântico.
  **MAJOR** = remoção ou redefinição de princípio.
  **MINOR** = novo princípio ou seção.
  **PATCH** = esclarecimento sem mudança de regra.
