// Converte o payload do webhook da WhatsApp Cloud API em eventos internos.
// Sem dependencias para rodar direto no `node --test`.

export type WhatsAppMessageDirection = "entrada" | "saida";
export type WhatsAppMessageOrigin = "cliente" | "app" | "api";

export type WhatsAppMediaInfo = {
  id?: string;
  mimeType?: string;
  caption?: string;
  filename?: string;
};

export type WhatsAppMessageEvent = {
  kind: "message";
  phoneNumberId: string;
  displayPhoneNumber: string;
  contactWaId: string;
  contactName?: string;
  waMessageId: string;
  direction: WhatsAppMessageDirection;
  origin: WhatsAppMessageOrigin;
  type: string;
  text?: string;
  preview: string;
  media?: WhatsAppMediaInfo;
  sentAt: string;
};

export type WhatsAppStatusEvent = {
  kind: "status";
  phoneNumberId: string;
  waMessageId: string;
  status: string;
  at: string;
  error?: string;
};

export type WhatsAppWebhookEvent = WhatsAppMessageEvent | WhatsAppStatusEvent;

type JsonRecord = Record<string, unknown>;

const mediaTypes = new Set(["image", "video", "audio", "document", "sticker"]);

export const whatsAppTypeLabels: Record<string, string> = {
  image: "Imagem",
  video: "Vídeo",
  audio: "Áudio",
  document: "Documento",
  sticker: "Figurinha",
  location: "Localização",
  contacts: "Contato compartilhado",
  reaction: "Reação",
  unsupported: "Mensagem não suportada",
};

export function parseWhatsAppWebhook(payload: unknown): WhatsAppWebhookEvent[] {
  if (!isRecord(payload) || payload.object !== "whatsapp_business_account") return [];

  const events: WhatsAppWebhookEvent[] = [];
  for (const entry of asArray(payload.entry)) {
    for (const change of asArray(asRecord(entry).changes)) {
      const { field, value } = asRecord(change);
      const changeValue = asRecord(value);
      const metadata = asRecord(changeValue.metadata);
      const phoneNumberId = asString(metadata.phone_number_id);
      if (!phoneNumberId) continue;
      const displayPhoneNumber = digitsOnly(asString(metadata.display_phone_number));

      if (field === "messages") {
        const contactNames = new Map(
          asArray(changeValue.contacts).map((contact) => {
            const record = asRecord(contact);
            return [asString(record.wa_id), asString(asRecord(record.profile).name)] as const;
          }),
        );

        for (const message of asArray(changeValue.messages)) {
          const record = asRecord(message);
          const contactWaId = digitsOnly(asString(record.from));
          const event = buildMessageEvent(record, {
            phoneNumberId,
            displayPhoneNumber,
            contactWaId,
            contactName: contactNames.get(asString(record.from)) || undefined,
            direction: "entrada",
            origin: "cliente",
          });
          if (event) events.push(event);
        }

        for (const status of asArray(changeValue.statuses)) {
          const record = asRecord(status);
          const waMessageId = asString(record.id);
          const statusValue = asString(record.status);
          if (!waMessageId || !statusValue) continue;
          const firstError = asRecord(asArray(record.errors)[0]);
          events.push({
            kind: "status",
            phoneNumberId,
            waMessageId,
            status: statusValue,
            at: unixToIso(record.timestamp),
            error: asString(firstError.title) || asString(firstError.message) || undefined,
          });
        }
      }

      // Coexistencia: mensagens que o vendedor envia pelo app do celular.
      if (field === "smb_message_echoes") {
        for (const echo of asArray(changeValue.message_echoes)) {
          const record = asRecord(echo);
          const event = buildMessageEvent(record, {
            phoneNumberId,
            displayPhoneNumber,
            contactWaId: digitsOnly(asString(record.to)),
            direction: "saida",
            origin: "app",
          });
          if (event) events.push(event);
        }
      }
    }
  }

  return events;
}

function buildMessageEvent(
  message: JsonRecord,
  context: {
    phoneNumberId: string;
    displayPhoneNumber: string;
    contactWaId: string;
    contactName?: string;
    direction: WhatsAppMessageDirection;
    origin: WhatsAppMessageOrigin;
  },
): WhatsAppMessageEvent | null {
  const waMessageId = asString(message.id);
  if (!waMessageId || !context.contactWaId) return null;

  const type = asString(message.type) || "unknown";
  const text = extractText(message, type);
  const media = mediaTypes.has(type) ? extractMedia(asRecord(message[type])) : undefined;

  return {
    kind: "message",
    ...context,
    waMessageId,
    type,
    text,
    preview: text ?? `[${whatsAppTypeLabels[type] ?? "Mensagem"}]`,
    media,
    sentAt: unixToIso(message.timestamp),
  };
}

function extractText(message: JsonRecord, type: string): string | undefined {
  const content = asRecord(message[type]);
  switch (type) {
    case "text":
      return nonEmpty(asString(content.body));
    case "image":
    case "video":
    case "document":
      return nonEmpty(asString(content.caption));
    case "button":
      return nonEmpty(asString(content.text));
    case "interactive": {
      const reply = asRecord(content.button_reply ?? content.list_reply ?? content.nfm_reply);
      return nonEmpty(asString(reply.title) || asString(reply.body));
    }
    case "reaction":
      return nonEmpty(asString(content.emoji)) ? `Reagiu com ${asString(content.emoji)}` : undefined;
    case "location":
      return nonEmpty([asString(content.name), asString(content.address)].filter(Boolean).join(" - "));
    default:
      return undefined;
  }
}

function extractMedia(content: JsonRecord): WhatsAppMediaInfo {
  return {
    id: asString(content.id) || undefined,
    mimeType: asString(content.mime_type) || undefined,
    caption: asString(content.caption) || undefined,
    filename: asString(content.filename) || undefined,
  };
}

function unixToIso(value: unknown) {
  const seconds = Number.parseInt(asString(value), 10);
  return Number.isFinite(seconds) ? new Date(seconds * 1000).toISOString() : new Date().toISOString();
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

function nonEmpty(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): JsonRecord {
  return isRecord(value) ? value : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}
