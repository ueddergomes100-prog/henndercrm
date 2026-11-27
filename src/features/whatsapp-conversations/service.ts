import type {
  WhatsAppConversationFilter,
  WhatsAppInboxResponse,
  WhatsAppMessagesResponse,
  WhatsAppNumber,
} from "./types";

const API_PATH = "/api/crm/whatsapp/conversas";

export type WhatsAppInboxQuery = {
  sellerId?: string;
  filter: WhatsAppConversationFilter;
  search: string;
  page: number;
  pageSize: number;
};

export async function fetchWhatsAppInbox(query: WhatsAppInboxQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({
    filtro: query.filter,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.sellerId) params.set("vendedorId", query.sellerId);
  if (query.search.trim()) params.set("q", query.search.trim());
  return requestJson<WhatsAppInboxResponse>(`${API_PATH}?${params}`, { signal });
}

export async function fetchWhatsAppMessages(conversationId: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ conversaId: conversationId });
  return requestJson<WhatsAppMessagesResponse>(`${API_PATH}?${params}`, { signal });
}

export async function linkWhatsAppNumber(numberId: string, sellerId: string | null) {
  const result = await requestJson<{ ok: true; number: WhatsAppNumber }>(API_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "vincular_numero", numberId, sellerId }),
  });
  return result.number;
}

async function requestJson<T>(input: string, init: RequestInit = {}) {
  const response = await fetch(input, { cache: "no-store", ...init });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? "Não foi possível carregar as conversas.");
  }
  return body;
}
