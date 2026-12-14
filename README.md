# Odonto Clinic

<img width="680" height="180" alt="logos" src="https://github.com/user-attachments/assets/16c529f0-f77d-4f56-bb5e-d26e70b7e048" />

Plataforma SaaS para gerenciamento de clinicas odontologicas. Permite que clinicas cadastrem seus serviços, profissionais e horarios, enquanto pacientes agendam consultas, acompanham seus atendimentos e gerenciam sua conta.

## Tecnologias

- **Next.js 16** (App Router, Server Components, Server Actions)
- **React 19** com React Hook Form + Zod
- **Prisma 7** com PostgreSQL (Neon)
- **NextAuth v5** (autenticacao de clinicas via Google OAuth)
- **Tailwind CSS 3** + shadcn/ui
- **TanStack React Query** para data fetching client-side
- **Resend** para envio de emails transacionais
- **TypeScript**

## Arquitetura do Sistema 
---

[![Architecture diagram of rafael-men/odonto-clinic](https://gitdiagram.com/rafael-men/odonto-clinic/diagram.png)](https://gitdiagram.com/rafael-men/odonto-clinic?utm_source=readme&utm_medium=picture)

---


## Funcionalidades

### Pagina Publica

- Hero com gradiente, esfera com imagem e call-to-action
- Listagem de clinicas em destaque (limite de 5 na home, todas em `/clinicas`)
- Busca e filtros por nome, endereco, periodo (manha/tarde/noite) e disponibilidade
- Status "Aberta" / "Fechada" calculado automaticamente pelos horarios de funcionamento
- Skeleton loading durante carregamento

### Sistema de Pacientes

- Cadastro e login com sessao via cookie httpOnly (separado do NextAuth das clinicas)
- Validacao de email, senha (min. 6 caracteres, letras + numeros) e telefone com mascara brasileira
- Pagina de consultas com secoes: Proximas, Historico e Canceladas
- Cancelamento de consulta com modal de confirmacao e limite de 30 minutos de antecedencia
- Redefinicao de senha via email com token expiravel (1 hora)
- Pre-preenchimento do formulario de agendamento quando logado
- Bloqueio de agendamento quando nao logado (formulario desabilitado + aviso)
- Header exibe nome do paciente quando logado; botao "Acessar Minha Conta" escondido quando logado

### Agendamento

- Selecao de data com react-datepicker (locale pt-BR)
- Horarios disponiveis calculados em tempo real (exclui ocupados, passados e cancelados)
- Deteccao de conflito de horarios com base na duracao do servico
- Selecao de forma de pagamento (PIX ou Credito)
- Redirecionamento para pagina de consultas apos agendar
- Email de confirmacao enviado ao paciente com detalhes da consulta

### Emails Transacionais

- Confirmacao de agendamento
- Confirmacao de cancelamento
- Link de redefinicao de senha
- Templates HTML com gradientes e layout responsivo
- Configuracao via variaveis `RESEND_API_KEY` e `EMAIL_FROM`

### Dashboard da Clinica

- Autenticacao via Google OAuth
- Perfil: nome, endereco, CNPJ, telefone, foto (upload base64), fuso horario, horarios de funcionamento
- Profissionais: CRUD com nome, CRM, telefone, WhatsApp (com mascara), foto
- Servicos: CRUD com nome, preco, duracao, status e profissional associado
- Agenda: visualizacao estilo Google Calendar com navegacao por dia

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

Esse comando aplica as migrations de `prisma/migrations` no banco de `DATABASE_URL`. Use `npx prisma migrate dev` apenas quando estiver criando uma nova migration.

### 5. Inicie o servidor

```bash
npm run dev
```

Acesse **<http://localhost:3000>**.

### Problemas comuns

- **`AUTH_SECRET nao esta definido`**: falta a variavel no `.env`. Gere com `npx auth secret` e reinicie o `npm run dev`.
- **Erro de conexao com o banco**: confira `DATABASE_URL` e o `?sslmode=require` no caso de Neon.
- **`The table ... does not exist`**: rode `npx prisma migrate deploy`.
- **Porta 3000 ocupada**: rode `npm run dev -- -p 3001` e ajuste `NEXT_PUBLIC_URL` e `NEXT_PUBLIC_BASE_URL` para `http://localhost:3001`.

## Variaveis de Ambiente

| Variavel | Para que serve |
| --- | --- |
| `DATABASE_URL` | Connection string do PostgreSQL. |
| `AUTH_SECRET` | Chave do NextAuth e da sessao de pacientes. Use uma string aleatoria longa. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Credenciais do Google OAuth (login de clinicas e pacientes). |
| `NEXT_PUBLIC_URL` | URL base usada em links de e-mails e chamadas de API. |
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

## Estrutura do Projeto

```
src/
  app/
    _components/       # Componentes compartilhados (hero, header, footer, clinics, skeleton, badge)
    _data_access/      # Data access layer publica
    api/               # API routes (horarios de agendamento)
    clinica/[id]/      # Pagina de agendamento por clinica
    clinicas/          # Listagem de todas as clinicas com filtros
    dashboard/         # Dashboard da clinica (perfil, servicos, profissionais, agenda)
    paciente/          # Sistema de pacientes (login, consultas, redefinir senha)
    social/            # Rota secreta de acesso ao dashboard
  components/          # UI components (shadcn/ui, toast)
  generated/prisma/    # Prisma client gerado
  lib/                 # Auth, Prisma singleton, email service, utils
  providers/           # QueryClient provider
  utils/               # Utilitarios (currency converter, date picker)
prisma/
  schema.prisma        # Schema do banco de dados
  migrations/          # Migracoes SQL
```

## Modelos do Banco

- **User** - Clinicas (autenticacao, perfil, horarios)
- **Patient** - Pacientes (cadastro, login, sessao)
- **Professional** - Profissionais da clinica (nome, CRM, contato, foto)
- **Service** - Servicos (nome, preco, duracao, profissional)
- **Appointments** - Agendamentos (paciente, clinica, servico, data, horario, status, pagamento)
- **Reminder** - Lembretes da clinica
- **PasswordResetToken** - Tokens de redefinicao de senha
