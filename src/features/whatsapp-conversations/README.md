# Conversas WhatsApp

Caixa de entrada somente leitura com as conversas dos vendedores, espelhadas do
app WhatsApp Business dos celulares da loja pela coexistência da WhatsApp Cloud
API.

## Estado atual (Etapa 1)

- Recebe mensagens dos clientes (`messages`) e os ecos do que o vendedor envia
  pelo app (`smb_message_echoes`).
- Grava status de entrega e leitura.
- Casa a conversa com o cliente pelo telefone (DDD + 8 últimos dígitos, ignorando
  o 55 e o nono dígito).
- Marca conversas aguardando resposta do vendedor.
- Vendedor vê só as conversas dos números vinculados a ele; administrador e
  supervisor veem todas. Só o administrador vincula número a vendedor.
- Mídias guardam apenas os metadados. O download do arquivo exige o token da
  Meta e fica para a próxima etapa.
- Não envia mensagens.

## Fluxo

```text
App WhatsApp Business (celular da loja)
  -> Meta Cloud API (coexistência)
  -> POST /api/crm/whatsapp/webhook   (valida X-Hub-Signature-256)
  -> crm_whatsapp_registrar_mensagem  (função SQL idempotente por wa_message_id)
  -> GET /api/crm/whatsapp/conversas  (caixa de entrada, com sessão do CRM)
```

## Responsabilidades

- `webhook-parser.ts`: converte o payload da Meta em eventos internos. Sem
  dependências, testado em `scripts/whatsapp-webhook-parser.test.mjs`.
- `webhook-signature.ts`: valida a assinatura HMAC do corpo bruto.
- `types.ts`: DTOs da caixa de entrada.
- `service.ts`: chamadas do navegador para a API.
- `use-whatsapp-conversations.ts`: carga e atualização automática (lista a cada
  20 s, conversa aberta a cada 10 s).
- `whatsapp-conversations-module.tsx`: interface, carregada sob demanda em
  `Comercial > Conversas WhatsApp`.

Banco: `supabase/migrations/202611020001_crm_whatsapp_conversas.sql`.
Operação e configuração da Meta: `docs/WHATSAPP_COEXISTENCIA.md`.
