# Plano: tirar o CRM do Supabase e da Hostinger

Anotado em 27/11/2026 a pedido do dono: o custo de banco de dados na nuvem é
desnecessário para uma ferramenta que pode rodar localmente.

## Situação hoje

- Banco: Supabase (pago).
- Site: Hostinger, domínio `gestao.nexarcompany.com.br`.
- Hennder Sync: PC da loja (lê o Uniplus e grava no Supabase).

## O que já está pronto

- Schema completo para PostgreSQL próprio: `database/migrations/0001_schema_inicial.sql`,
  testado no PostgreSQL 18 (ver `database/README.md`).
- `npm run db:migrar` e `npm run db:criar-admin` (login local com senha em hash).

## Onde rodar: as opções

| | A. Tudo no PC da loja | B. Vercel + banco na nuvem barato | C. Vercel + banco no PC da loja |
|---|---|---|---|
| Custo mensal | Zero (luz do PC) | Vercel Pro ~US$ 20 + banco (Neon/Supabase grátis ou baixo) | Vercel Pro ~US$ 20 |
| Banco | PostgreSQL local (já instalado) | Gerenciado | Local, exposto por túnel |
| Acesso fora da loja | Cloudflare Tunnel (grátis, HTTPS, domínio próprio) | Nativo | Nativo |
| Ponto fraco | PC desligado = CRM fora; backup por nossa conta | Continua pagando banco | Frágil: a Vercel precisa falar com o PC por túnel a cada requisição |

Observações:

- **Vercel Hobby (grátis) não permite uso comercial.** Para o CRM da loja seria o
  plano Pro.
- A Vercel não alcança um banco que só existe no PC da loja. "Vercel + Postgres
  local" (opção C) só funciona com túnel e fica lento e frágil.
- Push no celular e webhook do WhatsApp exigem HTTPS público: na opção A isso vem
  do Cloudflare Tunnel.
- O PC da loja já fica ligado para o Hennder Sync e já acessa o Uniplus: o sync
  passaria a gravar direto no banco local, sem internet no meio.

**Recomendação: opção A** (Next.js + PostgreSQL no PC da loja + Cloudflare Tunnel),
com backup automático diário do banco para fora do PC (OneDrive ou HD externo).

## Passos (quando formos fazer)

1. Trocar a camada de banco do app: `SupabaseRestClient` por cliente `pg`
   (as consultas usam um subconjunto pequeno do PostgREST; as telas não mudam).
2. Login local (`crm_usuarios.senha_hash`) e tela de usuários sem Supabase Auth.
3. Hennder Sync (vendas e catálogo) gravando direto no PostgreSQL local.
4. Script para copiar os dados atuais do Supabase para o banco local
   (senhas não vêm: cada usuário recebe senha nova).
5. Rodar o CRM como serviço do Windows no PC da loja (inicia sozinho).
6. Cloudflare Tunnel com domínio próprio; apontar o domínio para o túnel.
7. Backup diário automático (`pg_dump`) com retenção.
8. Período em paralelo; depois cancelar Supabase e Hostinger.
