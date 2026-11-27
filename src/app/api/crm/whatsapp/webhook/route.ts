import { timingSafeEqual } from "node:crypto";
import { parseWhatsAppWebhook } from "@/features/whatsapp-conversations/webhook-parser";
import { isValidWhatsAppSignature } from "@/features/whatsapp-conversations/webhook-signature";
import {
  isMissingWhatsAppSchemaError,
  SupabaseCrmWhatsAppRepository,
} from "@/infrastructure/supabase/supabase-crm-whatsapp-repository";

// Verificacao feita pela Meta ao cadastrar a URL do webhook no app.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  const expectedToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "";

  if (mode !== "subscribe" || !expectedToken || !safeEqual(token, expectedToken)) {
    return new Response("Forbidden", { status: 403 });
  }
  return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
}

export async function POST(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET ?? "";
  if (!appSecret) {
    return Response.json({ error: "WHATSAPP_APP_SECRET nao configurado." }, { status: 503 });
  }

  const rawBody = await request.text();
  if (!isValidWhatsAppSignature(rawBody, request.headers.get("x-hub-signature-256"), appSecret)) {
    return Response.json({ error: "Assinatura invalida." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "JSON invalido." }, { status: 400 });
  }

  const events = parseWhatsAppWebhook(payload);
  if (events.length === 0) return Response.json({ ok: true, messages: 0, statuses: 0 });

  try {
    const result = await new SupabaseCrmWhatsAppRepository().recordEvents(events);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    // Status diferente de 200 faz a Meta reenviar; a gravacao e idempotente por wa_message_id.
    console.error("[whatsapp-webhook]", error);
    const status = isMissingWhatsAppSchemaError(error) ? 503 : 500;
    return Response.json({ error: "Falha ao gravar eventos do WhatsApp." }, { status });
  }
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}
