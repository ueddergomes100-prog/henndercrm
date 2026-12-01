# Prompts para o Codex — migrar o Hennder CRM para o PostgreSQL local da loja

Como usar: abra o Codex **no PC da loja**, dentro da pasta do projeto, e cole um prompt
por vez, na ordem. Cada etapa termina com um relatório e **para**: só cole o próximo
depois de conferir o resultado. O Prompt 0 vai sempre primeiro (é o contexto).

Plano e motivos: `docs/PLANO_MIGRACAO_LOCAL.md`.

---

## Prompt 0 — Contexto e regras (colar primeiro, em toda sessão nova)

```text
Você vai migrar o Hennder CRM (Next.js 15 + React 19, este repositório) do Supabase para um
PostgreSQL local neste PC da loja, e fazer o CRM rodar aqui mesmo. Leia antes:
AGENTS.md, HANDOFF.md, docs/PLANO_MIGRACAO_LOCAL.md, database/README.md, docs/BACKUP_BANCO.md.

Situação atual:
- Banco: Supabase (PostgREST + Supabase Auth). Site: Hostinger (gestao.nexarcompany.com.br).
- Hennder Sync roda NESTE PC (Agendador do Windows): lê o Uniplus (PostgreSQL, somente leitura,
  UNIPLUS_DATABASE_URL) e grava no Supabase.
- Já existe o schema local pronto: database/migrations/0001_schema_inicial.sql,
  `npm run db:migrar`, `npm run db:criar-admin`, hash de senha em src/lib/password-hash.mjs,
  backup em `npm run backup:banco`.

Regras obrigatórias:
1. Responda e escreva commits em português do Brasil.
2. NUNCA imprima, grave em arquivo versionado ou faça commit de senha, chave, token ou URL de
   banco. Segredos ficam só no .env.local (que é ignorado pelo git). Ao mostrar config, mostre
   só o NOME das variáveis.
3. NUNCA apague nem altere dados no Supabase. Ele fica intacto como volta de segurança até o
   dono mandar desligar.
4. Pergunte ao dono ANTES de: instalar programa, criar/alterar tarefa ou serviço do Windows,
   mexer no firewall, mudar DNS, parar o sync atual, apagar qualquer arquivo ou banco.
5. O CRM tem que continuar funcionando com Supabase quando DATABASE_URL NÃO estiver definido
   (é o caminho de volta). O banco local só entra quando DATABASE_URL estiver no .env.local.
6. Mudança de código: branch `migracao-postgres-local`, commits pequenos por assunto, e antes de
   cada commit rodar `npm test`, `npm run lint` e `npm run build` (todos têm que passar).
   Não faça merge no master sem o dono pedir.
7. Design é só visual e já está pronto: não mexa em telas, cores ou textos.
8. Ao terminar cada etapa, entregue um relatório curto: o que fez, o que testou (com números),
   o que ficou pendente, e PARE.
```

---

## Prompt 1 — Diagnóstico do PC (não altera nada)

```text
Etapa 1: diagnóstico. Não altere nada, só leia e relate.

1. Versões: node -v (o projeto pede >=20 <23; se for 24 funciona, só registre), npm -v, git
   status/branch/último commit, e se `git pull` traria commits novos.
2. PostgreSQL: está instalado? Qual versão (psql --version e pasta C:\Program Files\PostgreSQL)?
   O serviço está rodando? pgAdmin instalado?
3. .env.local: liste só os NOMES das variáveis presentes (nunca os valores).
4. Agendador do Windows: liste as tarefas do Hennder (nome, comando, pasta de trabalho,
   horário, último resultado). Confirme se a pasta usada por elas é esta.
5. Hennder Sync: rode `npm run sync:uniplus` (é dry-run, não grava) e relate se conectou no
   Uniplus e quantas vendas leu.
6. Veja se UNIPLUS_SYNC_RECONCILE_FROM está definido no .env.local e qual DATA (só a data).
7. Rede: IP local do PC e se a porta 3000 está livre.
8. Espaço livre em disco.

Relate e PARE.
```

---

## Prompt 2 — Código: camada de banco local, login local e sync gravando no local

