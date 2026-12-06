# Handoff do Projeto Hennder CRM

Atualizado em: 02/07/2026

## 1. Visao geral

O Hennder CRM, com o slogan "Inteligencia Comercial e Recompra", e um CRM comercial para uma loja dos segmentos agro e pet shop. O objetivo e usar os dados do ERP para identificar clientes sem compra, oportunidades de recompra, vendas cruzadas e clientes em risco, transformando essas informacoes em tarefas praticas para os vendedores.

O snapshot comercial le agora dados reais do Supabase, alimentados pelo Hennder Sync a partir do PostgreSQL do Uniplus. O CRM nao carrega mais fixture mockada. Tratar exportacoes reais como sensiveis e nao versionar CSV/resultado bruto.

Repositorio: `https://github.com/ueddergomes100-prog/henndercrm`

## 2. Stack atual

- Next.js 15.5.19 com App Router.
- React 19 e TypeScript.
- Tailwind CSS 4.
- Framer Motion.
- Recharts.
- Lucide React.
- Aplicacao visual principal em `src/app/page.tsx`.
- Dominio e regras em `src/domain/crm`.
- Services em `src/services`.
- Contratos Uniplus em `src/integrations/uniplus`.
- Infraestrutura Supabase em `src/infrastructure/supabase`.
- Migrations e seed em `supabase`.
- Estilos globais em `src/app/globals.css`.

IMPORTANTE: antes de escrever codigo de Next.js, seguir o `AGENTS.md`. Ele determina que a documentacao instalada em `node_modules/next/dist/docs/` deve ser consultada porque esta versao pode ter mudancas de API e convencoes.

## 3. Estado atual do frontend

### Login

- Tela visual de login.
- Sessao assinada armazenada em cookie HTTP-only.
- Contas locais de administrador, supervisor e vendedor.
- Administrador e supervisor operam toda a base.
- O vendedor recebe e altera apenas registros atribuidos a sua carteira.
- A migration operacional prepara o vinculo futuro com Supabase Auth.
- Contatos, status de alertas, oportunidades e agenda persistem no Supabase.

### Tema visual

- O cabecalho permite selecionar entre tema claro e dark profundo.
- A preferencia fica salva em `localStorage` e e aplicada antes da interface carregar.
- O tema escuro adapta paineis, formularios, tabelas, badges, navegacao e graficos.

### Dashboard

- KPIs comerciais coloridos.
- Graficos de evolucao de recompra e categorias.
- Ranking de clientes para contato.
- Ranking de vendedores.
- Indicadores calculados pelos services a partir do snapshot demonstrativo anonimizado.
- Previa compacta de clientes sem compra.
- A previa mostra totais por faixa, os tres casos mais urgentes e um botao para abrir a Central de Recuperacao.
- A Dashboard foi propositalmente mantida resumida para nao ficar poluida.

### Clientes

- Tabela de clientes.
- Busca funcional por nome ou cidade.
- Exibe telefone, ultima compra, dias sem compra, ticket e score.
- Filtros funcionais de cidade, vendedor, status e qualidade cadastral.
- Permite abrir o perfil e iniciar contato via WhatsApp.
- Exibe vendedor preferencial, qualidade cadastral e potencial perdido.

### Perfil 360 do cliente

- Dados cadastrais e comerciais.
- Score, ticket, frequencia e dias sem compra.
- Oportunidades sugeridas.
- Alerta manual visual.
- Timeline comercial mockada.
- Historico das tentativas de contato registradas durante a sessao.
- Compras, itens e alertas derivados do snapshot.
- Vendedor preferencial e percentual de relacionamento.
- Qualidade cadastral calculada.
- Tabela de vendas e itens agrupada por venda, incluindo vendas com muitos produtos.

### Central de Recuperacao

