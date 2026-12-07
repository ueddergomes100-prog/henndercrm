import "server-only";

import type {
  WhatsAppConversation,
  WhatsAppConversationFilter,
  WhatsAppMessage,
  WhatsAppNumber,
} from "@/features/whatsapp-conversations/types";
import type { WhatsAppWebhookEvent } from "@/features/whatsapp-conversations/webhook-parser";
import { createCrmDbClient } from "@/infrastructure/crm-db-client";

type NumberRow = {
  id: string;
  phone_number_id: string;
  numero: string;
  nome_exibicao: string | null;
  vendedor_id: string | null;
  ativo: boolean;
  ultimo_evento_em: string | null;
};

type ConversationRow = {
  id: string;
  numero_id: string;
  contato_wa_id: string;
  contato_nome: string | null;
  cliente_id: string | null;
  vendedor_id: string | null;
  ultima_mensagem_em: string | null;
  ultima_direcao: WhatsAppConversation["lastDirection"] | null;
  ultima_previa: string | null;
  aguardando_desde: string | null;
  total_mensagens: number;
  cliente?: { nome: string } | null;
};

type MessageRow = {
  id: string;
  wa_message_id: string;
  direcao: WhatsAppMessage["direction"];
  origem: WhatsAppMessage["origin"];
  tipo: string;
  texto: string | null;
  midia: WhatsAppMessage["media"] | null;
  status: string | null;
  erro: string | null;
  enviada_em: string;
};

export type WhatsAppConversationQuery = {
  sellerId?: string;
  customerId?: string;
  filter: WhatsAppConversationFilter;
  search: string;
  page: number;
  pageSize: number;
};

const numberColumns = "id,phone_number_id,numero,nome_exibicao,vendedor_id,ativo,ultimo_evento_em";
const conversationColumns = [
  "id",
  "numero_id",
  "contato_wa_id",
  "contato_nome",
  "cliente_id",
  "vendedor_id",
  "ultima_mensagem_em",
  "ultima_direcao",
  "ultima_previa",
  "aguardando_desde",
  "total_mensagens",
].join(",");
const MESSAGE_HISTORY_LIMIT = 300;

export class SupabaseCrmWhatsAppRepository {
  constructor(private readonly client = createCrmDbClient()) {}

  // Sequencial para que mensagem e status do mesmo lote cheguem na ordem enviada.
  async recordEvents(events: WhatsAppWebhookEvent[]) {
    let messages = 0;
    let statuses = 0;
    for (const event of events) {
      if (event.kind === "message") {
        await this.client.rpc("crm_whatsapp_registrar_mensagem", { p_evento: event });
        messages += 1;
      } else {
        await this.client.rpc("crm_whatsapp_atualizar_status", {
          p_wa_message_id: event.waMessageId,
          p_status: event.status,
          p_status_em: event.at,
          p_erro: event.error ?? null,
        });
        statuses += 1;
      }
    }
    return { messages, statuses };
  }

  async listConversations(query: WhatsAppConversationQuery) {
    const filters: Record<string, string | number> = {
      select: conversationColumns,
      order: query.filter === "aguardando"
        ? "aguardando_desde.asc"
        : "ultima_mensagem_em.desc.nullslast",
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    };
    if (query.sellerId) filters.vendedor_id = `eq.${query.sellerId}`;
    if (query.customerId) filters.cliente_id = `eq.${query.customerId}`;
    if (query.filter === "aguardando") filters.aguardando_desde = "not.is.null";

    const search = sanitizeSearch(query.search);
    if (search) {
      const digits = search.replace(/\D/g, "");
      filters.or = `(${[
        `contato_nome.ilike.*${search}*`,
        ...(digits.length >= 4 ? [`contato_wa_id.like.*${digits}*`] : []),
      ].join(",")})`;
    }

    const result = await this.client.selectPage<ConversationRow>("crm_whatsapp_conversas", filters);
    return { conversations: (await this.withCustomerNames(result.data)).map(mapConversation), total: result.total };
  }

