# Mapa de Navegação — FarmaConsulta

**Auditado em:** 2026-12-01 contra `main`
**Fonte de verdade:** `frontend/src/App.jsx`, `frontend/src/pages/`, `frontend/src/components/`
**Escopo:** rotas, guardas, ambientes, abas, modais e fluxos ponta a ponta do frontend.

> Este documento é gerado por auditoria de repositório (`grep`/`sed`), não por memória.
> Ao alterar rota, aba, modal ou guarda, atualize o grafo correspondente no mesmo commit
> (ver §10, critérios de manutenção).
>
> **Versão navegável:** https://telefarmacia-app.vercel.app/documentacao?secao=navegacao —
> mesmo conteúdo como explorador interativo (domínio → tela → "entram de" / "leva para"),
> alimentado por [`docs/navegacao.graph.json`](./navegacao.graph.json).

---

## Índice

1. [Legenda](#1-legenda)
2. [Grafo de rotas](#2-grafo-de-rotas)
3. [Guardas de navegação](#3-guardas-de-navegação)
4. [Ambiente: Paciente](#4-ambiente-paciente)
5. [Ambiente: Farmacêutico](#5-ambiente-farmacêutico)
6. [Ambiente: Administração](#6-ambiente-administração)
7. [Camada global (Layout / Navbar)](#7-camada-global-layout--navbar)
8. [Fluxos ponta a ponta](#8-fluxos-ponta-a-ponta)
9. [Índice tela → arquivo](#9-índice-tela--arquivo)
10. [Inconsistências encontradas e manutenção](#10-inconsistências-encontradas-e-manutenção)

---

## 1. Legenda

| Forma | Significado |
|---|---|
| `[/rota]` retângulo | Rota real do React Router (`App.jsx`) |
| `(Tela)` arredondado | View renderizada condicionalmente, sem rota própria |
| `{{Guarda}}` losango | Redirecionamento condicional (`<Navigate>`) |
| `[[Aba]]` | Aba dentro de um dashboard (estado local, sem URL) |
| `[(Modal)]` | Modal, bottom-sheet ou painel sobreposto |

**Fato estrutural:** o app tem **8 rotas** e **1 rota única autenticada** (`/dashboard`).
Tudo depois do login é ramificação por `activeEnv` + abas + modais em estado local —
não há URL para aba nem para modal. Isso significa: **não existe deep link para aba, e
refresh sempre volta ao estado inicial do dashboard.**

---

## 2. Grafo de rotas

```mermaid
flowchart TD
    subgraph publico["Público (sem sessão)"]
        LAND["/ — LandingPage"]
        LOGIN["/entrar — LoginPage"]
        REDEF["/redefinir-senha — RedefinirSenhaPage<br/>(?token=)"]
        CONFIRM["/confirmar-email — ConfirmarEmailPage<br/>(?token=)"]
        CONVITE["/convite/:token — InviteRegistro<br/>(sem Layout)"]
        AJUDA["/ajuda/notificacoes — AjudaNotificacoesPage"]
        DOCPUB["/documentacao — DocumentacaoPage"]
    end

    subgraph autenticado["Autenticado"]
        SELPERF["/selecionar-perfil — SelecionarPerfilPage"]
        DASH["/dashboard — DashboardPage"]
    end

    CATCH["* (qualquer outra)"] -->|Navigate replace| LAND

    LAND -->|"Entrar / CTA hero / FAQ / Footer"| LOGIN
    LAND -->|"guarda: activeEnv definido"| DASH
    LAND -->|"guarda: needsEnvSelection"| SELPERF

    LOGIN -->|"login() com 1 ambiente"| DASH
    LOGIN -->|"login() com N ambientes"| SELPERF
    LOGIN -->|"voltar"| LAND

    REDEF -->|"senha redefinida"| LOGIN
    CONFIRM -->|"e-mail confirmado"| LOGIN
    CONVITE -->|"cadastro concluído (2,5s)"| LAND

    SELPERF -->|"escolhe ambiente"| DASH
    SELPERF -->|"guarda: sem user"| LOGIN

    DASH -->|"guarda: sem user"| LOGIN
    DASH -->|"guarda: needsEnvSelection"| SELPERF
    DASH -->|"Navbar: trocar ambiente"| DASH
    DASH -->|"Navbar: sair"| LOGIN

    DOCPUB -->|"link interno"| AJUDA
    DOCPUB -->|"link interno"| DASH
    AJUDA -->|"voltar"| LAND
```

---

## 3. Guardas de navegação

Todas as guardas são `<Navigate replace>` dentro do próprio componente de página —
não existe componente `PrivateRoute`.

| Página | Condição | Destino | Arquivo |
|---|---|---|---|
| `LandingPage` | `activeEnv` definido | `/dashboard` | `pages/LandingPage.jsx` |
| `LandingPage` | `needsEnvSelection` | `/selecionar-perfil` | `pages/LandingPage.jsx` |
| `DashboardPage` | `!user` | `/entrar` | `pages/DashboardPage.jsx` |
| `DashboardPage` | `needsEnvSelection` | `/selecionar-perfil` | `pages/DashboardPage.jsx` |
| `SelecionarPerfilPage` | `!user` | `/entrar` | `pages/SelecionarPerfilPage.jsx` |
| `App` | rota desconhecida | `/` | `App.jsx` |

**Ramificação de ambiente** (`DashboardPage`, `activeEnv` com fallback `'patient'`):

```mermaid
flowchart LR
    DASH["/dashboard"] --> ENV{{"activeEnv"}}
    ENV -->|patient| PD["(PatientDashboard)"]
    ENV -->|pharmacist| FD["(PharmacistDashboard)"]
    ENV -->|admin| AD["(AdminPanel)"]
```

`activeEnv` vem de `AuthContext` e é persistido em `localStorage` sob
`@Telefarmacia:env` — chave **imutável** (Constituição, Princípio II.2).
Admin não é role do schema: é derivado de `ADMIN_EMAILS` no backend
(Princípio V).

---

## 4. Ambiente: Paciente

`PatientDashboard` tem **três gates sequenciais** antes do dashboard real.
Os dois primeiros substituem a tela inteira (`return` antecipado), não são modais:

```mermaid
flowchart TD
    PD["(PatientDashboard)"] --> G1{{"onboardingConcluido === false"}}
    G1 -->|sim| ONB["(OnboardingSlider)<br/>3 etapas: dados, saúde, termos"]
    G1 -->|não| G2{{"tem pacienteProfile?"}}
    G2 -->|não| PPF["(PatientProfileForm)<br/>bloqueio LGPD: complete seu cadastro"]
    G2 -->|sim| G3{{"showWalletTopup?"}}
    G3 -->|sim| PIX["(CheckoutPix)<br/>recarga de créditos — tela cheia com ← Voltar"]
    G3 -->|não| HOME["(Home do paciente)"]

    ONB -->|onConcluido → refreshUser| PD
    PPF -->|onClose → refreshUser| PD
    PIX -->|onSuccess / onCancel| HOME
```

### Home do paciente — blocos e destinos

```mermaid
flowchart TD
    HOME["(Home do paciente)"]

    HOME --> CART["CarteiraCard — saldo"]
    CART -->|"recarregar"| PIX["(CheckoutPix)"]

    HOME --> ASSIN["AssinaturaBadge"]
    HOME --> PSEL["PerfilSelector — titular/dependentes"]
    PSEL --> CADDEP["[(CadastroDependenteModal)]"]

    HOME --> PROX["ProximaConsultaCard"]
    PROX --> DETPAC["[(ConsultaDetalhesPaciente)]"]
    PROX -->|"agendar"| AGMOD["[(AgendarConsultaModal)]"]

    HOME --> PARAVOCE["Carrossel 'Para você'"]
    PARAVOCE --> AVPEND["AvaliacaoPendenteCard"]
    PARAVOCE --> RETCARD["RetornoSugeridoCard"]
    RETCARD -->|"agendar retorno (initialDate)"| AGMOD
    PARAVOCE --> DSBAN["DadosSaudeBanner"]
    DSBAN --> DSFORM["[(DadosSaudeForm)]"]

    HOME --> AGBTN["AgendamentoButtons"]
    AGBTN -->|"Agendar horário"| AGMOD
    AGBTN -->|"Quero Passar Agora"| TERMO{{"termo aceito?"}}
    TERMO -->|não| TCONS["[(TermoConsentimento)]"]
    TCONS -->|aceito| TRIURG["[(TriagemForm — urgente)]"]
    TERMO -->|sim| TRIURG
    TRIURG --> RESULT["PassarAgoraResultPanel<br/>(inline: aguardando / sem crédito / erro)"]
    RESULT -->|"sem crédito"| PIX
    RESULT -->|"agendar horário"| AGMOD

    HOME --> MINHAS["MyAppointments — minhas consultas"]
    MINHAS --> DETPAC
    MINHAS --> RECV["[(ReceitaViewer)]"]
    MINHAS --> REMARC["[(RemarcarModal)]"]
    MINHAS --> CMODAL["[(ConsultaModal)]"]

    HOME -->|"Meus documentos"| MEUSDOC["[(MeusDocumentos)]"]
    MEUSDOC --> RECV
    RECV --> ONDE["OndeComprar<br/>(só se flag ativo)"]
    DETPAC --> RECV
    DETPAC --> ONDE

    HOME --> LEMB["LembretesMedicacao + toggle push"]

    AGMOD --> TRIAGEM["[(TriagemForm — agendado)]"]
    TRIAGEM --> SELDATA["SelecaoDataHorario"]
    TRIAGEM --> RESTRI["ResultadoTriagem<br/>(loading / sucesso / erro)"]
    AGMOD -->|"onAddCredits"| PIX
```

### TriagemForm — passos internos

Formulário multi-passo único, reaproveitado nos dois fluxos (agendado e urgente).
Validação por passo em `validarPasso(step)`:

| Passo | Seção | Componente |
|---|---|---|
| 1 | Identificação e contato | `triagem/IdentificacaoContato.jsx` |
| 1 | Tipo de consulta (`tratamento` \| `interpretacao_receita`) | `triagem/TipoConsulta.jsx` |
| 2 | Sintomas + alerta de emergência | `triagem/SintomasSection.jsx`, `triagem/AlertaEmergencia.jsx` |
| 2 | Histórico de saúde | `triagem/HistoricoSection.jsx` |
| 3 | Receita / anexo | `triagem/ReceitaSection.jsx` |
| 3 | Data e horário (só no fluxo agendado) | `triagem/SelecaoDataHorario.jsx` |
| — | Resultado | `triagem/ResultadoTriagem.jsx` |

---

## 5. Ambiente: Farmacêutico

```mermaid
flowchart TD
    FD["(PharmacistDashboard)"] --> APROV{{"aprovado?"}}
    APROV -->|não| DOCUP["(DocUploadForm)<br/>envio de documentos p/ aprovação"]
    APROV -->|sim| ESTACAO["Estação de trabalho"]

    ESTACAO --> RESUMO["ResumoDoDia"]
    ESTACAO --> URG["UrgentesPanel — fila urgente disponível"]
    ESTACAO --> URGAC["UrgentesAceitasPanel — urgentes aceitas"]
    ESTACAO --> FILA["FilaPanel — agendadas da fila"]

    URG --> CMODAL["[(ConsultaModal)]"]
    URGAC --> CMODAL
    FILA --> CMODAL

    ESTACAO --> TABS["Abas"]
    TABS --> T1["[[Calendário]] — CalendarioTab + WeekCalendar"]
    TABS --> T2["[[Minha agenda]] — AgendaTab + ScheduleManager"]
    TABS --> T3["[[Templates]] — TemplatesTab"]
    TABS --> T4["[[Consultas]] — MyAppointments"]
    TABS --> T5["[[Ganhos]] — GanhosTab"]
    TABS --> T6["[[Avaliações]] — AvaliacoesTab"]
    TABS --> T7["[[Métricas]] — MetricasTab"]

    T1 -->|"clique no evento"| CMODAL
    T2 --> BLOQ["[(BloqueioModal)]"]
    T3 --> TFORM["[(TemplateFormModal)]"]
    T4 --> CMODAL

    ORFA["[[Perfil]] — PharmacistProfileEditor<br/>INALCANÇÁVEL: ver §10.2"]:::orfao
    classDef orfao stroke-dasharray: 5 5
```

### ConsultaModal — tela de atendimento

É a tela mais crítica do produto e está sob guardrail absoluto
(Constituição, Princípio II.1: botão único de WhatsApp e geração de PDF não se alteram).
Composta por seções em `components/consulta/`:

```mermaid
flowchart TD
    CM["[(ConsultaModal)]"] --> H["ConsultaInfoHeader — paciente, tipo, horário"]
    CM --> TRIC["TriagemCollapsible → TriagemDisplay"]
    CM --> MOT["MotivoObservacoesForm"]
    MOT --> TPICK["[(TemplatePicker)]"]
    CM --> REC["ReceitaSection"]
    CM --> ENC["EncaminhamentoSection"]
    CM --> RETF["RetornoSugeridoForm"]
    CM --> HIST["HistoricoSection"]
    HIST --> HDET["[(HistoricoDetalheModal)]"]
    CM --> FIN["FinalizacaoSection"]
    CM --> FOOT["ConsultaFooterActions → AcoesMenu"]
    FOOT --> DEV["DevolverAction"]
    FOOT --> SEMC["SemContatoAction"]
```

**Quem renderiza o `ConsultaModal`** (5 locais — relevante para regressão):
`PharmacistDashboard` (painéis de fila + clique no Calendário, via `onEventClick`),
`MyAppointments` (paciente e farmacêutico), `admin/ConsultasTab`,
`admin/AvaliacoesAdminTab`, `admin/LogsPanel`.

---

## 6. Ambiente: Administração

`AdminPanel` tem **13 abas** (estado local `tab`, default `overview`;
em telas pequenas vira `<select>`).

```mermaid
flowchart LR
    AP["(AdminPanel)"] --> OV["[[Visão geral]] — OverviewTab"]
    AP --> HR["[[Horários]] — HorariosTab"]
    AP --> CS["[[Consultas]] — ConsultasTab"]
    AP --> PH["[[Farmacêuticos]] — PharmacistsTab"]
    AP --> PA["[[Pacientes]] — PatientsTab"]
    AP --> AV["[[Avaliações]] — AvaliacoesAdminTab"]
    AP --> FI["[[Financeiro]] — FinanceiroTab"]
    AP --> RP["[[Repasses]] — RepassesTab"]
    AP --> CV["[[Convites]] — ConvitesTab"]
    AP --> PR["[[Parceiros]] — ParceirosTab"]
    AP --> AM["[[Admins]] — AdminsTab"]
    AP --> LG["[[Logs]] — LogsTabContainer"]
    AP --> DC["[[Doc. técnica]] — DocsTecnicoTab"]

    CS --> CM["[(ConsultaModal)]"]
    AV --> CM
    LG --> LP["LogsPanel / AuditPanel"] --> CM
    PH --> OCO["[(OcorrenciasModal)]"]
    PH --> DVM["[(DocumentoViewerModal)]"]
    PH --> CFM["[(CadastroFarmaceuticoModal)]"]
    PA --> AJC["[(AjusteCarteiraModal)]"]
    PR --> PRM["[(Modal de parceiro)]"]
    AM --> AMM["[(Modal de admin)] + ConfirmPowerAction"]
    OV --> OPC["OperacionalCard / StatCard"]
```

`OverviewTab` e `AdminsTab` usam `ConfirmPowerAction` como confirmação de ação
destrutiva/sensível. `ConsultasTab`, `AvaliacoesAdminTab`, `LogsPanel` e
`AuditPanel` compartilham `Paginacao`.

---

## 7. Camada global (Layout / Navbar)

Presente em **todas** as rotas exceto `/convite/:token` (que é renderizada fora do `Layout`).

```mermaid
flowchart TD
    L["Layout"] --> NAV["Navbar"]
    L --> OUT["Outlet (página atual)"]
    L --> FOOT["Footer"]
    L --> PSW["[(PharmacistSignupWizard)]<br/>aberto por Navbar, Footer ou Outlet context"]

    NAV --> LOGO["Logo → / ou /dashboard conforme sessão"]
    NAV --> INST["Botão instalar PWA (useInstallPrompt)"]
    NAV --> ENVDD["Dropdown de ambiente → setActiveEnv + /dashboard"]
    NAV --> BELL["[(NotifBell)] — paciente e farmacêutico"]
    BELL --> PBH["[(PushBlockedHelp)] → /ajuda/notificacoes"]
    NAV --> PERFIL["[(PerfilModal)]"]
    NAV --> SAIR["Sair → logout → /entrar"]

    PERFIL --> PS1["Dados pessoais / endereço / saúde"]
    PERFIL --> PS2["[(AlterarSenhaForm)]"]
    PERFIL --> PS3["[(TotpSetupForm)] — 2FA opcional"]
    PERFIL --> PS4["[(AssinaturaSection)]"]
    PERFIL --> PS5["[(TermoConsentimento)]"]
    PERFIL --> PS6["[(ExcluirContaModal)]"]

    FOOT --> FL1["/documentacao"]
    FOOT --> FL2["/entrar"]
```

### Login — estados internos

`LoginPage` controla `mode`; `Login.jsx` controla método e sub-telas.
Nenhuma dessas transições muda a URL:

```mermaid
flowchart LR
    LP["/entrar"] --> M{{"authMethod"}}
    M -->|google| G["GoogleLogin"]
    M -->|email| E["EmailForm (login | register)"]
    E --> PEND["[(ConfirmacaoPendenteAviso)]<br/>403 EMAIL_NOT_VERIFIED"]
    E --> ESQ["[(EsqueciSenhaForm)]"]
    G --> TOTP{{"requiresTotp?"}}
    E --> TOTP
    TOTP -->|sim| TV["[(TotpVerifyForm)] — tempToken"]
    TOTP -->|não| OK["login() → /dashboard ou /selecionar-perfil"]
    TV --> OK
    LP --> PSW2["[(PharmacistSignupWizard)]"]
```

---

## 8. Fluxos ponta a ponta

### 8.1 Paciente — "Quero Passar Agora" (fila urgente)

```mermaid
sequenceDiagram
    participant P as Paciente
    participant UI as AgendamentoButtons
    participant API as Backend
    participant F as Farmacêutico

    P->>UI: toca "Quero Passar Agora"
    UI->>API: GET consentimento
    alt termo não aceito
        UI-->>P: TermoConsentimento
        P->>UI: aceita
    end
    UI-->>P: TriagemForm (urgente)
    P->>UI: envia triagem (+ anexo opcional)
    UI->>API: POST atendimento urgente
    alt sem crédito
        API-->>UI: erro de crédito
        UI-->>P: PassarAgoraResultPanel → CheckoutPix
    else nenhum farmacêutico disponível
        API-->>UI: nenhum_disponivel
        UI-->>P: sugere agendar horário
    else aceito na fila
        API-->>UI: aguardando
        UI-->>P: painel "aguardando"
        API->>F: aparece em UrgentesPanel
        F->>F: abre ConsultaModal, atende, conclui
        F->>P: orientação + PDF via WhatsApp
    end
```

### 8.2 Paciente — agendamento com horário

`AgendamentoButtons → AgendarConsultaModal → TriagemForm (3 passos + SelecaoDataHorario)
→ onBooked → MyAppointments atualizado + push solicitado → FilaPanel do farmacêutico`.

Caminho alternativo: `RetornoSugeridoCard → AgendarConsultaModal` com `initialDate`
pré-preenchida; ao concluir, dispara `PATCH /api/consulta/:id/dispensar-retorno`.

### 8.3 Farmacêutico — do cadastro ao atendimento

`PharmacistSignupWizard (Navbar/Footer/Login) → cadastro → /dashboard →
DocUploadForm (se não aprovado) → aprovação pelo admin (PharmacistsTab +
DocumentoViewerModal) → estação de trabalho → AgendaTab/ScheduleManager (slots e
bloqueios) → FilaPanel/UrgentesPanel → ConsultaModal → conclusão (PDF + WhatsApp)`.

---

## 9. Índice tela → arquivo

### Rotas

| Rota | Componente | Arquivo | Acesso |
|---|---|---|---|
| `/` | `LandingPage` | `pages/LandingPage.jsx` | público |
| `/entrar` | `LoginPage` | `pages/LoginPage.jsx` | público |
| `/redefinir-senha` | `RedefinirSenhaPage` | `pages/RedefinirSenhaPage.jsx` | público, `?token=` |
| `/confirmar-email` | `ConfirmarEmailPage` | `pages/ConfirmarEmailPage.jsx` | público, `?token=` |
| `/convite/:token` | `InviteRegistro` | `components/InviteRegistro.jsx` | público, **sem Layout** |
| `/ajuda/notificacoes` | `AjudaNotificacoesPage` | `pages/AjudaNotificacoesPage.jsx` | público |
| `/documentacao` | `DocumentacaoPage` | `pages/DocumentacaoPage.jsx` | público |
| `/selecionar-perfil` | `SelecionarPerfilPage` | `pages/SelecionarPerfilPage.jsx` | autenticado |
| `/dashboard` | `DashboardPage` | `pages/DashboardPage.jsx` | autenticado |
| `*` | `Navigate → /` | `App.jsx` | — |

### Telas sem rota (ambiente paciente)

| Tela | Arquivo | Como se chega |
|---|---|---|
| Home do paciente | `components/PatientDashboard.jsx` | `/dashboard` + `activeEnv=patient` |
| Onboarding | `components/OnboardingSlider.jsx` | gate `onboardingConcluido === false` |
| Cadastro obrigatório | `components/PatientProfileForm.jsx` | gate sem `pacienteProfile` |
| Recarga PIX | `components/CheckoutPix.jsx` | `showWalletTopup` |
| Triagem | `components/TriagemForm.jsx` + `components/triagem/*` | agendamento ou urgente |
| Agendar consulta | `components/patient/AgendarConsultaModal.jsx` | 4 pontos de entrada |
| Meus documentos | `components/MeusDocumentos.jsx` | botão em "Minhas consultas" |
| Visualizar receita | `components/ReceitaViewer.jsx` | MeusDocumentos, MyAppointments, ConsultaDetalhesPaciente |
| Detalhe da consulta | `components/ConsultaDetalhesPaciente.jsx` | MyAppointments, ProximaConsultaCard |
| Remarcar | `components/RemarcarModal.jsx` | MyAppointments |
| Dependentes | `components/patient/CadastroDependenteModal.jsx` | PerfilSelector |
| Dados de saúde | `components/patient/DadosSaudeForm.jsx` | DadosSaudeBanner |
| Onde comprar | `components/OndeComprar.jsx` | ReceitaViewer / ConsultaDetalhesPaciente, atrás de flag |

### Telas sem rota (farmacêutico e admin)

| Tela | Arquivo | Como se chega |
|---|---|---|
| Estação do farmacêutico | `components/PharmacistDashboard.jsx` | `/dashboard` + `activeEnv=pharmacist` |
| Envio de documentos | `components/DocUploadForm.jsx` | farmacêutico não aprovado |
| Atendimento | `components/ConsultaModal.jsx` + `components/consulta/*` | 5 locais de render (§5) |
| Agenda / slots | `components/ScheduleManager.jsx`, `components/pharmacist/AgendaTab.jsx` | aba "Minha agenda" |
| Bloqueio de agenda | `components/BloqueioModal.jsx` | AgendaTab |
| Templates | `components/pharmacist/TemplatesTab.jsx`, `TemplateFormModal.jsx` | aba "Templates" |
| Painel admin | `components/AdminPanel.jsx` + `components/admin/*` | `/dashboard` + `activeEnv=admin` |
| Cadastro de farmacêutico (admin) | `components/admin/CadastroFarmaceuticoModal.jsx` | aba "Farmacêuticos" |
| Ajuste de carteira | `components/admin/AjusteCarteiraModal.jsx` | aba "Pacientes" |

---

## 10. Inconsistências encontradas e manutenção

### 10.1 `navigate('/login')` aponta para rota inexistente

`frontend/src/components/pharmacist/PharmacistSignupWizard.jsx:354` navega para
`/login`. Não existe essa rota — a rota de login é `/entrar`. O usuário cai no
catch-all `*` e é jogado na landing page, perdendo o contexto.

```bash
grep -n "navigate('/login')" frontend/src/components/pharmacist/PharmacistSignupWizard.jsx   # 1 ocorrência
grep -n "path=\"login\"" frontend/src/App.jsx || echo "OK - rota /login nao existe"
```

Correção: trocar por `/entrar`. Item de backlog, fora do escopo deste documento.

### 10.2 `PharmacistProfileEditor` é inalcançável

`PharmacistDashboard.jsx:326` renderiza `PharmacistProfileEditor` quando
`activeTab === 'perfil'`, mas `'perfil'` **não está** no array `TABS` (7 abas) e
nenhum outro ponto do código chama `setActiveTab('perfil')`.
Resultado: tela morta no grafo — o farmacêutico edita perfil apenas pelo
`PerfilModal` da Navbar.

```bash
grep -c "perfil" frontend/src/components/PharmacistDashboard.jsx    # esperado: 1 (só a linha 326)
grep -n "setActiveTab('perfil')" frontend/src/components/PharmacistDashboard.jsx || echo "OK - nunca setado"
```

Decidir: expor a aba ou remover o render morto.

### 10.3 Sem deep link para aba ou modal

Nenhuma aba de dashboard, nenhum modal e nenhum passo de triagem tem
representação na URL. Consequências práticas: não há como mandar link de
"Consultas do admin" para a equipe, o botão "voltar" do Android fecha o app em
vez de fechar o modal, e refresh durante uma triagem perde o preenchimento.
Com equipe entrando no projeto, isso tende a doer. Proposta de backlog em §10.5.

### 10.4 Manutenção deste documento

Toda mudança nos pontos abaixo exige atualizar o grafo correspondente **no mesmo commit**:

| Mudou | Atualize |
|---|---|
| `App.jsx` (rota adicionada/removida) | §2, §3, §9 |
| `<Navigate>` em página | §3 |
| array `TABS` de `AdminPanel` ou `PharmacistDashboard` | §5 ou §6 |
| novo modal/bottom-sheet | §4–§7 e §9 |
| novo ponto de entrada do `ConsultaModal` | §5 (lista de entradas) |
| qualquer um dos itens acima | `docs/navegacao.graph.json` (telas e ligações do explorador) |
| qualquer `.md` de documentação | nada — `node scripts/docs-sync.mjs` republica em /documentacao |

Verificação rápida de drift (as contagens são o gate):

```bash
grep -c "<Route " frontend/src/App.jsx                                  # esperado: 11 (10 rotas + wrapper Layout)
grep -c "{ id: '" frontend/src/components/AdminPanel.jsx                # esperado: 13 abas
grep -c "{ id: '" frontend/src/components/PharmacistDashboard.jsx       # esperado: 7 abas
grep -rc "<ConsultaModal" frontend/src --include=*.jsx | grep -v ":0"   # pontos de entrada do atendimento

# Grafo do explorador: valida arestas, domínios e existência dos arquivos
node scripts/docs-sync.mjs --check
```

### 10.5 Propostas de backlog (não implementadas)

1. **Rotas para abas** — `/dashboard/:env/:aba` com `useSearchParams` ou rotas
   filhas. Habilita deep link, botão voltar coerente e analytics por tela.
2. **Modal com `?modal=`** — modais críticos (triagem, atendimento) refletidos na
   query string, para não perder estado em refresh no mobile.
3. **Teste de fumaça do grafo** — um teste Vitest que renderiza cada rota de
   `App.jsx` e falha se alguma `navigate()` do código aponte para rota inexistente
   (pegaria §10.1 automaticamente).
4. **Geração automática** — hoje `docs/navegacao.graph.json` é curado à mão e o CI só
   valida que cada tela aponta para um arquivo que existe e que toda ligação resolve.
   O passo seguinte é extrair telas e ligações por AST, para o grafo não depender de
   disciplina humana.