```text
Etapa 2: código. Trabalhe na branch `migracao-postgres-local` (criar a partir do master atual).
Objetivo: com DATABASE_URL no .env.local, o CRM inteiro e o Hennder Sync usam o PostgreSQL local;
sem DATABASE_URL, tudo continua como hoje no Supabase.

A) Cliente de banco único
- Hoje todo acesso passa por src/infrastructure/supabase/supabase-rest-client.ts (SupabaseRestClient),
  com os métodos select, selectPage, insert, upsert, update, delete, deleteMany e rpc. Ele é
  instanciado com `new SupabaseRestClient()` em: supabase-crm-notification-repository.ts,
  supabase-crm-snapshot-repository.ts, supabase-crm-sync-repository.ts,
  supabase-crm-whatsapp-repository.ts, supabase-crm-workspace-repository.ts e nas rotas
  src/app/api/crm/catalogo, products e sync/logs.
- Crie a interface CrmDbClient com esses mesmos métodos e assinaturas, uma fábrica
  createCrmDbClient() (Postgres se DATABASE_URL existir, senão SupabaseRestClient) e troque
  todos os `new SupabaseRestClient()` pela fábrica.
- Implemente o PostgresCrmDbClient com `pg` (já é dependência), Pool único reaproveitado
  (guardar em globalThis por causa do hot reload), consultas SEMPRE parametrizadas e nomes de
  tabela/coluna validados por /^[a-z_][a-z0-9_]*$/ e entre aspas.
- Ele precisa entender exatamente o subconjunto PostgREST que o código usa nos parâmetros:
  * select: lista de colunas separadas por vírgula ("*" = todas).
  * filtros por coluna: eq, neq, gt, gte, lt, lte, like, ilike (o * vira %), is.null, is.true,
    is.false, not.<op> (ex.: not.is.null), in.(a,b,"texto com vírgula").
  * and=(...) e or=(...) com condições col.op.valor, podendo aninhar.
  * order: "col.asc", "col.desc", com ".nullsfirst"/".nullslast", várias separadas por vírgula.
  * limit e offset; selectPage devolve { data, total } (total = contagem sem limit/offset).
  * insert/upsert: lista de objetos; colunas = união das chaves (chave ausente = DEFAULT);
    objetos/arrays em colunas jsonb vão com JSON.stringify; upsert = ON CONFLICT (coluna) DO UPDATE
    nas colunas enviadas; devolver as linhas (RETURNING *) quando o original devolvia.
  * update/delete: filtros de igualdade (como o original).
  * rpc(nome, args): `select nome(p_x => $1, ...)`; devolve o valor (null para void).
- O único select com relacionamento é em supabase-crm-whatsapp-repository.ts
  ("cliente:crm_clientes(nome)"). Mais simples: trocar por buscar os nomes dos clientes num segundo
  select com in.(...). Mantenha o mesmo formato de retorno.
- As funções isMissing...SchemaError verificam códigos do PostgREST (PGRST205/42P01): passem a
  reconhecer também o código do pg (err.code 42P01 e 42883).
- Coloque o tradutor de filtros num arquivo .mjs puro (sem "server-only") e crie
  scripts/*.test.mjs cobrindo cada operador, and/or aninhado, order, in com texto entre aspas e
  upsert com chaves diferentes.

B) Login e usuários sem Supabase Auth (só quando DATABASE_URL existir)
- src/lib/crm-auth.ts: login por crm_usuarios (email, ativo=true) conferindo senha_hash com
  verifyPassword de src/lib/password-hash.mjs; gravar ultimo_login_em. loadCrmUserWhatsAppMessage
  também pelo banco local.
- src/app/api/crm/users/route.ts: listar/criar/editar/desativar usando o CrmDbClient; senha nova
  ou trocada vira hashPassword(...) em senha_hash; sem chamadas /auth/v1.
- Crie scripts/db-definir-senha.mjs (npm run db:definir-senha -- --email x) igual ao
  db-criar-admin, mas para qualquer usuário existente, pedindo a senha no terminal.

C) Hennder Sync gravando no banco local
- src/hennder-sync/agent.mjs e catalog-agent.mjs têm uma classe SupabaseTarget que fala com o
  PostgREST via fetch. Crie uma PostgresTarget com os MESMOS métodos e o mesmo comportamento
  (inclusive selectWhereIn, selectProductsForItems e removeStaleSales com o filtro and=(...) de
  data), usando pg com DATABASE_URL, e escolha a classe pela presença de DATABASE_URL.
  O Uniplus continua em UNIPLUS_DATABASE_URL (outra conexão).
- resolveSince("auto") e getActivePlatformSellerUniplusIds também têm que funcionar no local.

D) Validação
- Crie um banco de teste local (henndercrm_teste), rode `npm run db:migrar` nele, carregue
  supabase/seed.sql e teste com DATABASE_URL apontando para ele:
  login com usuário criado por db:criar-admin, Dashboard, Clientes, Alertas, Agenda, Configurações
  (salvar a mensagem do WhatsApp e recarregar), cadastrar usuário, e o sync em dry-run e apply.
- npm test, npm run lint, npm run build passando.
- Commits por assunto na branch, push da branch. Relate e PARE.
```

