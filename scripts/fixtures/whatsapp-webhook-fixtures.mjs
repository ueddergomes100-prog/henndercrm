// Payloads no formato do webhook da WhatsApp Cloud API (campos `messages` e
// `smb_message_echoes` da coexistencia), usados nos testes e no simulador.

export function webhookEnvelope(field, value, wabaId = "SIMULADO-WABA") {
  return {
    object: "whatsapp_business_account",
    entry: [{ id: wabaId, changes: [{ field, value }] }],
  };
}

function metadata(store) {
  return {
    display_phone_number: store.displayPhoneNumber,
    phone_number_id: store.phoneNumberId,
  };
}

export function incomingTextPayload(store, { from, name, id, text, timestamp }) {
  return webhookEnvelope("messages", {
    messaging_product: "whatsapp",
    metadata: metadata(store),
    contacts: [{ profile: { name }, wa_id: from }],
    messages: [{ from, id, timestamp: String(timestamp), type: "text", text: { body: text } }],
  });
}

export function incomingImagePayload(store, { from, name, id, caption, timestamp }) {
  return webhookEnvelope("messages", {
    messaging_product: "whatsapp",
    metadata: metadata(store),
    contacts: [{ profile: { name }, wa_id: from }],
    messages: [
      {
        from,
        id,
        timestamp: String(timestamp),
        type: "image",
        image: { id: `${id}-media`, mime_type: "image/jpeg", sha256: "simulado", caption },
      },
    ],
  });
}

export function echoTextPayload(store, { to, id, text, timestamp }) {
  return webhookEnvelope("smb_message_echoes", {
    messaging_product: "whatsapp",
    metadata: metadata(store),
    message_echoes: [
      {
        from: store.displayPhoneNumber,
        to,
        id,
        timestamp: String(timestamp),
        type: "text",
        text: { body: text },
      },
    ],
  });
}

export function statusPayload(store, { id, recipient, status, timestamp }) {
  return webhookEnvelope("messages", {
    messaging_product: "whatsapp",
    metadata: metadata(store),
    statuses: [{ id, recipient_id: recipient, status, timestamp: String(timestamp) }],
  });
}