- Modulo proprio no menu lateral.
- Lista clientes sem compra ordenados por quantidade de dias.
- Mostra potencial recuperavel, ultima compra e ultimo retorno.
- Possui botoes para WhatsApp, perfil e registro de retorno.
- Exibe indicadores de clientes inativos, casos acima de 90 dias, contatos e retornos agendados.
- Os filtros de faixa da Central de Recuperacao ainda sao apenas visuais.
- Possui historico consolidado de contatos.

### Registro de retorno

O usuario pode registrar:

- Cliente nao quis.
- Pediu contato mais tarde.
- Nao respondeu.
- Demonstrou interesse.
- Numero invalido.

Tambem pode informar:

- Observacao.
- Proxima data de contato.
- Canal e responsavel.

Os registros sao persistidos pelo endpoint `/api/crm/workspace` e sobrevivem ao recarregamento.

### Alertas de recompra

- Lista produto, cliente, vendedor, ultima compra, recorrencia, data recomendada e prioridade.
- Cadastro de alerta manual apenas visual.
- Botao direto para WhatsApp.
- Filtros de hoje, proximos sete dias, atrasados e prioridade funcionam.
- Acoes persistentes permitem marcar como contatado, convertido ou ignorado.

### Carteira do vendedor

- Modulo proprio no menu.
- Exibe clientes preferenciais, clientes em risco, alertas, potencial e conversao.
- Permite alternar entre vendedores e abrir o perfil do cliente.

### Saude da base

- Exibe clientes sem WhatsApp, telefone, cidade ou CPF/CNPJ.
- Mostra score medio e distribuicao por qualidade.
- Lista os cadastros de menor qualidade para correcao.

### Oportunidades

- Sugestoes de venda cruzada por cliente.
- Percentual de confianca mockado.
- Botao de WhatsApp com mensagem contextual contendo produto e sugestoes.
- Criacao, edicao, status, responsavel e exclusao persistentes.

### Agenda

- Visao semanal de ligacoes, visitas, retornos e recompras.
- Criacao, edicao e exclusao de compromissos.
- Persistencia operacional e controle por vendedor.
- Ainda nao existe integracao com calendario externo.

### IA Comercial

- Interface de chat demonstrativa.
- Respostas calculadas localmente a partir do snapshot para risco, potencial, vendedores, produtos e WhatsApp.
- Nao ha integracao com OpenAI ou outro modelo.

### Relatorios

- Indicadores e grafico de barras.
- Dados derivados do snapshot demonstrativo e das regras comerciais.

### Conversas WhatsApp (Etapa 1, 02/11/2026)

- Modulo `Comercial > Conversas WhatsApp`, somente leitura.
- Espelha as conversas do app WhatsApp Business dos celulares da loja via coexistencia da Cloud API: mensagens dos clientes e ecos do que o vendedor envia pelo app.
- Webhook em `/api/crm/whatsapp/webhook`, validado por `WHATSAPP_APP_SECRET`; caixa de entrada em `/api/crm/whatsapp/conversas`.
- Vendedor ve apenas os numeros vinculados a ele; administrador vincula numero a vendedor.
- Testavel sem a Meta com `npm run whatsapp:simular`.
- Pendente: aplicar a migration `202611020001_crm_whatsapp_conversas.sql`, configurar o app na Meta e conectar os numeros. Guia em `docs/WHATSAPP_COEXISTENCIA.md`.

## 4. Integracao atual de WhatsApp

Os botoes usam links `https://wa.me/` com:

- Codigo do Brasil (`55`).
- Telefone normalizado.
- Celular como primeira opcao e campo WhatsApp como fallback.
- Mensagem contextual pre-preenchida.

Isso apenas abre o WhatsApp do usuario. Nao e uma integracao de automacao.

Para automacao futura sera necessario usar oficialmente a WhatsApp Business Platform, via Meta Cloud API ou provedor homologado, com templates, webhooks, consentimento e adequacao a LGPD.

## 5. Integracao planejada com ERP e PostgreSQL

O Supabase PostgreSQL sera alimentado com dados vindos do ERP da loja. A fonte oficial das vendas continuara sendo o ERP.

Fluxo obrigatorio:

```text
ERP PostgreSQL Uniplus (somente leitura)
Hennder Sync local ou VPS Linux
Supabase PostgreSQL (nuvem)
Hennder CRM Web (Hostinger)
```

O CRM Web nunca deve conectar diretamente ao PostgreSQL do Uniplus. O Hennder Sync deve rodar fora da Hostinger: primeiro nesta maquina local com acesso ao PostgreSQL do Uniplus, depois em uma VPS Linux via Docker, rede privada ou tunel/VPN. Ele envia os dados para o Supabase.

Dados minimos esperados:

- Clientes e identificadores unicos.
- Telefones normalizados.
- Produtos e categorias.
- Vendas e itens das vendas.
- Datas e valores.
- Vendedor comercial de cada venda, usando `dav.idrepresentante`.
- Operador de cada venda separado para auditoria, usando `dav.idusuario`.
- Filial ou loja.
- Cancelamentos e devolucoes.

Os dados principais foram removidos de `page.tsx` e agora passam por services. A troca futura deve ocorrer no provider/repository, sem alterar as telas.

As 12 tabelas `crm_*` solicitadas foram criadas em `supabase/migrations/202606110001_crm_schema.sql`, com seed em `supabase/seed.sql`.

## 6. Regra para clientes sem compra

O alerta de cliente sem compra nao deve desaparecer porque houve uma tentativa de contato.

Comportamento esperado:

- Cada tentativa gera um registro em `contact_history`.
- O alerta continua ativo enquanto nao houver nova compra.
- Se o cliente pedir retorno, criar uma proxima acao ou agendamento.
- Quando o ERP importar uma nova compra, o sistema encerra ou marca a oportunidade como recuperada.
- O historico comercial deve permanecer mesmo depois da recuperacao.

## 7. Afinidade entre cliente e vendedor

A loja possui aproximadamente 10 vendedores. Muitos clientes preferem ou compram sempre com determinado vendedor.

Ao importar vendas, importar obrigatoriamente o identificador do vendedor. O CRM deve calcular afinidade entre cliente e vendedor e sugerir quem deve fazer o contato nas telas de Recuperacao, Alertas e Oportunidades.

Nao usar somente a regra rigida de cinco vendas. Sugestao:

- Exigir pelo menos cinco compras validas para gerar uma recomendacao forte.
- Considerar participacao do vendedor nas compras do cliente.
- Dar peso maior para vendas recentes.
- Considerar quantidade de compras, valor vendido e frequencia.
- Ignorar vendas canceladas.
- Tratar devolucoes.
- Permitir atribuicao manual pelo gerente.
- Vendedor fixado manualmente deve prevalecer sobre o calculo.

Exemplo de score:

- 40% quantidade de compras.
- 30% recencia.
- 20% valor vendido.
- 10% frequencia.

Classificacao sugerida:

- Alta afinidade: 70% ou mais.
- Afinidade provavel: 50% a 69%.
- Sem preferencia clara: abaixo de 50%.

Exibicao sugerida:

`Vendedor recomendado: Carlos Mendes - afinidade 82% - 6 das ultimas 8 compras`

## 8. Bot comercial futuro

Fluxo desejado:

1. ERP envia vendas ao PostgreSQL.
2. Regras identificam cliente inativo ou oportunidade.
3. Sistema escolhe o vendedor recomendado.
4. Bot envia mensagem aprovada pelo WhatsApp Business.
5. Webhook recebe a resposta.
6. IA ou regras classificam a resposta.
7. CRM registra o resultado.
8. Sistema agenda retorno, encerra tentativa ou transfere para vendedor.
9. Nova compra no ERP encerra a oportunidade como recuperada.

Implementar em etapas:

1. Automacao simples com templates e respostas controladas.
2. Interpretacao de respostas e atualizacao automatica do CRM.
3. Agente comercial contextual com transferencia para humano.

## 8b. Decisoes recentes (novembro/2026)