---

## Prompt 3 — Criar o banco local e copiar os dados do Supabase

```text
Etapa 3: banco local com os dados reais. Antes de começar, confirme com o dono.

1. Se o PostgreSQL não estiver instalado, peça ao dono para instalar o PostgreSQL 18 (com pgAdmin)
   e definir a senha do usuário postgres. Não instale sozinho.
2. Siga database/README.md: criar o role `henndercrm` (senha nova, definida pelo dono), o banco
   `henndercrm` e a extensão pg_trgm. Coloque DATABASE_URL no .env.local apontando para ele.
   Atenção: só depois de testar tudo é que o app passa a usar essa variável em produção; para
   este passo você pode usar a variável só no terminal.
3. `npm run db:migrar` no banco novo.
4. Exportar SÓ OS DADOS do Supabase (esquema public), sem mexer nele:
   pg_dump --data-only --schema=public --format=custom --file=.data\supabase-dados.dump "<URL do Supabase>"
   (a URL é a BACKUP_DATABASE_URL do .env.local; use Session pooler, porta 5432; pg_dump >= 17).
5. Importar no banco local como superusuário postgres (precisa para desativar as FKs durante a carga):
   pg_restore --data-only --disable-triggers --no-owner -d henndercrm .data\supabase-dados.dump
   Depois rode ANALYZE.
6. Conferir: contar as linhas de TODAS as tabelas crm_* no Supabase e no local e mostrar uma tabela
   comparando. Tem que bater 100%. Se não bater, pare e relate.
7. Senhas: as do Supabase Auth não vêm. Rode `npm run db:criar-admin` para o administrador e
   `npm run db:definir-senha` para o Daniel (o dono digita as senhas).
8. Relate (com a tabela de contagens) e PARE. O CRM em produção ainda usa o Supabase.
```

---

## Prompt 4 — Virar o Hennder Sync para o banco local

```text
Etapa 4: sync no banco local. Peça confirmação ao dono antes de parar as tarefas.

1. Desabilite (não apague) as tarefas do Hennder no Agendador, para não haver gravação durante a virada.
2. Repita a cópia da Etapa 3 só se o Supabase recebeu vendas depois dela (compare as contagens de
   crm_vendas); se recebeu, refaça a importação num banco recriado.
3. Com DATABASE_URL no .env.local: `npm run sync:uniplus` (dry-run) e depois `npm run sync:uniplus:apply`.
4. Conferência completa: `npm run sync:uniplus:reconcile` com UNIPLUS_SYNC_RECONCILE_FROM=2026-03-01
   (isso também recupera vendas que a limpeza antiga possa ter apagado). Relate quantas vendas
   foram importadas/apagadas.
5. Vendedor único (pedido do dono): descubra o uniplus_id do Daniel Bahia
   (parte 1 de supabase/scripts/2026-11-25_vendedor_unico_daniel_bahia.sql), coloque
   UNIPLUS_SYNC_SINGLE_SELLER_ID no .env.local, rode o sync de novo e SÓ ENTÃO rode a parte 2 do
   script no banco LOCAL (psql). Mostre a conferência final do script.
6. Reative as tarefas do Agendador com a pasta e os comandos corretos. Confirme o próximo horário.
7. Relate e PARE.
```

---

## Prompt 5 — Rodar o CRM neste PC

