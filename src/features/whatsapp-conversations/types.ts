import type { WhatsAppMediaInfo, WhatsAppMessageDirection, WhatsAppMessageOrigin } from "./webhook-parser";

export type WhatsAppNumber = {
  id: string;
  phoneNumberId: string;
  number: string;
  displayName?: string;
  sellerId?: string;
  active: boolean;
  lastEventAt?: string;
};

export type WhatsAppConversation = {
  id: string;
  numberId: string;
  contactWaId: string;
  contactName?: string;
  customerId?: string;
  sellerId?: string;
  lastMessageAt?: string;
  lastDirection?: WhatsAppMessageDirection;
  lastPreview?: string;
  waitingSince?: string;
  messageCount: number;
};

export type WhatsAppMessage = {
  id: string;
  waMessageId: string;
  direction: WhatsAppMessageDirection;
  origin: WhatsAppMessageOrigin;
  type: string;
  text?: string;
  media?: WhatsAppMediaInfo;
  status?: string;
  error?: string;
  sentAt: string;
};

export type WhatsAppConversationFilter = "todas" | "aguardando";

export type WhatsAppInboxResponse = {
  conversations: WhatsAppConversation[];
  numbers: WhatsAppNumber[];
  total: number;
  waitingTotal: number;
  page: number;
  pageSize: number;
  schemaReady: boolean;
};

export type WhatsAppMessagesResponse = {
  conversation: WhatsAppConversation;
  messages: WhatsAppMessage[];
};
