import assert from "node:assert/strict";
import test from "node:test";

import { parseWhatsAppWebhook } from "../src/features/whatsapp-conversations/webhook-parser.ts";
import {
  isValidWhatsAppSignature,
  signWhatsAppPayload,
} from "../src/features/whatsapp-conversations/webhook-signature.ts";
import {
  echoTextPayload,
  incomingImagePayload,
  incomingTextPayload,
  statusPayload,
  webhookEnvelope,
} from "./fixtures/whatsapp-webhook-fixtures.mjs";

const store = { phoneNumberId: "123456789", displayPhoneNumber: "55 11 3333-4444" };

test("converte mensagem recebida do cliente em evento de entrada", () => {
  const [event] = parseWhatsAppWebhook(
    incomingTextPayload(store, {
      from: "5511987654321",
      name: "Maria Souza",
      id: "wamid.entrada1",
      text: " Tem ração de 15kg? ",
      timestamp: 1_788_000_000,
    }),
  );

  assert.deepEqual(event, {
    kind: "message",
    phoneNumberId: "123456789",
    displayPhoneNumber: "551133334444",
    contactWaId: "5511987654321",
    contactName: "Maria Souza",
    direction: "entrada",
    origin: "cliente",
    waMessageId: "wamid.entrada1",
    type: "text",
    text: "Tem ração de 15kg?",
    preview: "Tem ração de 15kg?",
    media: undefined,
    sentAt: new Date(1_788_000_000 * 1000).toISOString(),
  });
});

test("converte eco do app do vendedor em mensagem de saida", () => {
  const [event] = parseWhatsAppWebhook(
    echoTextPayload(store, {
      to: "5511987654321",
      id: "wamid.saida1",
      text: "Temos sim!",
      timestamp: 1_788_000_060,
    }),
  );

  assert.equal(event.kind, "message");
  assert.equal(event.direction, "saida");
  assert.equal(event.origin, "app");
  assert.equal(event.contactWaId, "5511987654321");
  assert.equal(event.text, "Temos sim!");
});

test("guarda metadados da midia e gera previa sem legenda", () => {
  const [withCaption] = parseWhatsAppWebhook(
    incomingImagePayload(store, {
      from: "5511987654321",
      name: "Maria",
      id: "wamid.img1",
      caption: "Essa aqui",
      timestamp: 1_788_000_100,
    }),
  );
  assert.equal(withCaption.text, "Essa aqui");
  assert.deepEqual(withCaption.media, {
    id: "wamid.img1-media",
    mimeType: "image/jpeg",
    caption: "Essa aqui",
    filename: undefined,
  });

  const [withoutCaption] = parseWhatsAppWebhook(
    incomingImagePayload(store, { from: "5511987654321", name: "Maria", id: "wamid.img2", timestamp: 1 }),
  );
  assert.equal(withoutCaption.text, undefined);
  assert.equal(withoutCaption.preview, "[Imagem]");
});

test("converte atualizacao de status com erro", () => {
  const payload = statusPayload(store, {
    id: "wamid.saida1",
    recipient: "5511987654321",
    status: "failed",
    timestamp: 1_788_000_200,
  });
  payload.entry[0].changes[0].value.statuses[0].errors = [{ code: 131026, title: "Message undeliverable" }];

  assert.deepEqual(parseWhatsAppWebhook(payload), [
    {
      kind: "status",
      phoneNumberId: "123456789",
      waMessageId: "wamid.saida1",
      status: "failed",
      at: new Date(1_788_000_200 * 1000).toISOString(),
      error: "Message undeliverable",
    },
  ]);
});

test("ignora payloads de outros produtos e campos desconhecidos", () => {
  assert.deepEqual(parseWhatsAppWebhook({ object: "page", entry: [] }), []);
  assert.deepEqual(parseWhatsAppWebhook(null), []);
  assert.deepEqual(
    parseWhatsAppWebhook(webhookEnvelope("account_update", { metadata: { phone_number_id: "1" } })),
    [],
  );
  assert.deepEqual(
    parseWhatsAppWebhook(webhookEnvelope("messages", { messages: [{ id: "x", from: "1" }] })),
    [],
  );
});

test("valida a assinatura X-Hub-Signature-256 da Meta", () => {
  const body = JSON.stringify({ ok: true });
  const signature = signWhatsAppPayload(body, "segredo");

  assert.equal(isValidWhatsAppSignature(body, signature, "segredo"), true);
  assert.equal(isValidWhatsAppSignature(`${body} `, signature, "segredo"), false);
  assert.equal(isValidWhatsAppSignature(body, signature, "outro"), false);
  assert.equal(isValidWhatsAppSignature(body, null, "segredo"), false);
  assert.equal(isValidWhatsAppSignature(body, signature, ""), false);
});
