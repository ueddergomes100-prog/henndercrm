# WhatsApp: conversas dos vendedores (coexistência)

Guia para colocar a Etapa 1 no ar: o CRM passa a receber uma cópia das conversas
que os vendedores fazem no app WhatsApp Business dos celulares da loja.

> Os detalhes da Meta mudam com frequência. Confira cada passo na documentação
> oficial antes de executar (WhatsApp Business Platform > Coexistence).

## 1. Banco de dados

Aplicar no Supabase a migração
`supabase/migrations/202611020001_crm_whatsapp_conversas.sql`.

Ela cria `crm_whatsapp_numeros`, `crm_whatsapp_conversas`,
`crm_whatsapp_mensagens`, as funções de gravação e as políticas RLS.

## 2. Variáveis de ambiente

No `.env.local` (local) e na Hostinger (produção):

```env
WHATSAPP_WEBHOOK_VERIFY_TOKEN=<texto aleatório longo escolhido por você>
WHATSAPP_APP_SECRET=<App Secret do app na Meta>
```

Para gerar o token:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Sem `WHATSAPP_APP_SECRET` o webhook recusa todos os eventos (503).

## 3. Testar sem a Meta

Com o CRM rodando (`npm run dev`) e a migração aplicada:

```bash
npm run whatsapp:simular
```

O simulador envia duas conversas assinadas como a Meta: uma respondida pelo
vendedor e outra aguardando resposta, além de uma reentrega duplicada que deve
ser ignorada. Para usar o telefone de um cliente real cadastrado:

```bash
npm run whatsapp:simular -- --cliente 5511999999999
```

Os dados simulados ficam no Supabase do `.env.local`. Para apagar:

```sql
delete from crm_whatsapp_numeros where phone_number_id like 'SIMULADO-%';
```

## 4. Configurar a Meta

1. Ter uma conta empresarial na Meta (Meta Business), de preferência verificada.
2. Criar um app do tipo Empresa em developers.facebook.com e adicionar o produto
   WhatsApp.
3. Em WhatsApp > Configuração, cadastrar o webhook:
   - URL: `https://gestao.nexarcompany.com.br/api/crm/whatsapp/webhook`
   - Token de verificação: o mesmo valor de `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
4. Assinar os campos `messages` e `smb_message_echoes`.
5. Conectar cada número da loja pelo fluxo de coexistência (Embedded Signup),
   escolhendo a opção de usar o app WhatsApp Business já existente. Esse fluxo
   pode exigir cadastro como Tech Provider ou um provedor parceiro.
6. No CRM, em `Conversas WhatsApp > Números da loja`, vincular cada número ao
   vendedor. O número aparece ali depois do primeiro evento recebido.

## 5. Cuidados de operação

- Abrir o app WhatsApp Business em cada celular pelo menos a cada 13 dias, senão
  a conexão com a API cai.
- O WhatsApp para Windows não gera eco: mensagens enviadas por ele não aparecem
  no CRM. Responder pelo celular ou pelo WhatsApp Web.
- Os aparelhos vinculados se desconectam na hora de conectar o número e precisam
  ser vinculados de novo.
- Avisar a equipe e os clientes sobre o registro das conversas (LGPD). Usar só
  chips e celulares da loja.

## Próximas etapas

- Baixar e exibir as mídias (exige o token de acesso da Meta).
- Importar o histórico anterior das conversas (campo `history`).
- Indicadores: tempo de resposta por vendedor e conversas paradas.
- Registrar conversas no `crm_historico_contatos` e na timeline do Perfil 360.
- Responder e enviar templates pelo CRM.
