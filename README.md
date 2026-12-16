# Odonto Clinic

<img width="680" height="180" alt="logos" src="https://github.com/user-attachments/assets/16c529f0-f77d-4f56-bb5e-d26e70b7e048" />

Plataforma SaaS para gerenciamento de clinicas odontologicas. A clinica cadastra horarios de funcionamento e as contas dos seus medicos. Cada medico gerencia a propria agenda e os proprios servicos, e esses servicos são os que o paciente reserva. Os pacientes agendam consultas, acompanham seus atendimentos e gerenciam sua conta.

## Tecnologias

- **Next.js 16** (App Router, Server Components, Server Actions)
- **React 19** com React Hook Form + Zod
- **Prisma 7** com PostgreSQL (Neon)
- **NextAuth v5** (autenticacao de clinicas via Google OAuth e por e-mail e senha)
- **Tailwind CSS 3** + shadcn/ui
- **TanStack React Query** para data fetching client-side
- **Resend** para envio de emails transacionais
- **bcryptjs** para hash de senhas, **zod** para validacao
- **TypeScript**
- **Docker**

## Arquitetura do Sistema 
---

<img width="7812" height="4492" alt="rafael-men-Odonto-Clinic-diagram" src="https://github.com/user-attachments/assets/004f4bc8-94d7-493c-b3e9-d6fb83d1019c" />

---


## Funcionalidades

### Pagina Publica

- Hero com gradiente, esfera com imagem e call-to-action
- Listagem de clinicas em destaque (limite de 5 na home, todas em `/clinicas`)
- Busca e filtros por nome, endereco, periodo (manha/tarde/noite) e disponibilidade
- Status "Aberta" / "Fechada" calculado pelos horarios de funcionamento da clinica no navegador de quem visita
- Skeleton loading durante carregamento

### Sistema de Pacientes

- Cadastro e login com sessao via cookie httpOnly (separado do NextAuth das clinicas)
- Login com Google, com confirmacao de identidade pelo proprio Google
- Validacao de email, senha (min. 6 caracteres, letras + numeros) e telefone com mascara brasileira
- Confirmacao de e-mail obrigatoria para ver as consultas e cancelar. O link expira em 24 horas e pode ser reenviado (ate 3 por hora por e-mail)
- Pagina de consultas com secoes: Proximas, Historico e Canceladas
- Cancelamento de consulta com modal de confirmacao e limite de 30 minutos de antecedencia
- Redefinicao de senha via email com token expiravel (1 hora). Usar o link também confirma o e-mail
- Pre-preenchimento do formulario de agendamento quando logado
- Bloqueio de agendamento quando nao logado (formulario desabilitado + aviso)
- Header exibe nome do paciente quando logado; botao "Acessar Minha Conta" escondido quando logado

### Agendamento

- Selecao de data com react-datepicker (locale pt-BR)
- Reserva feita pelos servicos dos medicos. A pagina publica mostra o nome do medico em cada servico
- Um horario so e oferecido quando todos os slots cobertos pela duracao do servico estao no funcionamento da clinica, na disponibilidade do medico e livres na agenda desse medico
- Clinica com agendamento desativado (`User.status`) nao recebe reservas
- Selecao de forma de pagamento (PIX ou Credito)
- Redirecionamento para pagina de consultas apos agendar
- Email de confirmacao enviado ao paciente com detalhes da consulta

### Emails Transacionais

- Confirmacao de agendamento
- Confirmacao de cancelamento
- Confirmacao de e-mail do paciente
- Link de redefinicao de senha
- Templates HTML com gradientes e layout responsivo. Nomes e textos vindos do usuario sao escapados
- Configuracao via variaveis `RESEND_API_KEY` e `EMAIL_FROM`

### Dashboard da Clinica

- Autenticacao via Google OAuth ou e-mail e senha
- Perfil: nome, endereco, telefone, CPF, foto (upload base64), fuso horario e horarios de funcionamento
- Ao salvar os horarios, a disponibilidade dos medicos fora do novo intervalo e removida. As consultas marcadas nunca sao apagadas. Uma linha de auditoria e gravada por medico afetado
- Medicos (`/dashboard/medicos`): criar conta com nome e matricula. A senha gerada aparece uma unica vez. Regenerar senha encerra as sessoes ativas do medico. Remover o medico cancela as consultas futuras confirmadas e notifica os pacientes por e-mail
- Auditoria (`/dashboard/medicos/auditoria`): registro das acoes dos medicos da clinica
- Servicos: a clinica ve os servicos dos medicos em modo somente leitura (nome, preco, duracao e nome do medico). Ela cria, edita e exclui somente os proprios servicos, sem profissional vinculado
- Agenda: visualizacao por dia com navegacao, mostrando as consultas de cada horario

