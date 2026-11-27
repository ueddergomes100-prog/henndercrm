# Banco de dados local (PostgreSQL)

Schema do Hennder CRM para rodar em um PostgreSQL próprio, sem Supabase.
Testado no PostgreSQL 18.

## 1. Criar usuário e banco no pgAdmin

No pgAdmin, conectado ao servidor como `postgres`, abra **Query Tool** no banco
`postgres` e rode (troque a senha):

```sql
create role henndercrm with login password 'TROQUE-ESTA-SENHA';
create database henndercrm owner henndercrm encoding 'UTF8';
```

Depois, conectado ao banco **henndercrm** (ainda como `postgres`), habilite a
extensão de busca usada pelo catálogo:

```sql
create extension if not exists pg_trgm;
```

## 2. Configurar o `.env.local`

```env
DATABASE_URL=postgres://henndercrm:TROQUE-ESTA-SENHA@localhost:5432/henndercrm
```

Se a senha tiver caracteres como `@`, `:` ou `/`, codifique-os na URL
(`@` vira `%40`).

## 3. Criar as tabelas

```bash
npm run db:migrar
```

Aplica os arquivos de `database/migrations` em ordem e registra cada um na
tabela `crm_migracoes`. Rodar de novo é seguro: só aplica o que falta. Para só
conferir:

```bash
npm run db:migrar -- --status
```

## 4. Criar o primeiro administrador

```bash
npm run db:criar-admin -- --email voce@loja.com.br --nome "Seu Nome"
```

A senha é pedida no terminal e gravada como hash scrypt em
`crm_usuarios.senha_hash`. Rodar de novo com o mesmo email redefine a senha.

## O que muda em relação ao Supabase

- Sem o esquema `auth`, sem RLS e sem os papéis `anon`/`authenticated`. O
  controle de acesso por perfil continua na aplicação, que usa um único usuário
  do banco (`henndercrm`).
- O login passa a ser local: a senha fica em `crm_usuarios.senha_hash`.
  `auth_user_id` foi mantido só para importar dados do Supabase.
- Mudanças futuras de schema entram como novos arquivos numerados em
  `database/migrations` (por exemplo `0002_...sql`). A pasta `supabase/` fica só
  como histórico até a migração terminar.