```text
Etapa 5: o CRM rodando na loja.

1. .env.local de produção local (só nomes no relatório): DATABASE_URL, CRM_SESSION_SECRET (gerar
   um novo e longo), CRM_COOKIE_SECURE=false enquanto o acesso for por http na rede da loja,
   CRM_PUBLIC_URL=http://<IP-do-PC>:3000, VAPID_* e CRM_NOTIFICATIONS_DISPATCH_SECRET (pode copiar
   da produção atual). NEXT_PUBLIC_SUPABASE_* podem continuar lá (não são usadas com DATABASE_URL).
2. `npm ci` e `npm run build`. Suba com `node server.js` (porta 3000) e teste em http://localhost:3000.
3. Pergunte ao dono e então: liberar a porta 3000 no Firewall do Windows só para rede Privada.
4. Pergunte ao dono e então: fazer o CRM iniciar sozinho com o Windows (tarefa no Agendador
   "ao iniciar o computador", executar mesmo sem usuário logado, reiniciar se falhar).
5. Testar de um celular no Wi-Fi da loja: http://<IP-do-PC>:3000, login do Daniel, Dashboard,
   Clientes, Configurações. Avise que o IP do PC deve ser fixo (reserva DHCP no roteador — o dono faz).
6. Decisão do dono (01/12/2026): por enquanto o CRM é usado SÓ dentro da loja, por
   http://<IP-do-PC>:3000. Sem HTTPS ficam indisponíveis: notificação push no celular, instalar
   como app (PWA) e o webhook das Conversas WhatsApp. Isso é esperado; não tente contornar e não
   faça a Etapa 7. Garanta só que essas telas não quebram (mostram aviso/estado vazio).
7. Relate e PARE.
```

---

## Prompt 6 — Backup diário do banco local

```text
Etapa 6: backup. Siga docs/BACKUP_BANCO.md, mas com BACKUP_DATABASE_URL apontando para o banco
LOCAL (henndercrm). Pasta padrão no OneDrive (assim a cópia sai do PC).
1. `npm run backup:banco` e mostrar o arquivo gerado e o tamanho.
2. Teste de restauração num banco temporário (create extension pg_trgm; pg_restore --no-owner)
   e comparar contagens; depois apagar o banco temporário (perguntar antes).
3. Pergunte ao dono e então agende scripts\backup-banco.cmd todo dia às 01:00.
4. Relate e PARE.
```

---

## Prompt 7 (opcional) — Acesso de fora da loja com HTTPS (Cloudflare Tunnel)

> **Não usar por enquanto.** Em 01/12/2026 o dono decidiu usar o CRM só dentro da loja.
> Este prompt fica guardado para quando ele quiser acesso externo, push ou WhatsApp.

```text
Etapa 7: acesso externo. Só faça se o dono quiser acessar o CRM fora da loja (celular no 4G),
receber notificação push ou ligar o webhook do WhatsApp.

1. Explique ao dono o que é preciso: conta gratuita na Cloudflare e o DNS do domínio
   nexarcompany.com.br apontado para a Cloudflare (hoje está na Hostinger). Ele decide.
2. Com o aval dele: instalar o cloudflared como serviço, criar um túnel para http://localhost:3000
   com o host gestao.nexarcompany.com.br.
3. Ajustar .env.local: CRM_COOKIE_SECURE=true e CRM_PUBLIC_URL=https://gestao.nexarcompany.com.br.
   O src/middleware.ts já redireciona nexarcompany.com.br para gestao.nexarcompany.com.br.
4. Testar no 4G: login, push (Configurações > notificações), e o webhook do WhatsApp conforme
   docs/WHATSAPP_COEXISTENCIA.md (se for usar).
5. Relate e PARE.
```

---

## Prompt 8 — Período paralelo e desligamento (o dono decide a data)

```text
Etapa 8: encerramento. Não desligue nada sozinho.

1. Prepare um checklist para o dono confirmar após 1 a 2 semanas rodando local: vendas do dia
   chegando, backups diários ok (com teste de restauração), usuários entrando, nenhum erro no
   .data\backup.log e nos logs do sync.
2. Antes do desligamento: um último pg_dump completo do Supabase (dados) guardado no OneDrive.
3. Passos para o DONO fazer (você só orienta): cancelar a hospedagem do site na Hostinger
   (MANTER o domínio), e no Supabase rebaixar o plano/pausar o projeto do CRM; apagar o projeto só
   depois de mais um tempo, com o backup final conferido.
4. Atualize HANDOFF.md e docs/PLANO_MIGRACAO_LOCAL.md com o estado final e faça commit.
```