  private async withCustomerNames(rows: ConversationRow[]) {
    const ids = [...new Set(rows.flatMap((row) => row.cliente_id ? [row.cliente_id] : []))];
    if (!ids.length) return rows;
    const customers = await this.client.select<{ id: string; nome: string }>("crm_clientes", {
      select: "id,nome", id: `in.(${ids.map((id) => JSON.stringify(id)).join(",")})`,
    });
    const names = new Map(customers.map((row) => [row.id, row.nome]));
    return rows.map((row) => ({ ...row, cliente: row.cliente_id && names.has(row.cliente_id) ? { nome: names.get(row.cliente_id)! } : null }));
  }

  async countWaiting(sellerId?: string) {
    const result = await this.client.selectPage<{ id: string }>("crm_whatsapp_conversas", {
      select: "id",
      aguardando_desde: "not.is.null",
      limit: 1,
      ...(sellerId ? { vendedor_id: `eq.${sellerId}` } : {}),
    });
    return result.total;
  }

  async listNumbers(sellerId?: string) {
    const rows = await this.client.select<NumberRow>("crm_whatsapp_numeros", {
      select: numberColumns,
      order: "numero.asc",
      ...(sellerId ? { vendedor_id: `eq.${sellerId}` } : {}),
    });
    return rows.map(mapNumber);
  }

  async getConversation(conversationId: string) {
    const [row] = await this.client.select<ConversationRow>("crm_whatsapp_conversas", {
      select: conversationColumns,
      id: `eq.${conversationId}`,
      limit: 1,
    });
    return row ? mapConversation((await this.withCustomerNames([row]))[0]) : null;
  }

  async listMessages(conversationId: string) {
    const rows = await this.client.select<MessageRow>("crm_whatsapp_mensagens", {
      select: "id,wa_message_id,direcao,origem,tipo,texto,midia,status,erro,enviada_em",
      conversa_id: `eq.${conversationId}`,
      order: "enviada_em.desc",
      limit: MESSAGE_HISTORY_LIMIT,
    });
    return rows.map(mapMessage).reverse();
  }

  // As conversas seguem o dono do numero.
  async linkNumberToSeller(numberId: string, sellerId: string | null) {
    const [updated] = await this.client.update<NumberRow>(
      "crm_whatsapp_numeros",
      { id: numberId },
      { vendedor_id: sellerId },
    );
    if (!updated) return null;
    await this.client.update("crm_whatsapp_conversas", { numero_id: numberId }, { vendedor_id: sellerId });
    return mapNumber(updated);
  }
}

export function isMissingWhatsAppSchemaError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    (message.includes("crm_whatsapp_") && (message.includes("PGRST205") || message.includes("PGRST202"))) ||
    message.includes("42P01") || message.includes("42883") || (typeof error === "object" && error !== null && "code" in error && ["42P01", "42883"].includes(String(error.code)))
  );
}

function sanitizeSearch(value: string) {
  // Remove caracteres com significado na sintaxe de filtros do PostgREST.
  return value.replace(/[,()*\\:"]/g, " ").trim().slice(0, 60);
}

function mapNumber(row: NumberRow): WhatsAppNumber {
  return {
    id: row.id,
    phoneNumberId: row.phone_number_id,
    number: row.numero,
    displayName: row.nome_exibicao ?? undefined,
    sellerId: row.vendedor_id ?? undefined,
    active: row.ativo,
    lastEventAt: row.ultimo_evento_em ?? undefined,
  };
}

function mapConversation(row: ConversationRow): WhatsAppConversation {
  return {
    id: row.id,
    numberId: row.numero_id,
    contactWaId: row.contato_wa_id,
    contactName: row.cliente?.nome ?? row.contato_nome ?? undefined,
    customerId: row.cliente_id ?? undefined,
    sellerId: row.vendedor_id ?? undefined,
    lastMessageAt: row.ultima_mensagem_em ?? undefined,
    lastDirection: row.ultima_direcao ?? undefined,
    lastPreview: row.ultima_previa ?? undefined,
    waitingSince: row.aguardando_desde ?? undefined,
    messageCount: row.total_mensagens,
  };
}

function mapMessage(row: MessageRow): WhatsAppMessage {
  return {
    id: row.id,
    waMessageId: row.wa_message_id,
    direction: row.direcao,
    origin: row.origem,
    type: row.tipo,
    text: row.texto ?? undefined,
    media: row.midia ?? undefined,
    status: row.status ?? undefined,
    error: row.erro ?? undefined,
    sentAt: row.enviada_em,
  };
}