### Portal do Medico (`/partner`)

- Login com matricula (4 a 20 digitos) e senha gerada pela clinica
- Bloqueio apos falhas repetidas, por matricula e por endereco de origem
- Sessao encerrada apos 8 horas de inatividade
- Disponibilidade: quadro de horarios por data. O medico marca e desmarca horarios do funcionamento da clinica. Datas passadas e horarios com consulta marcada nao podem ser alterados
- Servicos: criar, editar e desativar os proprios servicos. Desativar nao apaga consultas existentes. Com a clinica com agendamento desativado, o medico so pode criar servicos
- Agenda do dia: consultas marcadas para o medico, com navegacao por dia e detalhes do paciente ao clicar
- Cada acao do medico gera um registro de auditoria

### Seguranca

- Limites de tentativas (`RateLimit`) para login de clinica, login de paciente, login do medico, cadastro, redefinicao de senha e reenvio de confirmacao
- Cookies de sessao de pacientes e medicos com `httpOnly`, `sameSite=lax` e `secure` em producao, assinados com HMAC
- Tokens de redefinicao e de confirmacao guardados somente como hash SHA-256
- Cabecalhos HTTP em `next.config.ts`: Content-Security-Policy, HSTS, X-Frame-Options, nosniff, Referrer-Policy e Permissions-Policy
- Protecao de rotas no `src/proxy.ts` para `/dashboard`, `/partner/dashboard` e `/paciente/consultas`

### Rota Secreta

- `/social` redireciona para `/login` (acesso ao dashboard das clinicas sem link visivel na UI)

## Pre-requisitos

