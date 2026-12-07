# Migração local — andamento em 07/12/2026

## Etapa 1 — concluída

- Master atualizada para `84eef7b`; roteiro e decisões dos 90 dias conferidos.
- Node 24.14.1, npm 11.11.0, PostgreSQL 18.3 e pgAdmin instalados; serviço ativo.
- IP observado: 192.168.0.183; porta 3000 livre; disco C com cerca de 104 GB livres.
- Duas tarefas existentes usam esta pasta: Sync a cada 5 minutos e Reconcile às 20:30.
- Diretórios locais anteriores preservados: docs/__pycache__, docs/gif-frames, docs/rendered.

## Etapa 2 — código e validação local concluídos

- Branch `migracao-postgres-local`, sem merge na master.
- Interface/fábrica de banco: PostgreSQL com DATABASE_URL; Supabase sem ela.
- SQL parametrizado, identificadores validados, filtros aninhados, paginação, JSON,
  conflitos simples/compostos e RPC. Pool reaproveitado; datas e bigint compatíveis.
- Login, cadastro, edição, desativação e redefinição de senha locais; entrada de senha oculta.
- Sync de vendas e catálogo com destino local. No local, ignora vendedor único e
  remapeamentos legados e mantém o vendedor real do Uniplus.
- Regra compartilhada entre servidor e tela: 89 dias permanece com o vendedor,
  90 dias transfere para recuperação; nova compra devolve à carteira normal.
- Agenda, oportunidades, contatos e notificações acompanham a carteira. Autoria
  dos contatos e vendedores das vendas são preservados; supervisor vê toda a base.
- Corrigidos na validação: virada antecipada do dia em UTC, identificação do vendedor
  na tela e coluna `inativo` do catálogo do Uniplus armazenada como smallint.

### Evidências

- `npm test`: 62 testes aprovados, zero falhas.
- `npm run lint` e `npm run build`: aprovados; build com 17 páginas geradas.
- Banco `henndercrm_teste`: schema aplicado e seed carregado, 22 tabelas CRM.
- Login pelo administrador criado com db:criar-admin; cadastro/edição/senha/desativação
  pela API local; teste de acesso negado a usuários sem permissão.
- Dashboard, Clientes, Alertas, Agenda e Configurações renderizados no navegador.
  Mensagem do WhatsApp salva pela interface e preservada após recarregar.
- Dois perfis controlados de vendedor: cliente com 89 dias visível na carteira comum;
  cliente com 90 dias na recuperação, junto com cliente próprio de 20 dias.
- APIs verificadas para agenda e oportunidade transferidas: edição permitida para
  recuperação e negada para o vendedor original. Contato com autoria original preservada.
- Notificação de cliente de 90 dias destinada à recuperação, sem destinatário vendedor original.
- Nova compra testada: cliente e atividades retornam à carteira normal.
- Sync histórico limitado: 100 linhas lidas, 50 vendas e 100 itens gravados exclusivamente
  no banco de teste. `since auto` e filtro de vendedores consultaram o banco local.
- Catálogo: 15.391 produtos extraídos e gravados exclusivamente no banco de teste.
- Caminho de volta ao Supabase verificado com dry-run: somente leituras, zero linhas do dia.
- Servidor e proxy temporários de testes encerrados; banco de teste preservado.

## Próximo passo — etapa 3

Roteiro interativo preparado em `scripts/db-migracao-etapa3.mjs`, comando
`npm.cmd run db:migracao-etapa3`. A verificação sem alterações está disponível
com `-- --verificar` e passou. O ensaio de pg_dump com fotografia consistente
do banco de teste gerou arquivo de 794.710 bytes aceito por pg_restore.

O roteiro mantém a origem em transação somente leitura, não substitui banco/role
existentes, restaura em uma transação e compara contagens da mesma fotografia.
Só depois solicita as senhas locais dos usuários ativos. A senha de postgres
fica em memória; as conexões permitidas ficam exclusivamente no .env.local.

A consulta somente leitura ao catálogo REST do Supabase identificou 17 tabelas CRM
disponíveis. O schema local tem também as tabelas novas de catálogo e WhatsApp,
além do controle de migrações; serão reportadas separadamente na conferência.

A cópia dos dados reais ainda não foi executada. Não foi definida DATABASE_URL no
ambiente de produção, nem alterados firewall ou tarefas do Windows. Nenhuma gravação
no Supabase foi executada pelo agente. Segredos permanecem fora do Git.

Para a etapa 3 são necessárias a autenticação administrativa no PostgreSQL local,
a senha escolhida pelo dono para o role henndercrm e a conexão do Supabase Session
pooler (BACKUP_DATABASE_URL). As senhas dos usuários ativos serão digitadas pelo dono
em terminal com entrada oculta após a importação. Não enviar credenciais pelo chat.

Etapas 4, 5 e 6 aguardam a conclusão da etapa 3. Etapas 7 e 8 fora do escopo.