- 25/11: identidade visual "Verde Shopping Rural" no estilo desktop-10 aprovado no Hennder ERP (Figtree, menu em cartao flutuante, tokens em `src/app/globals.css`, paleta de graficos validada em `brand-source/paleta-dados.md`, Lotties gerados por `scripts/gerar-lotties.mjs`).
- 25/11: vendedor unico (Daniel Bahia) via `UNIPLUS_SYNC_SINGLE_SELLER_ID` + script SQL. **Substituido em 06/12** (nao usar): cada vendedor mantem a propria carteira abaixo de 90 dias sem compra; clientes com 90+ dias de TODOS os vendedores passam para o Daniel (recuperacao). Implementacao descrita na etapa 2E de `docs/codex/PROMPTS_MIGRACAO_LOCAL.md`.
- 27/11: plano de sair do Supabase e da Hostinger e rodar tudo local: `docs/PLANO_MIGRACAO_LOCAL.md`.

## 9. Proxima ordem recomendada de trabalho

1. Validar o Hennder Sync nesta maquina com acesso ao PostgreSQL do Uniplus e depois migrar a rotina para VPS Linux/Docker.
2. Criar os repositorios PostgreSQL reais para substituir os mocks do Uniplus.
3. Executar sincronizacao incremental e idempotente para o Supabase.
4. Revisar seguranca, logs, retry, dry-run e agendamento do Sync.
5. Implementar o provider de leitura do snapshot no Supabase para o front-end.
6. Substituir definitivamente contas de demonstracao por Supabase Auth real.
7. Tratar devolucoes e regras especificas de status do Uniplus.
8. Conectar WhatsApp Business e webhooks.
9. Adicionar IA externa apenas depois que dados e historicos estiverem confiaveis.

## 10. Cuidados tecnicos

- O worktree ja estava modificado antes deste handoff. Nao reverter arquivos sem analisar.
- Nao assumir que mudancas em `package.json`, lockfile, configuracoes ou layout sao descartaveis.
- A interface ainda esta concentrada em `src/app/page.tsx`, mas tipos, dados e regras ja foram extraidos.
- Separar os componentes visuais de forma incremental, preservando o comportamento aprovado.
- Os numeros atuais sao demonstrativos, embora agora sejam calculados a partir do conjunto mock.
- A fixture mockada foi removida do CRM.
- O agente real fica em `src/hennder-sync`.
- Dados vindos de exportacao real devem ser tratados como sensiveis; nao commitar CSV/resultado bruto.
- Nao usar `dav.id` como numero comercial da venda; usar `dav.codigo`.
- Nao usar `dav.idusuario` como vendedor comercial; usar `dav.idrepresentante`.
- O CSV bruto nao deve ser enviado ao GitHub.
- O importador temporario consolida `uniplus_venda_id` e mantem uma linha por `uniplus_item_id`.
- Datas invalidas viram nulo; a data da venda usa inclusao e alteracao como fallback.
- A persistencia operacional usa diretamente o Supabase.
- O projeto remoto Supabase esta configurado; as credenciais ficam apenas em `.env.local`.
- A chave secreta compartilhada durante a configuracao deve ser rotacionada antes da producao.
- As contas atuais sao demonstrativas e devem migrar para Supabase Auth antes da producao.
- O cadastro de alerta manual continua apenas visual; os status dos alertas calculados ja persistem.
- Antes de continuar, rodar `npm run lint` e `npm run build`.

## 11. Validacao atual

Atualizacao em 10/07/2026:

- Hennder Sync local esta ativo no Agendador do Windows, rodando `npm run sync:uniplus:auto`.
- A tarefa `Hennder CRM Reconcile` roda diariamente as 20:30 com `npm.cmd run sync:uniplus:reconcile`, reprocessando desde 2026-05-01 ate o dia seguinte e limpando vendas obsoletas da janela.
- Conferencia de 22/07/2026: 6.549 vendas validas no Uniplus, 6.549 no Supabase, 0 faltantes, 0 excedentes, 0 divergencias; 6 vendas ignoradas por cliente inativo.
- Ultima sincronizacao do dia concluiu com 25 vendas importadas, 36 itens e 0 vendas ignoradas.
- `/api/crm/sync/logs` retorna status `ok` e consolida um unico log diario por origem.
- `/api/crm/snapshot` le Supabase real e agora inclui `updatedAt` nas vendas para identificar o lote tocado pela ultima sincronizacao.
- A tela **Vendas** foi dividida em **Ultima sincronizacao** e **Todas**. A listagem possui busca por venda/cliente, filtro por status, filtro por data e mostra inicialmente 25 registros, com botao para carregar mais.
- O transformador do Hennder Sync passou a corrigir mojibake comum de UTF-8/latin1 antes de gravar clientes, vendedores, produtos e departamentos no Supabase.
- Foi feito dry-run historico de 2026-05-10 ate 2026-07-11 sem gravar: 5000 linhas lidas, 2664 vendas, 4999 itens validos e 1 venda ignorada por cliente inativo.
- Ainda falta criar usuarios reais, revisar variaveis finais de producao na Hostinger e aplicar a carga historica apenas depois de aprovar o dry-run.

Na ultima alteracao:

- `npm run lint` passou.
- `npm run build` passou.
- Navegacao da Dashboard para a Central de Recuperacao foi validada.
- Registro de retorno foi testado em estado local.
- Links de WhatsApp foram verificados com numeros brasileiros normalizados.
- Contagens de clientes sem compra agora refletem os clientes presentes no mock.
- Registro de retorno agora permite selecionar canal e informar responsavel.
- A interface identifica explicitamente que os dados exibidos sao demonstrativos.
- O `AGENTS.md` agora orienta consultar a documentacao oficial da versao instalada quando `node_modules/next/dist/docs/` nao existir.
- O `README.md` foi atualizado para refletir a estrutura e as limitacoes reais do Hennder CRM.
- Dominio, regras comerciais e services foram criados.
- Contratos e repositorios mockados do Uniplus foram criados.
- `UniplusSyncService` implementa regras de importacao e auditoria de vendas ignoradas.
- O importador temporario gerou 266 vendas, 500 itens, 246 clientes, 9 vendedores e 303 produtos.
- Foram identificadas 114 vendas multi-item, com maximo de 14 itens em uma venda.
- Proteger qualquer exportacao real do Uniplus.
- Migrations e seed Supabase foram criados e aplicados no projeto remoto.
- As 14 tabelas `crm_*` foram verificadas.
- O bootstrap importou 19 vendas, auditou 3 ignoradas e gerou 15 alertas, 4 oportunidades e 5 eventos.
- O CRUD remoto e o isolamento entre administrador e vendedor foram validados.
- A rota `/api/crm/snapshot` le Supabase; as rotas demonstrativas `/api/crm/sync/preview` e `/api/crm/bootstrap` foram removidas.
- Filtros de clientes, alertas, Carteira do Vendedor e Saude da Base foram implementados.
- `npm run lint` e `npm run build` passaram apos essas alteracoes.

## 12. Arquivos principais

- `AGENTS.md`: regras obrigatorias para trabalhar com esta versao do Next.js.
- `src/app/page.tsx`: telas, navegacao e logica local.
- `src/domain/crm`: tipos e regras comerciais puras.
- `src/hennder-sync`: agente real de sincronizacao Uniplus -> Supabase.
- `scripts/hennder-sync-transformer.test.mjs`: testes do transformador do agente.
- `docs/HENNDER_SYNC_VPS.md`: guia operacional do Sync na VPS Linux.
- `src/integrations/uniplus`: contratos de integracao.
- `src/services`: sincronizacao, services e view models.
- `src/infrastructure/supabase`: cliente REST e destino de sincronizacao.
- `supabase/migrations/202606110001_crm_schema.sql`: schema Supabase.
- `supabase/seed.sql`: massa de dados inicial.
- `src/app/globals.css`: tema visual e estilos globais.
- `src/app/layout.tsx`: metadata, fontes e layout raiz.
- `package.json`: dependencias e scripts.
