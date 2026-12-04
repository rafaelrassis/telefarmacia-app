# Documentação Técnica — FarmaConsulta

> **Navegação de telas:** rotas, guardas, abas, modais e fluxos ponta a ponta estão em
> [`NAVEGACAO.md`](./NAVEGACAO.md), com grafos Mermaid. Este documento cobre arquitetura,
> backend, dados e segurança.

## Índice

1. [Visão geral da arquitetura](#1-visão-geral-da-arquitetura)
2. [Backend](#2-backend)
   - 2.1 [Entry point e inicialização](#21-entry-point-e-inicialização)
   - 2.2 [Autenticação e autorização](#22-autenticação-e-autorização)
   - 2.3 [Rotas e controllers](#23-rotas-e-controllers)
   - 2.4 [Serviços externos](#24-serviços-externos)
   - 2.5 [Tarefas agendadas (cron)](#25-tarefas-agendadas-cron)
3. [Banco de dados](#3-banco-de-dados)
   - 3.1 [Schema Prisma](#31-schema-prisma)
   - 3.2 [Campos raw (fora do schema)](#32-campos-raw-fora-do-schema)
   - 3.3 [Diagrama de entidades](#33-diagrama-de-entidades)
   - 3.4 [Migrations](#34-migrations)
4. [Frontend](#4-frontend)
   - 4.1 [Estrutura de rotas](#41-estrutura-de-rotas)
   - 4.2 [AuthContext](#42-authcontext)
   - 4.3 [Componentes principais](#43-componentes-principais)
   - 4.4 [PWA](#44-pwa)
5. [Fluxos de dados](#5-fluxos-de-dados)
   - 5.1 [Autenticação](#51-autenticação)
   - 5.2 [Consulta agendada](#52-consulta-agendada)
   - 5.3 [Consulta urgente](#53-consulta-urgente)
   - 5.4 [Ciclo de vida de uma consulta (fila)](#54-ciclo-de-vida-de-uma-consulta-fila)
   - 5.5 [Emissão e distribuição de receita](#55-emissão-e-distribuição-de-receita)
   - 5.6 [Pagamentos e carteira](#56-pagamentos-e-carteira)
   - 5.7 [Alterar e recuperar senha](#57-alterar-e-recuperar-senha)
   - 5.8 [Confirmação de e-mail no cadastro](#58-confirmação-de-e-mail-no-cadastro)
6. [Modelo de segurança](#6-modelo-de-segurança)
   - 6.1 [Isolamento de dados entre usuários](#61-isolamento-de-dados-entre-usuários)
   - 6.2 [Rate limiting](#62-rate-limiting)
   - 6.3 [LGPD](#63-lgpd)
   - 6.4 [Hardening (cabeçalhos, erros, logs)](#64-hardening-cabeçalhos-erros-logs)
7. [Variáveis de ambiente](#7-variáveis-de-ambiente)
8. [Scripts de manutenção](#8-scripts-de-manutenção)
9. [Testes](#9-testes)

---

## 1. Visão geral da arquitetura

```
┌─────────────────────────────────────────────────────────────┐
│                         Cliente                             │
│  React 18 SPA (Vite 5 · Tailwind v4 · React Router v7)     │
│  PWA instalável (vite-plugin-pwa)                           │
└────────────────────────┬────────────────────────────────────┘
                         │ HTTPS / JSON  (Bearer JWT)
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                     Backend (Node.js ESM)                   │
│  Express 5  ·  Prisma ORM v5  ·  node-cron                 │
│                                                             │
│  ┌──────────┐  ┌────────────┐  ┌─────────────────────────┐ │
│  │  Routes  │→ │Controllers │→ │  Prisma Client + rawSQL │ │
│  └──────────┘  └────────────┘  └────────────┬────────────┘ │
│                                             │               │
│  ┌───────────────────┐                      │               │
│  │  Services         │                      │               │
│  │  · emailService   │                      │               │
│  └───────────────────┘                      │               │
└─────────────────────────────────────────────┼───────────────┘
                                              │
                         ┌────────────────────▼──────────────┐
                         │        PostgreSQL 15               │
                         │  (Prisma migrations + raw fields)  │
                         └───────────────────────────────────┘
```

A aplicação é um monorepo com dois projetos independentes (`backend/` e `frontend/`) que se comunicam exclusivamente via API REST. Não há SSR nem WebSockets — todo estado em tempo real é obtido por polling ou recarregamento manual.

---

## 2. Backend

### 2.1 Entry point e inicialização

**`backend/server.js`**

```
node server.js
  └── import app from './src/app.js'
  └── app.listen(PORT)
  └── initCronJobs()        ← registra jobs de manutenção
```

**`backend/src/app.js`**

Configura, na ordem:

1. CORS — lista de origens permitidas lida de `FRONTEND_URL` (suporta múltiplas origens separadas por vírgula)
2. `express.json()` + `express.urlencoded()`
3. Rate limiters (instâncias independentes por grupo de rotas)
4. Servir arquivos de upload em `/uploads` — rotas que leem da camada de storage (`utils/storage.js`), nunca `express.static`
5. `GET /api/health` — health check sem autenticação
6. Todas as rotas prefixadas em `/api`
7. Handler 404 global

O backend usa `"type": "module"` (ESM nativo). Todos os imports usam extensão `.js` explícita.

---

### 2.2 Autenticação e autorização

#### JWT

O token é gerado no login com payload `{ id, email, role, isAdmin }` e verificado pelo `authMiddleware`:

```js
// src/middlewares/authMiddleware.js
jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
  req.user = user;   // { id, email, role, isAdmin }
  next();
});
```

O frontend armazena o token em `localStorage` sob a chave `@Telefarmacia:token` e o envia em cada requisição como `Authorization: Bearer <token>`.

Não existe tabela de sessões — a invalidação de tokens antigos após troca/reset de senha (§5.7) é feita comparando o `iat` do JWT com `User.passwordChangedAt` a cada requisição autenticada (uma consulta extra, indexada por PK, dentro de `authMiddleware`).

#### Google OAuth

O fluxo usa `google-auth-library` para verificar o `id_token` enviado pelo frontend (obtido via `@react-oauth/google`). Se o usuário não existir, é criado automaticamente. Se existir com e-mail/senha, o `googleId` é vinculado ao cadastro existente. Em qualquer um dos dois casos, `User.emailVerified` é marcado (Google já provou a posse do e-mail) — ver §5.8.

#### Confirmação de e-mail

Contas criadas por e-mail/senha nascem com `User.emailVerified = null` e não conseguem usar `POST /auth/login` até confirmar o e-mail (`403 { code: 'EMAIL_NOT_VERIFIED' }`). Contas Google já nascem confirmadas. Detalhes completos, incluindo o job de exclusão automática de cadastros não confirmados, em §5.8 e em `especificacoes/spec-confirmacao-email.md`.

#### Guarda de roles

Cada controller verifica `req.user.role` para proteger recursos:

```js
if (req.user.role !== 'FARMACEUTICO') return res.status(403).json({ error: '...' });
if (req.user.role !== 'PACIENTE')     return res.status(403).json({ error: '...' });
```

Rotas administrativas usam `adminMiddleware` em camada adicional. Não existe flag `isAdmin` no schema — o middleware resolve a identidade de admin comparando `req.user.email` contra a união de `ADMIN_EMAILS` (env) e `SystemConfig.admin_emails` (lista editável via `GET/POST/DELETE /api/admin/admins`), com cache de 30s:

```js
// src/middlewares/adminMiddleware.js (resumo)
const emails = await getAdminEmails(); // env ∪ SystemConfig.admin_emails, cache 30s
if (!req.user || !emails.includes(req.user.email.toLowerCase())) {
  return res.status(403).json({ error: 'Acesso restrito a administradores.' });
}
```

---

### 2.3 Rotas e controllers

#### `/api/auth` — AuthController

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/auth/register` | Criação de conta com e-mail/senha |
| POST | `/auth/login` | Login com e-mail/senha → retorna JWT |
| POST | `/auth/google` | Login/cadastro via Google OAuth |
| GET | `/auth/me` | Retorna dados do usuário autenticado |
| PUT | `/auth/onboarding` | Marca `onboardingConcluido` no perfil |
| POST | `/auth/esqueci-senha` | Gera token de reset e envia e-mail (sempre 200, mensagem genérica) |
| POST | `/auth/redefinir-senha` | Consome o token e define nova senha |
| POST | `/auth/confirmar-email` | Confirma o e-mail via token de 24h (idempotente) |
| POST | `/auth/reenviar-confirmacao` | Reenvia o link de confirmação (sempre 200, mensagem genérica) |

Rate limiter: 20 tentativas por IP a cada 15 min (todo `/api/auth/*`) + limites dedicados de `/auth/esqueci-senha` e `/auth/reenviar-confirmacao` (ver §6.2).

---

#### `/api/conta` — PasswordController

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| POST | `/conta/alterar-senha` | Sim | Altera senha (exige `senhaAtual` se o usuário já tiver uma) ou define a primeira senha local de uma conta só-Google |

---

#### `/api` — PharmacistController

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/pharmacists` | Não | Lista farmacêuticos aprovados com filtros |
| GET | `/pharmacists/:id/availability` | Não | Slots disponíveis de um farmacêutico (filtra bloqueios de agenda) |
| GET | `/pharmacists/me/schedule` | Sim | Agenda própria (slots criados) |
| GET | `/pharmacists/me/weekly-schedule` | Sim | Grade semanal configurada |
| PUT | `/pharmacists/weekly-schedule` | Sim | Salva grade semanal (gera slots respeitando horário do sistema e bloqueios) |
| POST | `/pharmacists/availability` | Sim | Gera slots a partir da grade semanal |
| DELETE | `/pharmacists/availability/:id` | Sim | Remove slot (não reservado) |
| PATCH | `/pharmacists/profile` | Sim | Atualiza bio, tags e chave PIX |
| POST | `/farmaceuticos/cadastro` | Sim | Upload de documentos CRF + identidade |
| PATCH | `/farmaceuticos/me/disponibilidade` | Sim | Toggle online/offline |
| GET | `/farmaceutico/calendario` | Sim | Consultas aceitas (visão calendário) |
| GET | `/farmaceutico/consultas` | Sim | Histórico de consultas com filtros e paginação |
| GET | `/farmaceutico/ganhos` | Sim | Relatório financeiro por período |
| GET | `/farmaceutico/urgentes-aceitas` | Sim | Urgentes em andamento |

---

#### `/api` — PacienteController

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/pacientes/perfil` | Cria perfil clínico do paciente |
| GET | `/pacientes/perfil` | Retorna perfil + lista de dependentes |
| PUT | `/pacientes/perfil` | Atualiza dados pessoais |
| GET | `/paciente/historico` | Consultas concluídas (MyAppointments) |
| GET | `/paciente/agendamentos` | Consultas ativas/agendadas |
| GET | `/pacientes/dados-saude` | Dados de saúde do titular |
| PATCH | `/pacientes/dados-saude` | Salva dados de saúde do titular |
| GET | `/paciente/proxima-consulta` | Próxima consulta agendada |
| GET | `/paciente/extrato` | Extrato de transações da carteira |
| PATCH | `/paciente/onboarding/concluir` | Finaliza onboarding |
| GET | `/paciente/notificacoes` | Notificações do usuário |
| PATCH | `/paciente/notificacoes/marcar-lidas` | Marca notificações como lidas |
| GET | `/paciente/consulta/:id/pdf` | Baixa PDF da receita (autenticado) |
| GET | `/paciente/consulta/:id` | Detalhes de uma consulta (visão paciente) |
| GET | `/paciente/documentos` | Todas as receitas e orientações de consultas concluídas |
| GET | `/paciente/retorno-sugerido` | Retorno sugerido pelo farmacêutico pendente de resposta |

---

#### `/api` — FilaController

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/fila/agendar` | Entra na fila agendada (debita crédito) |
| POST | `/fila/urgente` | Entra na fila urgente |
| GET | `/fila/urgente/ativa` | Status da urgente ativa do paciente (inclui `posicao`, `total_aguardando`, `tempo_medio_aceite_min` e `farmaceuticos_online` quando `status: 'aguardando'`) |
| GET | `/fila/urgente/:id` | Status de urgente específica |
| POST | `/fila/urgente/:id/cancelar` | Cancela urgente (devolve crédito) |
| POST | `/fila/agendadas/:id/cancelar` | Cancela agendada (devolve crédito) |
| GET | `/fila/agendadas` | Lista agendadas aguardando (farmacêutico) |
| GET | `/fila/urgentes` | Lista urgentes aguardando (farmacêutico) |
| POST | `/fila/agendadas/:id/aceitar` | Farmacêutico aceita agendada |
| POST | `/fila/urgente/:id/aceitar` | Farmacêutico aceita urgente |

---

#### `/api` — ConsultaController

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/consulta/:id` | Dados completos da consulta (farmacêutico) |
| PATCH | `/consulta/:id/iniciar` | Marca consulta como iniciada |
| PATCH | `/consulta/:id/concluir` | Conclui consulta (salva observações, retorno sugerido) |
| PATCH | `/consulta/:id/cancelar` | Cancela e devolve crédito |
| PATCH | `/consulta/:id/devolver` | Farmacêutico devolve consulta à fila |
| PATCH | `/consulta/:id/salvar-rascunho` | Salva rascunho sem concluir |
| POST | `/consulta/:id/receita/pdf` | Gera PDF da receita (PDFKit) |
| GET | `/consulta/:id/detalhes` | Detalhes resumidos (paciente + farmacêutico) |
| GET | `/consulta/:id/historico-completo` | Histórico clínico completo do paciente |
| GET | `/paciente/:id/historico` | Histórico público de consultas de um paciente |
| PATCH | `/consulta/:id/sem-contato` | Marca sem contato (farmacêutico) |
| PATCH | `/consulta/:id/remarcar` | Paciente solicita remarcação |
| PATCH | `/consulta/:id/responder-remarcacao` | Paciente aceita/recusa proposta |
| PATCH | `/consulta/:id/propor-remarcacao` | Farmacêutico propõe nova data |
| PATCH | `/consulta/:id/dispensar-retorno` | Paciente dispensa retorno sugerido |
| POST | `/consulta/:id/encaminhamento/pdf` | Gera PDF de encaminhamento (PDFKit) |
| POST | `/consulta/:id/recibo/pdf` | Paciente gera recibo financeiro em PDF (consulta concluída) |

---

#### `/api` — DependentController

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/dependentes` | Lista dependentes ativos do titular |
| POST | `/dependentes` | Cria dependente (requer `aceitouResponsabilidade: true`) |
| PATCH | `/dependentes/:id` | Atualiza dados do dependente |
| DELETE | `/dependentes/:id` | Soft-delete (`ativo: false`) |
| GET | `/dependentes/:id/saude` | Dados de saúde do dependente |
| PATCH | `/dependentes/:id/saude` | Salva dados de saúde do dependente |

---

#### Demais rotas

| Grupo | Prefixo | Descrição |
|-------|---------|-----------|
| Avaliação | `/avaliacoes` | CRUD de avaliações pós-consulta |
| Pagamento (carteira) | `/pagamentos` | PIX mock + crédito em carteira |
| Admin | `/admin` | Aprovação de farmacêuticos, config do sistema |
| Parceiros | `/parceiros` | Farmácias afiliadas (flag-gated) |
| Consentimento | `/consent/telefarmacia` | Aceite do termo de teleconsulta |
| LGPD | `/lgpd/exportar`, `/lgpd/excluir-conta` | Direitos do titular |

---

### 2.4 Serviços externos

#### E-mail (`src/services/emailService.js`)

Usa Nodemailer com transporte SMTP configurável. Se `SMTP_HOST` não estiver definido, as funções registram aviso e retornam silenciosamente (não lançam exceção). Eventos disparados:

- `notifyAdminNewPharmacist` — novo farmacêutico enviou documentos para aprovação
- `sendVerificationEmail` — link de confirmação de e-mail no cadastro por credenciais, válido por 24h (ver §5.8)

#### PDFKit

Geração de receita e encaminhamento em PDF server-side. O PDF é montado em memória (`pdfToBuffer`) e gravado na camada de storage (S3 em produção), e o caminho `/uploads/receitas/...` é armazenado nos campos raw `receita_pdf_url` / `encaminhamento_pdf_url` da tabela `FilaAgendada` / `FilaUrgente`. O download é sempre autenticado — nunca há URL pública.

O recibo (`POST /consulta/:id/recibo/pdf`) segue um padrão diferente: é gerado sob demanda e enviado direto na resposta (`doc.pipe(res)`), sem gravar arquivo em disco nem persistir URL — documento puramente financeiro (sem dados clínicos), disponível apenas ao paciente dono de uma consulta `concluido`.

#### Web Push (`src/services/pushService.js`)

`sendPushToUser(userId, payload)` envia para todas as `PushSubscription` do usuário (remove subscriptions inválidas — HTTP 404/410 — automaticamente). Wrappers com texto genérico (sem conteúdo clínico, por LGPD):

- `notifyFarmaceuticosUrgente` — nova urgente na fila (farmacêuticos online)
- `notifyConsultaAceita` — farmacêutico aceitou a consulta do paciente
- `notifyLembreteConsulta` — lembrete ~1h antes de consulta agendada aceita (job de cron, ver 2.5)
- `notifyReceitaPronta` — orientações/receita disponíveis após conclusão
- `notifyEstorno` — créditos devolvidos à carteira (cancelamento pelo farmacêutico, devolução ou expiração)

---

### 2.5 Tarefas agendadas (cron)

```js
// src/cronJobs.js
// A cada 5 min: urgentes aguardando há mais de N min sem farmacêutico aceitar → estorno
// A cada 5 min: urgentes aceitas sem início (alerta em 30min, cancela com estorno em 60min)
// A cada 30 min: atendimentos (fila) em andamento há mais de 4h → alerta
// A cada 15 min: agendadas aguardando cujo horário + tolerância já passou → cancela com estorno
// A cada 15 min: agendadas aceitas entre 45–75 min no futuro sem lembrete enviado → push de lembrete
// De hora em hora: cadastros por credenciais não confirmados há mais de 24h → excluídos (ver §5.8)
```

Todo o ciclo de vida das consultas (`FilaAgendada`, `FilaUrgente`) é controlado pelos jobs acima, que rodam sobre os próprios status da fila (`aguardando`, `aceito`, `em_atendimento`). O job de expiração de agendadas reaproveita `status: 'cancelado'` + `motivo_cancelamento` (não introduz um status novo) e usa `SystemConfig.tolerancia_expiracao_agendada_min` (default 30 min) como janela de tolerância após o horário marcado. Deliberadamente não duplica a expiração de `FilaUrgente` aguardando, que já é coberta pelo primeiro job.

O job de cadastros não confirmados (`jobExcluirCadastrosNaoConfirmados`) é o único que não mexe em `FilaAgendada`/`FilaUrgente` — opera sobre `User`/`VerificationToken` e nunca exclui uma conta com qualquer pagamento ou consulta associada (paciente ou farmacêutico), nem contas Google. Ver §5.8.

---

## 3. Banco de dados

### 3.1 Schema Prisma

#### `User`
Usuário central. Pode ter role `PACIENTE` ou `FARMACEUTICO`. A flag `isAdmin` não existe no schema — é derivada do campo `adminEmails` em `SystemConfig` ou verificada por lista de e-mails no `adminMiddleware`. `password` é opcional (`null` para contas só-Google); `passwordChangedAt` é gravado a cada troca/reset de senha e usado por `authMiddleware` para invalidar tokens emitidos antes dessa data (§5.7). `emailVerified` (`DateTime?`) é preenchido automaticamente para contas Google e, para contas por credenciais, só após a confirmação por link (§5.8) — usuários existentes antes dessa feature foram retroativamente marcados como verificados (`emailVerified = createdAt`) na migration, para não puni-los.

Relações:
- `1:1` com `PacienteProfile` ou `PharmacistProfile`
- `1:1` com `Carteira`
- `1:N` com `FilaAgendada`, `FilaUrgente`, `Availability`, `WeeklySchedule`, `BloqueioAgenda`, `Notificacao`, `DependentProfile`, `ConsentRecord`, `PushSubscription` (Web Push), `AdminAuditLog`, `PasswordReset`, `VerificationToken`

#### `PasswordReset`
Token de redefinição de senha (Fluxo "esqueci minha senha"). Só o hash SHA-256 do token é persistido em `tokenHash` (`@unique`); o token em claro só existe em memória e no e-mail enviado. `expiresAt` é 30 min após a criação; `usedAt` marca uso único — ao gerar um novo token para o mesmo usuário, quaisquer tokens anteriores ainda ativos (`usedAt: null`) são marcados como usados antes da criação.

#### `VerificationToken`
Token de confirmação de e-mail no cadastro (§5.8). Mesmo padrão de hash SHA-256 do `PasswordReset`, mas `expiresAt` é sempre `User.createdAt + 24h` (nunca `now() + 24h`) — inclusive em reenvios, para não estender o prazo do job de exclusão automática. Sem campo `usedAt`: a idempotência da confirmação é resolvida checando `User.emailVerified` antes de checar o token (ver spec dedicada para o porquê).

#### `PacienteProfile`
Dados clínicos e pessoais do paciente. Campos de endereço são opcionais (preenchidos no onboarding). `onboardingConcluido` é `false` até o paciente completar o wizard de 3 etapas.

#### `PharmacistProfile`
Dados profissionais. `isApproved` começa em `false` — o farmacêutico só aparece na listagem após aprovação pelo admin. `isOnline` é controlado manualmente pelo farmacêutico via toggle no dashboard.

#### `FilaAgendada`
Consulta com data/hora marcada. Campos de estado: `status` (`aguardando` → `em_andamento` → `concluido` | `cancelado` | `devolvido`). O campo `dependentId` é nulo quando a consulta é para o titular.

#### `FilaUrgente`
Consulta sem agendamento. O paciente entra na fila e aguarda um farmacêutico online aceitar. `aceitoEm` registra o momento em que o farmacêutico aceitou.

#### `Availability`
Slots de horário disponíveis criados pelo farmacêutico (manualmente ou gerados a partir da `WeeklySchedule`). `isBooked: true` quando reservado. Slots dentro de um `BloqueioAgenda` são filtrados na listagem pública e removidos ao criar o bloqueio.

#### `WeeklySchedule`
Grade semanal do farmacêutico (dia da semana + hora início/fim). Ao salvar, regenera `Availability` para os próximos 28 dias, respeitando a intersecção com `SistemaHorario` e os `BloqueioAgenda` ativos.

#### `BloqueioAgenda`
Bloqueio de um intervalo (`dataInicio`–`dataFim`) na agenda do farmacêutico. Criar um bloqueio com conflitos (consultas de fila aceitas no período) exige `forcar: true`, o que cancela slots livres e notifica os pacientes afetados.

#### `Carteira` + `TransacaoCarteira`
Carteira virtual do paciente. O saldo é debitado ao entrar na fila e creditado ao cancelar ou quando o farmacêutico devolve. Todas as movimentações ficam em `TransacaoCarteira` com `saldoApos` para reconstruir o histórico.

#### `DependentProfile`
Dependente vinculado a um titular (`ownerId`). Soft-delete via `ativo: false`. `dadosSaude` é um campo `Json` sem schema fixo (mesmo padrão dos dados de saúde do titular). `aceitouResponsabilidade` deve ser `true` — validado no backend.

#### `Avaliacao`
Avaliação pós-consulta. Pode estar vinculada a `FilaAgendada` ou `FilaUrgente` (apenas um dos dois ao mesmo tempo, o outro fica `null`).

#### `FarmaceuticoStatus`
Tabela separada de status online/offline para evitar lock na tabela `User`. `ultimoPing` é atualizado a cada interação para detectar desconexões.

#### `PartnerPharmacy` + `AffiliateClick`
Farmácias parceiras com link de afiliado. `AffiliateClick` registra cada clique para relatório de conversão.

#### `ConsentRecord`
Registro imutável de aceite de termos. `@@unique([userId, tipoTermo, versaoTermo])` garante que o mesmo termo não seja aceito duas vezes. `ip` armazena o IP do usuário no momento do aceite (art. 7º LGPD).

#### `Notificacao`
Notificações in-app. `lida: false` até o paciente abrir o painel. `consultaId` é opcional — usado para navegação direta.

#### `SystemConfig`
Tabela chave-valor para configurações globais do sistema (ex.: horário de funcionamento, flags de feature).

#### `SistemaHorario`
Horário de funcionamento por dia da semana. Usado pelo frontend para exibir aviso de fora do horário.

---

### 3.2 Campos raw (fora do schema)

As tabelas `FilaAgendada` e `FilaUrgente` têm colunas adicionadas via migrations manuais (`.mjs`) que **não estão no schema Prisma** — são acessadas exclusivamente via `prisma.$queryRawUnsafe`:

| Coluna | Tabela | Tipo | Conteúdo |
|--------|--------|------|----------|
| `triagem` | ambas | `JSONB` | Dados do formulário de triagem preenchido pelo paciente |
| `observacoes` | ambas | `TEXT` | Orientações escritas pelo farmacêutico |
| `receita` | ambas | `JSONB` | Itens da receita (array de medicamentos) |
| `receita_pdf_url` | ambas | `TEXT` | Caminho relativo do PDF no servidor |
| `motivo` | ambas | `TEXT` | Motivo principal da consulta (do formulário de triagem) |
| `finalizacao` | ambas | `JSONB` | Dados de finalização: retorno sugerido, observações de alta |
| `encaminhamento_pdf_url` | ambas | `TEXT` | Caminho relativo do PDF de encaminhamento |
| `lembrete_enviado` | `FilaAgendada` | `BOOLEAN` | `true` após o cron enviar o push de lembrete (~1h antes), evita reenvio |
| `retorno_sugerido` | ambas | `JSONB` | `{ dias_sugeridos, observacao }` definido pelo farmacêutico ao concluir |
| `retorno_dispensado` | ambas | `BOOLEAN` | `true` quando o paciente dispensa ou agenda o retorno sugerido |
| `motivo_cancelamento` | ambas | `TEXT` | Motivo do cancelamento (farmacêutico, sem-contato, expiração) |
| `remarcacoes` | ambas | `INTEGER` | Contador de remarcações já usadas (limite de 2) |
| `remarcacao_pendente` | ambas | `JSONB` | Proposta de nova data feita pelo farmacêutico, aguardando resposta do paciente |
| `encaminhamento_detalhe` | ambas | `TEXT` | Resumo clínico livre, fallback para o PDF de encaminhamento |
| `whatsapp_contato` | ambas | `TEXT` | Telefone informado na triagem para contato do atendimento |
| `modalidade_atend` | ambas | `TEXT` | `'whatsapp'` ou `'meet'` — preferência de atendimento |
| `sem_contato_log` | ambas | `JSONB` | Histórico de tentativas de contato sem sucesso pelo farmacêutico |

Também é raw a tabela `comissoes_individuais` (`farmaceutico_id` PK, `percentual`, `atualizado_em`) — override de comissão por farmacêutico, e o campo `dados_saude` (`JSONB`) em `PacienteProfile`.

> **Importante:** Ao fazer queries raw, o PostgreSQL retorna os aliases em **letras minúsculas** (ex.: `r.data_hora`, `r.has_receita`). O código acessa sempre com `.toLowerCase()` ou alias explícito.

---

### 3.3 Diagrama de entidades

```
User ──────────────────────────────────────────────────────────
 │
 ├─ 1:1 ─ PacienteProfile
 │          └─ (dados pessoais + onboarding)
 │
 ├─ 1:1 ─ PharmacistProfile
 │          └─ (CRF, bio, preço, documentos)
 │
 ├─ 1:1 ─ FarmaceuticoStatus (online/ping)
 │
 ├─ 1:1 ─ Carteira
 │          └─ 1:N ─ TransacaoCarteira
 │
 ├─ 1:N ─ DependentProfile
 │          ├─ 1:N ─ FilaAgendada (como dependent)
 │          └─ 1:N ─ FilaUrgente  (como dependent)
 │
 ├─ 1:N ─ FilaAgendada (como paciente ou farmacêutico)
 │          ├─ campos raw: triagem, observacoes, receita, receita_pdf_url, motivo, finalizacao
 │          └─ 1:1 ─ Avaliacao
 │
 ├─ 1:N ─ FilaUrgente (como paciente ou farmacêutico)
 │          ├─ campos raw: triagem, observacoes, receita, receita_pdf_url, motivo, finalizacao
 │          └─ 1:1 ─ Avaliacao
 │
 ├─ 1:N ─ Availability (slots de agenda)
 ├─ 1:N ─ WeeklySchedule (grade semanal)
 ├─ 1:N ─ BloqueioAgenda (bloqueios de agenda)
 ├─ 1:N ─ Pagamento (legado)
 ├─ 1:N ─ Notificacao
 ├─ 1:N ─ VerificationToken (confirmação de e-mail, §5.8)
 └─ 1:N ─ ConsentRecord

Tabelas independentes:
  SystemConfig       (chave-valor global)
  SistemaHorario     (grade de horário de funcionamento)
  PartnerPharmacy ── 1:N ── AffiliateClick
```

---

### 3.4 Migrations

| Arquivo | Conteúdo |
|---------|----------|
| `20260618000000_init` | Schema inicial completo |
| `20260618010000_add_calendar_url` | Adiciona `calendarEmbedUrl` em PharmacistProfile |
| `20260617190549_adicionar_disponibilidade` | Modelo Availability, WeeklySchedule |
| `20260703100418_avaliacao_fila_extrato_carteira` | Avaliacao, Carteira, TransacaoCarteira, FilaAgendada, FilaUrgente |
| `20260703101602_onboarding_notificacoes` | Onboarding flags, Notificacao |
| `20260703200000_parceiros_afiliados` | PartnerPharmacy, AffiliateClick |
| `20260703220000_consent_record` | ConsentRecord |
| `20260703230000_whatsapp_remarcacao_retorno` | Campos de remarcação e retorno sugerido |
| `20260706172558_remove_legacy_agendamento_flow` | Remove `Appointment`, enum `AppointmentStatus` e `PharmacistProfile.calendarEmbedUrl` — o fluxo de agendamento com pagamento Stripe-like e Google Meet foi descontinuado. `Availability`/`WeeklySchedule` seguem em uso pela agenda própria do farmacêutico (bloqueios, geração de slots) |
| `20260715180000_baseline` | Squash do histórico de migrations acima num único baseline (schema completo até essa data) |
| `20260716033645_password_reset` | Modelo `PasswordReset` e `User.passwordChangedAt` (alterar/recuperar senha) |
| `20260716121847_confirmacao_email` | Modelo `VerificationToken` e `User.emailVerified`, com backfill (`emailVerified = createdAt` para contas já existentes) |

Scripts manuais em `backend/scripts/` adicionam as colunas raw (`triagem`, `observacoes`, `receita`, `receita_pdf_url`, `motivo`, `finalizacao`) com `ALTER TABLE … ADD COLUMN IF NOT EXISTS`.

---

## 4. Frontend

### 4.1 Estrutura de rotas

> Grafo completo de navegação (rotas, guardas, abas, modais e fluxos):
> [`docs/NAVEGACAO.md`](./NAVEGACAO.md).

```
/                      LandingPage           (pública)
/entrar                LoginPage             (pública)
/redefinir-senha       RedefinirSenhaPage    (pública, ?token=...)
/confirmar-email       ConfirmarEmailPage    (pública, ?token=..., §5.8)
/convite/:token        InviteRegistro        (pública, SEM Layout)
/ajuda/notificacoes    AjudaNotificacoesPage (pública)
/documentacao          DocumentacaoPage      (pública)
/selecionar-perfil     SelecionarPerfilPage  (pós-login, múltiplos ambientes)
/dashboard             DashboardPage         (autenticada)
*                      → redirect para /
```

Não há componente `PrivateRoute`: cada página aplica sua própria guarda com
`<Navigate replace>` (tabela completa em `NAVEGACAO.md` §3).
Abas e modais **não têm URL** — não existe deep link para aba nem para modal.

`DashboardPage` renderiza condicionalmente:
- `PatientDashboard` quando `activeEnv === 'patient'`
- `PharmacistDashboard` quando `activeEnv === 'pharmacist'`
- `AdminPanel` quando `activeEnv === 'admin'`

---

### 4.2 AuthContext

`src/context/AuthContext.jsx` gerencia todo o estado de sessão:

```
localStorage:
  @Telefarmacia:token   →  JWT string
  @Telefarmacia:user    →  JSON do objeto user
  @Telefarmacia:env     →  'patient' | 'pharmacist' | 'admin'
```

**Propriedades expostas:**

| Prop | Tipo | Descrição |
|------|------|-----------|
| `user` | `Object \| null` | Dados do usuário autenticado |
| `token` | `String \| null` | JWT atual |
| `activeEnv` | `String \| null` | Ambiente ativo |
| `needsEnvSelection` | `Boolean` | Exibe seletor de ambiente |
| `availableEnvs` | `String[]` | Ambientes disponíveis para o usuário |

**Fluxo de login:**
1. `login(token, userData)` é chamado após resposta da API
2. Se usuário tem apenas um ambiente (paciente puro): entra direto em `patient`
3. Se usuário tem múltiplos ambientes: exibe `SelecionarPerfilPage`
4. Preferência de ambiente é persistida no localStorage para próximas sessões

---

### 4.3 Componentes principais

#### PatientDashboard
Dashboard central do paciente. **Três gates substituem a tela inteira** antes da home
(ordem importa): onboarding pendente → `OnboardingSlider`; sem `pacienteProfile` →
`PatientProfileForm` (bloqueio LGPD); recarga aberta → `CheckoutPix`.

Home renderiza:
- `CarteiraCard` (saldo + recarga) e `AssinaturaBadge`
- `PerfilSelector` (titular / dependentes)
- `ProximaConsultaCard`
- Carrossel "Para você": `AvaliacaoPendenteCard`, `RetornoSugeridoCard`, `DadosSaudeBanner`
- `AgendamentoButtons` (agendar horário / "Quero Passar Agora")
- `MyAppointments` + botão "Meus documentos"
- `LembretesMedicacao`

**Modais abertos a partir do PatientDashboard:**
- `AgendarConsultaModal` → `TriagemForm`
- `MeusDocumentos` — bottom-sheet com filtro por pessoa + busca
- `ReceitaViewer` — visualizador de receita com compartilhamento
- `ConsultaDetalhesPaciente`, `RemarcarModal`, `CadastroDependenteModal`, `DadosSaudeForm`

`ExcluirContaModal` e `AlterarSenhaForm` ficam no `PerfilModal` (Navbar), não aqui.

#### PharmacistDashboard
Dashboard do farmacêutico. Farmacêutico não aprovado vê `DocUploadForm`; aprovado vê a
estação de trabalho (`ResumoDoDia`, `UrgentesPanel`, `UrgentesAceitasPanel`, `FilaPanel`),
todos abrindo `ConsultaModal`.

Abas (7, array `TABS`; default `calendario`):
- **Calendário** (`CalendarioTab` + `WeekCalendar`) — visão semanal das consultas de fila aceitas (agendadas e urgentes) e dos bloqueios de agenda
- **Minha agenda** (`AgendaTab` → `ScheduleManager`) — grade semanal, geração de slots e bloqueios (`BloqueioModal`)
- **Templates** (`TemplatesTab` + `TemplateFormModal`) — modelos reutilizáveis de orientação/receita
- **Consultas** (`MyAppointments`) — histórico com filtros e paginação
- **Ganhos** (`GanhosTab`) — relatório financeiro
- **Avaliações** (`AvaliacoesTab`)
- **Métricas** (`MetricasTab`)

`PharmacistProfileEditor` é renderizado para `activeTab === 'perfil'`, mas `'perfil'` não
existe em `TABS` e nada chama `setActiveTab('perfil')` — **tela inalcançável**
(ver `NAVEGACAO.md` §10.2).

#### TriagemForm
Formulário pré-consulta preenchido pelo paciente antes de ser atendido. Campos:
- Tipo de consulta (`tratamento` | `interpretacao_receita`)
- Motivo principal
- Medicamentos em uso
- Condições de saúde
- Alergias
- Upload de documentos (foto de receita, exames)

#### ConsultaModal
Tela principal do farmacêutico durante o atendimento. Exibe:
- Dados do paciente + triagem
- Formulário de observações e receita
- Botões de ação: iniciar, salvar rascunho, concluir, devolver, sem contato

#### ReceitaViewer
Visualizador de receita/orientações. Funcionalidades:
- Renderiza receita em formato legível
- Download autenticado do PDF
- Compartilhamento via Web Share API (nativo do dispositivo, sem URL pública)

#### MeusDocumentos
Bottom-sheet com todas as receitas e orientações do paciente:
- Filtro por pessoa (titular / dependente específico / todos)
- Busca client-side por nome, farmacêutico, motivo, observações
- Cards clicáveis que abrem o ReceitaViewer

#### TermoConsentimento
Modal de aceite do termo de teleconsulta farmacêutica. Disparado automaticamente no primeiro acesso ao dashboard se o consentimento ainda não foi registrado. Bloqueia o uso até aceite.

#### OnboardingSlider
Wizard de onboarding em 3 etapas disparado para pacientes sem `onboardingConcluido`:
1. Dados pessoais (nome, CPF, data de nascimento, gênero, telefone, endereço)
2. Dados de saúde (condições crônicas, alergias, medicamentos)
3. Aceite de termos + LGPD

---

### 4.4 PWA

Configurado via `vite-plugin-pwa`. Manifesto com:
- `name: "FarmaConsulta"`
- Ícones em 192px e 512px (SVG)
- `display: standalone`
- `theme_color: #1d4ed8`

`PWAReloadPrompt` exibe banner quando há nova versão disponível para instalar.

---

## 5. Fluxos de dados

### 5.1 Autenticação

```
[Frontend]                        [Backend]
   │
   ├─ POST /auth/login             ──►  Verifica bcrypt
   │   { email, password }              emailVerified nulo? → 403 EMAIL_NOT_VERIFIED
   │                                    Gera JWT
   │                               ◄──  { token, user }
   │
   ├─ POST /auth/google            ──►  Verifica id_token (google-auth-library)
   │   { idToken }                      Cria/vincula User
   │                               ◄──  { token, user }
   │
   └─ Todas as demais requisições
       Authorization: Bearer <token>
       authMiddleware → req.user = { id, email, role }
```

---

### 5.2 Consulta agendada

```
Paciente                        Backend                         Farmacêutico
   │                               │                               │
   ├─ GET /disponibilidade         │                               │
   │  (horário global do sistema)  │                               │
   │                            ◄──┘                               │
   │                               │                               │
   ├─ POST /fila/agendar           │                               │
   │  { data_hora, triagem,        │                               │
   │    dependentId?,              │                               │
   │    whatsapp_contato,          │                               │
   │    modalidade_atend }      ──►│ Cria FilaAgendada             │
   │                               │ Debita crédito da Carteira    │
   │                            ◄──┤ { id, status: 'aguardando' }  │
   │                               │                               │
   │  (paciente aguarda...)        │   GET /fila/agendadas ◄───────┤
   │                               │                        ───────►│ Lista aguardando
   │                               │                               │
   │                               │   POST /fila/agendadas/:id/aceitar ◄──
   │                               │   Atualiza status → 'aceito'
   │                               │   Define farmaceuticoId
   │                               │
   │  (recebe notificação)         │                               │
   │                               │                               │
   │  (preenche triagem)           │                               │
   ├─ PATCH /consulta/:id/...      │                               │
   │  (salvarRascunho, etc.)       │                               │
   │                               │                               │
   │                               │   PATCH /consulta/:id/concluir ◄──
   │                               │   Salva observações, receita,
   │                               │   retorno sugerido
   │                               │   Credita farmacêutico
   │                               │
   │  GET /paciente/documentos ───►│                               │
   │                            ◄──┤ UNION ALL de consultas concluídas
```

---

### 5.3 Consulta urgente

```
Paciente                        Backend                         Farmacêutico
   │                               │                               │
   ├─ POST /fila/urgente           │                               │
   │  { tipo, dependentId? }    ──►│ Cria FilaUrgente              │
   │                               │ status: 'aguardando'          │
   │                            ◄──┤ { id }                        │
   │                               │                               │
   │  GET /fila/urgente/ativa   ──►│ Retorna urgente ativa         │
   │  (polling a cada 5s)       ◄──┤ (status + farmacêutico)       │
   │                               │                               │
   │                               │   GET /fila/urgentes ◄────────┤
   │                               │   (farmacêuticos online veem) │
   │                               │                               │
   │                               │   POST /fila/urgente/:id/aceitar ◄──
   │                               │   Atualiza status → 'em_andamento'
   │                               │   Define aceitoEm
   │                               │
   │  (polling detecta aceitação)  │                               │
   │  → navega para triagem        │                               │
```

---

### 5.4 Ciclo de vida de uma consulta (fila)

```
aguardando
    │
    ├─ [farmacêutico aceita]     → em_andamento
    │       │
    │       ├─ [farmacêutico conclui]  → concluido
    │       ├─ [farmacêutico devolve]  → devolvido  (volta para fila)
    │       ├─ [farmacêutico cancela]  → cancelado  (crédito devolvido)
    │       └─ [sem contato marcado]   → sem_contato
    │
    └─ [paciente cancela]        → cancelado  (crédito devolvido)
```

---

### 5.5 Emissão e distribuição de receita

```
[ConsultaModal — farmacêutico]
    │
    ├─ Preenche itens da receita (JSON)
    ├─ POST /consulta/:id/receita/pdf
    │       └─ PDFKit gera PDF em memória
    │       └─ putObject('receitas/receita-<id>.pdf') no storage
    │       └─ Armazena caminho em receita_pdf_url (raw)
    │
[ReceitaViewer — paciente]
    │
    ├─ GET /paciente/consulta/:id/pdf
    │       └─ Verifica ownership (pacienteId ou dependentId)
    │       └─ Lê arquivo do disco
    │       └─ pipeObject(res, key) com Content-Type: application/pdf
    │
    ├─ [Download] → abre PDF no browser
    └─ [Compartilhar]
            └─ fetch blob do PDF
            └─ new File([blob], 'receita.pdf')
            └─ navigator.share({ files: [file] })
               → sistema operacional cuida da distribuição
               → zero URL pública exposta
```

---

### 5.6 Pagamentos e carteira

O sistema usa uma **carteira virtual** simulada (sem gateway real em produção):

```
[CheckoutPix — paciente]
    │
    ├─ POST /pagamentos/pix      → cria Pagamento com status 'Pendente'
    │                              gera QR code mock
    │
    └─ POST /pagamentos/confirmar → status → 'Confirmado'
                                    Credita Carteira
                                    Cria TransacaoCarteira (tipo: 'credito')

[FilaController — ao entrar na fila]
    │
    └─ Verifica saldo suficiente
       Debita Carteira
       Cria TransacaoCarteira (tipo: 'debito')
       Define creditoDebitado na FilaAgendada/FilaUrgente

[ConsultaController — ao cancelar/devolver]
    │
    └─ Credita de volta o valor de creditoDebitado
       Cria TransacaoCarteira (tipo: 'estorno')
```

---

### 5.7 Alterar e recuperar senha

Três fluxos, um endpoint autenticado (`PasswordController.alterarSenha`) e dois públicos (`esqueciSenha`/`redefinirSenha`), sem tabela de sessões — a invalidação de tokens antigos é feita via `User.passwordChangedAt` (ver §2.2).

```
Fluxo 1/3 — Alterar/definir senha (logado)
[Frontend — Segurança]
    │
    └─ POST /conta/alterar-senha { senhaAtual?, novaSenha, confirmarSenha }
           │
           ├─ password existente? → bcrypt.compare(senhaAtual) → 400 se inválida
           ├─ validateNewPassword (min 8, ≠ atual, ≠ e-mail, não óbvia)
           ├─ bcrypt.hash(novaSenha, 12) → User.password
           ├─ User.passwordChangedAt = now()   → invalida tokens com iat anterior
           ├─ log_acoes: PASSWORD_CHANGED | PASSWORD_SET
           ├─ e-mail de notificação (assíncrono, não bloqueia a resposta)
           └─ 200 { user, token }  ← novo JWT, iat ≥ passwordChangedAt, continua válido

Fluxo 2 — Esqueci minha senha (deslogado)
[Frontend — Login → "Esqueci minha senha"]
    │
    └─ POST /auth/esqueci-senha { email }
           │  (rate limit: 3/hora por IP e por e-mail, ver §6.2)
           ├─ e-mail existe? → invalida PasswordReset ativos anteriores
           │                   cria novo { tokenHash: sha256(token), expiresAt: +30min }
           │                   envia e-mail com link ?token=<token em claro>
           └─ 200 { mensagem genérica }  ← sempre, exista ou não o e-mail

[Frontend — /redefinir-senha?token=...]
    │
    └─ POST /auth/redefinir-senha { token, novaSenha, confirmarSenha }
           │
           ├─ sha256(token) → busca PasswordReset (usedAt: null, expiresAt > now)
           ├─ validateNewPassword
           ├─ User.password + passwordChangedAt = now()  → derruba sessões antigas
           ├─ PasswordReset.usedAt = now()  → uso único
           ├─ log_acoes: PASSWORD_RESET
           └─ 200 { mensagem }
```

---

### 5.8 Confirmação de e-mail no cadastro

Detalhes completos em `especificacoes/spec-confirmacao-email.md`. Resumo:

```
Fluxo 1 — Cadastro por credenciais
[Frontend — Login "Criar conta"]
    │
    └─ POST /auth/register { email, password, nome }
           │
           ├─ User.emailVerified = null
           ├─ VerificationToken { tokenHash: sha256(token), expiresAt: User.createdAt + 24h }
           ├─ e-mail de confirmação (assíncrono, não bloqueia a resposta)
           └─ 201 { user, token }  ← token já funciona nas demais rotas; só /auth/login exige confirmação

Fluxo 2 — Confirmar e-mail
[Frontend — /confirmar-email?token=...]
    │
    └─ POST /auth/confirmar-email { token }
           │
           ├─ User já verificado?  → 200 idempotente, sem tocar no token
           ├─ token inexistente/expirado (e ainda não verificado) → 400
           └─ User.emailVerified = now()  → 200

Fluxo 3 — Login bloqueado + reenvio
[Frontend — Login]
    │
    ├─ POST /auth/login { email, password }
    │      └─ emailVerified nulo → 403 { code: 'EMAIL_NOT_VERIFIED' }
    │
    └─ POST /auth/reenviar-confirmacao { email }
           │  (rate limit: 1/min e 5/hora por e-mail, ver §6.2)
           ├─ apaga VerificationToken anteriores do usuário
           ├─ cria novo { expiresAt: User.createdAt + 24h }  ← não estende o prazo de exclusão
           └─ 200 { mensagem genérica }  ← sempre, exista ou não a conta

Fluxo 4 — Exclusão automática (cron, de hora em hora)
  emailVerified: null AND password IS NOT NULL AND googleId IS NULL AND createdAt < now()-24h
  AND sem Pagamento/FilaAgendada/FilaUrgente (paciente ou farmacêutico)
  → User.delete() (cascade em VerificationToken e demais relações filhas)
  → logger estruturado: cadastro-nao-confirmado-excluido | cadastro-nao-confirmado-com-movimento
```

Login Google nunca passa pelo bloqueio do Fluxo 3 (contas sem `password` caem no branch de credenciais inválidas antes da checagem de `emailVerified`) e sempre marca `emailVerified` na hora — inclusive vinculando a uma conta pré-existente criada por credenciais e ainda não confirmada com o mesmo e-mail.

---

## 6. Modelo de segurança

### 6.1 Isolamento de dados entre usuários

**Paciente → Paciente**

Todas as queries de paciente incluem `pacienteId: req.user.id` na cláusula WHERE. Para dependentes:

```js
// Aceita se é o titular OU se o dependente pertence ao titular
const dep = await prisma.dependentProfile.findFirst({
  where: { id: dependentId, ownerId: req.user.id }
});
if (!dep) return res.status(403).json({ error: 'Acesso negado.' });
```

**Farmacêutico → Farmacêutico**

Endpoints que retornam dados completos de consulta verificam `farmaceuticoId`:

```js
if (consulta.farmaceuticoId && consulta.farmaceuticoId !== req.user.id) {
  return res.status(403).json({ error: 'Acesso negado.' });
}
```

Isso impede que um farmacêutico acesse a triagem (dados de saúde) ou receita de consultas de outro farmacêutico via manipulação de ID na URL.

**Download de PDF**

`getReceitaPdfPaciente` verifica que `pacienteId === req.user.id` OU que o `dependentId` da consulta pertence ao titular antes de `res.sendFile`.

---

### 6.2 Rate limiting

| Grupo | Limite | Janela |
|-------|--------|--------|
| `/api/auth/*` | 20 req/IP | 15 min |
| `/api/auth/esqueci-senha` | 3 req/IP **e** 3 req/e-mail (camadas independentes, a mais restritiva vale) | 1 hora |
| `/api/auth/reenviar-confirmacao` | 1 req/e-mail **e** 5 req/e-mail (camadas independentes em série) | 1 min **e** 1 hora |
| Demais | Sem limite (implícito) | — |

Acima do limite de `/esqueci-senha` ou `/reenviar-confirmacao`, a resposta continua `200` com a mesma mensagem genérica do fluxo normal — o rate limit nunca é revelado ao cliente (`handler` customizado em `src/middlewares/passwordResetLimiter.js`/`emailConfirmationLimiter.js`, ver §5.7/§5.8).

---

### 6.3 LGPD

**Art. 7º — Base legal:** Consentimento registrado em `ConsentRecord` com timestamp e IP.

**Art. 18 — Direitos do titular:**

| Direito | Implementação |
|---------|--------------|
| Acesso | `GET /lgpd/exportar` — JSON com todos os dados do usuário |
| Portabilidade | Mesmo endpoint, formato JSON estruturado |
| Eliminação | `POST /lgpd/excluir-conta` — soft-delete com pseudonimização |

A exclusão de conta:
1. Invalida o token do usuário (remoção do JWT via expiração curta não é possível sem blacklist — a implementação atual faz logout imediato no frontend)
2. Pseudonimiza nome e e-mail
3. Remove dados sensíveis (`cpf`, `telefone`, dados de saúde)
4. Preserva registros financeiros para obrigações legais (art. 16 LGPD)

**Trilha de auditoria de senha:** toda troca/reset/definição de senha grava um evento em `log_acoes` (`usuario_id`, `role`, `ip`, timestamp) com `acao` igual a `PASSWORD_CHANGED` (Fluxo 1), `PASSWORD_RESET` (Fluxo 2) ou `PASSWORD_SET` (Fluxo 3 — primeira senha de uma conta só-Google). Ver `PasswordController.js` e §5.7.

**Exclusão automática de cadastros não confirmados:** diferente da eliminação sob pedido (`POST /lgpd/excluir-conta`, que pseudonimiza e preserva registros financeiros), o job de §5.8 faz `DELETE` físico — a conta nunca teve atividade real (é bloqueada por não ter confirmado o e-mail em 24h) e a proteção contra apagar quem já tem pagamento/consulta associado é uma checagem no próprio job, não pseudonimização. Cada exclusão é registrada via `logger.info('cadastro-nao-confirmado-excluido', { userId })` (`backend/src/utils/logger.js`, JSON estruturado) para a mesma trilha de auditoria.

---

### 6.4 Hardening (cabeçalhos, erros, logs)

- **Cabeçalhos HTTP**: `helmet` ativo em `src/app.js`. CSP desligada (a API só responde JSON, nunca HTML) e `Cross-Origin-Resource-Policy: cross-origin` — necessário porque `/uploads` é consumido via `<img>`/`<a>` a partir do domínio do frontend, uma origem diferente da do backend. Os bytes vêm do S3 pelo backend (o bucket é privado, sem URL pública), não do disco.
- **Monitoramento de erros**: `@sentry/node` (backend, `src/monitoring/instrument.js`) e `@sentry/react` (frontend, `src/monitoring/sentry.js`), ambos só inicializados se `SENTRY_DSN`/`VITE_SENTRY_DSN` estiverem configurados — sem a variável, é um no-op completo. O backend captura qualquer erro encaminhado via `next(err)` (`Sentry.setupExpressErrorHandler`); o frontend usa `AppErrorBoundary` (`Sentry.ErrorBoundary`) envolvendo toda a árvore de componentes, com uma tela de fallback em vez de página em branco.
- **Logs estruturados**: `backend/src/utils/logger.js` — JSON por linha, níveis `info`/`warn`/`error`, com uma trava de redação recursiva (`redact()`) que nunca deixa passar `senha`/`password`/`token`/`dados_saude`/`dadosSaude`/`Authorization` em nenhum nível de aninhamento. Um middleware em `src/app.js` gera um `X-Request-Id` curto por requisição (propagado no header de resposta) e loga método/path/status/duração ao final de cada requisição (desligado em `NODE_ENV=test`); o handler de erro final do Express usa o mesmo logger, incluindo o request id, o que permite correlacionar um erro relatado por um usuário com a linha de log correspondente. Esse padrão (logger + redação) é o recomendado para novos pontos de log — não houve migração retroativa de todo `console.*` já existente no repo.

---

## 7. Variáveis de ambiente

Ver também `backend/.env.example` e `frontend/.env.example` (arquivos versionados, sem valores reais, prontos para copiar como `.env`).

### Backend (`backend/.env`)

| Variável | Obrigatória | Descrição |
|----------|-------------|-----------|
| `DATABASE_URL` | Sim | String de conexão PostgreSQL |
| `JWT_SECRET` | Sim | Segredo mínimo 32 chars |
| `NODE_ENV` | Não (`development`) | `development`, `production` ou `test` |
| `PORT` | Não (3000) | Porta do servidor |
| `FRONTEND_URL` | Não | Origens CORS permitidas (separadas por vírgula) |
| `BACKEND_URL` | Não | Usado em links de e-mail/templates que apontam para a própria API |
| `ADMIN_EMAILS` | Para admin | E-mails com acesso ao painel administrativo (separados por vírgula) |
| `GOOGLE_CLIENT_ID` | Para OAuth | ID do app no Google Cloud |
| `SMTP_HOST` | Para e-mail | Host SMTP |
| `SMTP_PORT` | Para e-mail | Porta (padrão 587) |
| `SMTP_USER` | Para e-mail | Login de autenticação SMTP — em alguns provedores (ex.: Brevo) é um usuário técnico, não um e-mail de verdade |
| `SMTP_PASS` | Para e-mail | Senha/chave SMTP |
| `SMTP_FROM_EMAIL` | Opcional | Endereço remetente mostrado ao destinatário (precisa ser verificado no provedor); sem essa variável, cai de volta em `SMTP_USER` |
| `ADMIN_NOTIFICATION_EMAIL` | Para e-mail | Destinatário de alertas (novo cadastro de farmacêutico) |
| `S3_BUCKET` | Sim em produção | Bucket de uploads. Definido → driver S3; vazio → driver de disco (dev/teste) |
| `AWS_REGION` | Com S3 | Região do bucket — `sa-east-1` (dado de saúde, LGPD art. 11) |
| `S3_PREFIX` | Opcional | Prefixo das keys no bucket (default `uploads/`) |
| `S3_ENDPOINT` | Opcional | Endpoint de provedor S3-compatível (Cloudflare R2, Backblaze B2, Supabase Storage, MinIO). Vazio = AWS S3. Com endpoint, usa path-style e não envia header SSE — a criptografia em repouso é configurada no bucket |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | Com S3 | Credencial IAM restrita ao bucket (`PutObject`, `GetObject`, `HeadObject`, `DeleteObject`) |
| `UPLOAD_DIR` | Não (calculado) | Diretório do driver de disco (dev/teste) |
| `VAPID_PUBLIC_KEY` | Para Web Push | Chave pública VAPID (gerar com `npx web-push generate-vapid-keys`) |
| `VAPID_PRIVATE_KEY` | Para Web Push | Chave privada VAPID |
| `VAPID_SUBJECT` | Para Web Push | `mailto:` ou URL de contato exigido pelo protocolo VAPID |
| `PRECO_CONSULTA_PADRAO` | Não | Preço padrão da consulta (reais) |
| `TERMOS_VERSAO` | Não | Versão vigente dos termos de uso/consentimento LGPD |
| `TERMOS_TELEFARMACIA_VERSAO` | Não | Versão vigente dos termos específicos de telefarmácia |
| `SENTRY_DSN` | Não | Monitoramento de erros — sem essa variável, o Sentry não é inicializado (ver §6.4) |

### Frontend (`frontend/.env`)

| Variável | Obrigatória | Descrição |
|----------|-------------|-----------|
| `VITE_API_URL` | Não (`http://localhost:3000`) | URL base da API |
| `VITE_GOOGLE_CLIENT_ID` | Para OAuth | Mesmo `GOOGLE_CLIENT_ID` do backend |
| `VITE_TERMOS_TELEFARMACIA_VERSAO` | Não | Mesmo valor de `TERMOS_TELEFARMACIA_VERSAO` no backend |
| `VITE_SENTRY_DSN` | Não | Monitoramento de erros — sem essa variável, o Sentry não é inicializado (ver §6.4) |

---

## 8. Scripts de manutenção

Localizados em `backend/scripts/`. Todos são módulos ESM executados com `node scripts/<nome>.mjs`.

| Script | Finalidade |
|--------|-----------|
| `migrate-consulta-campos.mjs` | Adiciona colunas raw em FilaAgendada e FilaUrgente |
| `migrate-receita-campos.mjs` | Adiciona `receita` e `receita_pdf_url` |
| `migrate-devolucao-campos.mjs` | Adiciona campos de devolução e remarcação |
| `migrate-log-acoes.mjs` | Cria a tabela raw `log_acoes` (log de ações por consulta — aceite, devolução, sem-contato, expiração etc.) |
| `migrate-user-profile.mjs` | Migração inicial de perfis de usuário |
| `migrate-convite-farmaceutico.mjs` | Cria tabela de convites de cadastro de farmacêutico |
| `migrate-repasse.mjs` | Cria tabelas de repasse financeiro (`Repasse`, `RepasseItem`) |
| `migrate-bloqueio-agenda.mjs` | Cria tabela de bloqueios de agenda do farmacêutico |
| `migrate-disponivel-urgencias.mjs` | Adiciona flag de disponibilidade para urgências no perfil do farmacêutico |
| `migrate-pharmacist-suspended-pix.mjs` | Adiciona campos de suspensão e chave PIX ao perfil do farmacêutico |
| `migrate-encaminhamento-pdf.mjs` | Adiciona campo de PDF de encaminhamento |
| `migrate-template-orientacao.mjs` | Adiciona template de orientação de finalização |
| `migrate-admin-audit-log.mjs` | Cria a tabela `AdminAuditLog` (auditoria de ações administrativas, separada do `log_acoes`) |
| `migrate-fila-agendada-aceito-em.mjs` | Adiciona `aceitoEm` em `FilaAgendada` (tempo de aceite) |
| `migrate-push-subscription.mjs` | Cria a tabela `PushSubscription` (Web Push) |
| `migrate-comissao-percentual.mjs` | Adiciona `comissao_percentual` em `FilaAgendada` e `FilaUrgente` (comissão gravada por consulta) |
| `migrate-lembrete-enviado.mjs` | Adiciona `lembrete_enviado` em `FilaAgendada` (controle do push de lembrete 1h antes) |
| `migrate-triagem-contato-campos.mjs` | Adiciona `triagem`, `whatsapp_contato`, `modalidade_atend`, `sem_contato_log`, `finalizacao` em `FilaAgendada` e `FilaUrgente` |
| `migrate-retorno-sugerido.mjs` | Adiciona `retorno_sugerido` e `retorno_dispensado` em `FilaAgendada` e `FilaUrgente` |
| `migrate-comissoes-individuais.mjs` | Cria a tabela `comissoes_individuais` (override de comissão por farmacêutico — usada por `AdminController`/`RepasseController`/`PharmacistController`/`concluirConsulta`, referenciada em várias queries raw mas sem tabela até esta migration) |
| `migrate-cancelamento-remarcacao-campos.mjs` | Adiciona `motivo_cancelamento`, `remarcacoes`, `remarcacao_pendente`, `encaminhamento_detalhe` em `FilaAgendada` e `FilaUrgente` |
| `migrate-paciente-dados-saude.mjs` | Adiciona `dados_saude` em `PacienteProfile` |
| `auditoria-estados-travados.mjs` | Script de diagnóstico — lista consultas presas em estados inconsistentes |

---

## 9. Testes

Suíte de integração do backend: rotas HTTP reais (via Supertest) contra um banco Postgres de teste real (sem mock do Prisma). Frontend ainda não tem testes automatizados (previsto para depois do redesign).

### 9.1 Rodando localmente

1. Crie o banco de teste (uma vez): `createdb telefarmacia_test` (ou `psql -c "CREATE DATABASE telefarmacia_test"`).
2. Confirme `backend/.env.test` — já vem commitado com valores padrão (`DATABASE_URL` apontando para `telefarmacia_test`, `JWT_SECRET` de teste, `ADMIN_EMAILS` de teste). Não contém segredo real.
3. `cd backend && npm test` — roda a suíte inteira uma vez (`vitest run`).
4. `npm run test:watch` — modo watch para desenvolvimento.
5. `npm run test:coverage` — gera relatório de cobertura (`text` + `html` em `backend/coverage/`).

### 9.2 Proteção contra rodar no banco errado

`tests/_guard.js` verifica se `DATABASE_URL` contém a substring `"test"` — se não contiver, a suíte aborta imediatamente com erro explícito, antes de tocar em qualquer tabela. A checagem roda duas vezes: uma no `globalSetup` (antes de aplicar o schema) e outra em `tests/setup.js` (por arquivo de teste).

### 9.3 Setup do banco de teste

`tests/globalSetup.js` roda uma vez por execução da suíte:
1. `npx prisma db push --accept-data-loss` — aplica o schema Prisma no banco de teste.
2. Executa, em sequência, os scripts de `backend/scripts/migrate-*.mjs` que ainda não estão no schema Prisma (ver §3.2 e §3.4) — o banco de teste fica no mesmo estado que dev/produção.

`tests/setup.js` roda antes de cada teste (`beforeEach`, não apenas entre arquivos — isolamento mais forte):
1. `TRUNCATE` de todas as tabelas do schema `public` (`RESTART IDENTITY CASCADE` — não precisa respeitar ordem de FK manualmente).
2. Semeia `SystemConfig` essencial (preço, comissão padrão, tolerâncias) e `SistemaHorario` cobrindo os 7 dias da semana das `00:00` às `23:59` — nenhum teste depende da hora/dia em que a suíte roda.

Os arquivos de teste rodam **sequencialmente** (`fileParallelism: false` em `vitest.config.js`): todos compartilham o mesmo banco Postgres, então paralelismo causaria truncates cruzados entre arquivos.

### 9.4 Ambiente de teste no app

- `NODE_ENV=test` desliga o agendamento dos crons (`initCronJobs()` retorna cedo) — os jobs (`jobExpirarUrgentesAguardando`, `jobExpirarUrgentesAceitas`, `jobAlertarAtendimentosLongos`, `jobExpirarAgendadasOrfas`, `jobLembreteConsulta`) são exportados de `src/cronJobs.js` para invocação direta nos testes, nunca por espera de agendamento real.
- Web Push (`pushService.sendPushToUser`) e e-mail (`emailService`) já são no-ops naturais quando `VAPID_PUBLIC_KEY`/`SMTP_HOST` não estão configurados — `.env.test` deliberadamente não define essas variáveis.

### 9.5 Helpers (`tests/helpers.js`)

Convenção: helpers passam pela API real (registro, login, onboarding, aprovação via rota admin), nunca inserção direta no banco — exceto o próprio Prisma Client usado no setup/truncate. Principais:

| Helper | O que faz |
|---|---|
| `registerPaciente` / `loginPaciente` | Cria/loga paciente, retorna token |
| `registerFarmaceutico` | Registra + completa onboarding como `FARMACEUTICO` (ainda não aprovado) |
| `getAdminToken` | Loga com o e-mail de `ADMIN_EMAILS` do `.env.test` |
| `approveFarmaceutico` / `setFarmaceuticoOnline` | Aprova via rota admin real / liga o toggle de disponibilidade |
| `criarFarmaceuticoAprovado` | Composição: onboarding + aprovado + online + disponível para urgências |
| `creditarCarteira` / `getSaldo` | Crédito de teste (`/api/creditos/adicionar-teste`) / consulta de saldo |
| `bookAgendada` / `bookUrgente`, `acceptAgendada` / `acceptUrgente`, `iniciarConsulta`, `concluirConsulta`, `cancelarAgendada` / `cancelarUrgente` | Primitivas do ciclo de vida da consulta — compostas livremente por cada teste |
| `criarConsultaAgendadaConcluida` | Atalho: agendar → aceitar → iniciar → concluir |

### 9.6 CI

`.github/workflows/tests.yml` roda a suíte em todo push/PR para `main`, com um service container `postgres:16` provisionando `telefarmacia_test`.

---

*Documentação gerada em 2026-07-03. Versão do código: `v0.1-testado-2x2`.*