- **Node.js 20.9+** (`node -v`)
- **npm** (vem com o Node.js)
- **PostgreSQL**, por exemplo um projeto gratuito no [Neon](https://neon.tech)

## Como Rodar Localmente

Todo o codigo da aplicacao fica na pasta `odonto-clinics/`. Os comandos abaixo devem ser executados dentro dela.

### 1. Entre na pasta da aplicacao

```bash
cd odonto-clinics
```

### 2. Instale as dependencias

```bash
npm install
```

Esse passo tambem gera o cliente do Prisma (`postinstall`).

### 3. Crie o arquivo `.env`

Crie o arquivo `odonto-clinics/.env` com as variaveis abaixo. Os valores de exemplo devem ser substituidos pelos seus.

```env
DATABASE_URL="postgresql://usuario:senha@host:5432/nome_do_banco?sslmode=require"
AUTH_SECRET="gere-com-npx-auth-secret"
AUTH_GOOGLE_ID="seu-client-id.apps.googleusercontent.com"
AUTH_GOOGLE_SECRET="seu-client-secret"
NEXT_PUBLIC_URL="http://localhost:3000"
NEXT_PUBLIC_BASE_URL="http://localhost:3000"
RESEND_API_KEY="re_seu_token"
EMAIL_FROM="onboarding@resend.dev"
```

Para gerar o `AUTH_SECRET`, rode `npx auth secret` dentro de `odonto-clinics/`.

O `.env` contem segredos e ja esta no `.gitignore`. Nao faca commit dele.

### 4. Crie as tabelas no banco

```bash
npx prisma migrate deploy
```

Esse comando aplica todas as migrations de `prisma/migrations` no banco de `DATABASE_URL`, inclusive as mais recentes: contas de medico (`add_doctor_accounts`), limite de tentativas (`add_rate_limit`), login Google do paciente (`patient_google_login`) e confirmacao de e-mail do paciente (`patient_email_verification`).

Use `npx prisma migrate dev` apenas quando estiver criando uma nova migration.

Na migration de confirmacao de e-mail, as contas de paciente criadas com senha ficam sem e-mail confirmado. Elas confirmam pelo link de reenvio na pagina de consultas. As contas criadas pelo Google ja nascem confirmadas.

### 5. Inicie o servidor

```bash
npm run dev
```

Acesse **<http://localhost:3000>**.

### Problemas comuns

- **`AUTH_SECRET nao esta definido`**: falta a variavel no `.env`. Gere com `npx auth secret` e reinicie o servidor.
- **Erro de conexao com o banco**: confira `DATABASE_URL` e o `?sslmode=require` no caso de Neon.
- **`The table ... does not exist`**: rode `npx prisma migrate deploy`.
- **Consultas nao aparecem para o paciente**: o e-mail da conta ainda nao foi confirmado. Use o botao de reenvio na pagina de consultas.
- **Porta 3000 ocupada**: inicie em outra porta com `npm run dev -- -p 3001` e ajuste `NEXT_PUBLIC_URL` e `NEXT_PUBLIC_BASE_URL` para `http://localhost:3001`.

## Variaveis de Ambiente

| Variavel | Para que serve |
| --- | --- |
| `DATABASE_URL` | Connection string do PostgreSQL. |
| `AUTH_SECRET` | Chave do NextAuth e das sessoes de pacientes e de medicos (HMAC). Use uma string aleatoria longa. Sem ela o app nao inicia essas sessoes. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Credenciais do Google OAuth (login de clinicas e de pacientes). |
| `NEXT_PUBLIC_URL` | URL base usada em links de e-mails, no redirect do Google dos pacientes e nas chamadas de API. |
| `NEXT_PUBLIC_BASE_URL` | URL usada para montar o link de agendamento da clinica no dashboard. |
| `RESEND_API_KEY` | Chave do Resend para envio dos e-mails transacionais. |
| `EMAIL_FROM` | Remetente dos e-mails. Para testes: `onboarding@resend.dev`. |

Para o login com Google, adicione `http://localhost:3000/api/paciente/google/callback` em **Authorized redirect URIs** do seu OAuth Client ID.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento. |
| `npm run build` | Build de producao. |
| `npm start` | Roda o build de producao. |
| `npm test` | Testes com Jest. |
| `npx prisma studio` | Interface web para ver os dados do banco. |

## Rotas Principais

| Rota | Quem acessa | O que faz |
| --- | --- | --- |
| `/` e `/clinicas` | Publico | Listagem de clinicas. |
| `/clinica/[id]` | Publico | Agendamento com os servicos dos medicos. |
| `/paciente/login`, `/paciente/consultas` | Paciente | Login, cadastro e consultas. |
| `/paciente/verificar-email` | Paciente (link do e-mail) | Confirma o e-mail. |
| `/paciente/redefinir-senha` | Paciente (link do e-mail) | Define nova senha. |
| `/dashboard` | Clinica | Agenda, perfil, servicos e medicos. |
| `/dashboard/medicos` e `/dashboard/medicos/auditoria` | Clinica | Contas de medico e auditoria. |
| `/partner` e `/partner/dashboard` | Medico | Login e painel do medico. |

## Estrutura do Projeto

```
src/
  app/
    _components/       # Componentes compartilhados (hero, header, footer, clinics, skeleton, badge)
    _data_access/      # Data access layer publica
    api/               # API routes (horarios de agendamento, login e logout do medico, login Google do paciente)
    clinica/[id]/      # Pagina de agendamento por clinica
    clinicas/          # Listagem de todas as clinicas com filtros
    dashboard/         # Dashboard da clinica (perfil, servicos, medicos, agenda)
    partner/           # Portal do medico (login, disponibilidade, servicos, agenda)
    paciente/          # Sistema de pacientes (login, consultas, redefinir senha, verificar e-mail)
    social/            # Rota secreta de acesso ao dashboard
  components/          # UI components (shadcn/ui, toast)
  generated/prisma/    # Prisma client gerado
  lib/                 # Auth, Prisma singleton, e-mail, rate limit, sessoes, regras de horario
    partner/           # Validacao, senha, slots reservaveis, auditoria e cookie do medico
  proxy.ts             # Protecao de rotas e cookie do medico
  providers/           # QueryClient provider
  utils/               # Utilitarios (currency converter, date picker)
prisma/
  schema.prisma        # Schema do banco de dados
  migrations/          # Migracoes SQL
```

## Modelos do Banco

- **User** - Clinicas (autenticacao, perfil, horarios de funcionamento e `status` de agendamento)
- **Patient** - Pacientes (cadastro, login, Google, `emailVerified`)
- **DoctorAccount** - Contas de medico criadas pela clinica (matricula, hash da senha, status, versao da sessao)
- **DoctorAvailability** - Horarios que o medico marcou como disponiveis, por data
- **DoctorAuditLog** - Auditoria das acoes de medicos e da clinica sobre medicos
- **Professional** - Cadastro antigo de profissional da clinica. Nao aparece mais na interface; os dados e vinculos permanecem no banco
- **Service** - Servicos. Um servico de medico tem `doctorAccountId`. Servicos antigos podem ter `professionalId`
- **Appointments** - Agendamentos (paciente, clinica, medico, servico, data, horario, status, pagamento)
- **Reminder** - Lembretes da clinica
- **RateLimit** - Contadores de tentativas
- **PasswordResetToken** e **EmailVerificationToken** - Tokens de redefinicao de senha e de confirmacao de e-mail, guardados como hash

## Limitacoes Conhecidas

- O status de agendamento da clinica (`User.status`) so pode ser alterado diretamente no banco. Nao ha tela para isso, e o perfil nao o altera.
- A agenda do medico carrega todas as consultas dele e filtra o dia no navegador. Com muito historico, o filtro deve passar para o servidor.
- O selo "Aberta/Fechada" usa o relogio do aparelho de quem visita, nao o fuso da clinica.