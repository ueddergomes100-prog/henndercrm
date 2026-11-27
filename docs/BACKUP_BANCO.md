# Backup diário do banco

O plano gratuito do Supabase não tem backup automático. Esta rotina faz uma cópia
completa das tabelas do CRM todo dia e guarda os últimos 30 dias. Serve também para
o PostgreSQL local, quando o CRM sair do Supabase.

Instalar no **PC da loja** (o que roda o Hennder Sync e fica ligado).

## 1. Ter o `pg_dump` (uma vez)

Precisa ser da versão 17 ou mais nova (o Supabase do CRM é PostgreSQL 17).
Se o PC não tem PostgreSQL, instale pelo instalador oficial do PostgreSQL 18 para
Windows marcando só **Command Line Tools**. O script acha o `pg_dump.exe` sozinho em
`C:\Program Files\PostgreSQL\<versão>\bin`; se estiver em outro lugar, defina
`PG_DUMP_PATH`.

## 2. Configurar o `.env.local` do PC da loja

No Supabase do CRM: **Connect → Session pooler** e copie a URI (porta 5432),
trocando `[YOUR-PASSWORD]` pela senha do banco.

```env
BACKUP_DATABASE_URL=postgresql://postgres.xxxx:SENHA@aws-0-us-east-1.pooler.supabase.com:5432/postgres
BACKUP_DIR=
BACKUP_KEEP_DAYS=30
```

`BACKUP_DIR` vazio = pasta `OneDrive\Backups Hennder CRM` (assim a cópia também sai do PC).
Nunca colocar essa senha no GitHub nem em conversa.

## 3. Testar

```bash
npm run backup:banco
```

Deve aparecer `Backup ok: ...henndercrm-AAAA-MM-DD.dump (x MB ...)`.

## 4. Agendar todo dia à 01:00

No Prompt de Comando, trocando o caminho pela pasta do projeto naquele PC:

```bat
schtasks /Create /TN "Hennder CRM Backup" /SC DAILY /ST 01:00 /TR "\"C:\CAMINHO\Hennder CRM\scripts\backup-banco.cmd\"" /F
```

O resultado de cada noite fica em `.data\backup.log`.

## Restaurar

Num banco vazio:

```sql
create extension if not exists pg_trgm;
```

```bash
pg_restore --no-owner -d <banco> henndercrm-AAAA-MM-DD.dump
```

O aviso `schema "public" already exists` pode ser ignorado. As senhas do Supabase
Auth não entram no backup: depois de restaurar, cada usuário recebe senha nova.
