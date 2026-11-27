import { cookies } from "next/headers";
import type { CrmSessionUser } from "@/domain/crm/types";
import type {
  WhatsAppConversationFilter,
  WhatsAppInboxResponse,
  WhatsAppMessagesResponse,
} from "@/features/whatsapp-conversations/types";
import {
  isMissingWhatsAppSchemaError,
  SupabaseCrmWhatsAppRepository,
} from "@/infrastructure/supabase/supabase-crm-whatsapp-repository";
import { CRM_SESSION_COOKIE, readSessionToken } from "@/lib/crm-auth";

const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ConversationCommand = {
  action: "vincular_numero";
  numberId: string;
  sellerId: string | null;
};

export async function GET(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;

  const url = new URL(request.url);
  const conversationId = url.searchParams.get("conversaId");
  const repository = new SupabaseCrmWhatsAppRepository();
  const scopeSellerId = resolveSellerScope(user, url.searchParams.get("vendedorId"));

  try {
    if (conversationId) {
      if (!UUID_PATTERN.test(conversationId)) {
        return Response.json({ error: "Conversa invalida." }, { status: 400 });
      }
      const conversation = await repository.getConversation(conversationId);
      if (!conversation || (user.role === "vendedor" && conversation.sellerId !== user.sellerId)) {
        return Response.json({ error: "Conversa nao encontrada." }, { status: 404 });
      }
      const messages = await repository.listMessages(conversationId);
      return Response.json({ conversation, messages } satisfies WhatsAppMessagesResponse);
    }

    const page = positiveInteger(url.searchParams.get("page"), 1);
    const pageSize = Math.min(positiveInteger(url.searchParams.get("pageSize"), DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE);
    const filter: WhatsAppConversationFilter =
      url.searchParams.get("filtro") === "aguardando" ? "aguardando" : "todas";
    const customerId = url.searchParams.get("clienteId") ?? undefined;

    if (scopeSellerId === null) return Response.json(emptyInbox(page, pageSize, true));

    const [list, waitingTotal, numbers] = await Promise.all([
      repository.listConversations({
        sellerId: scopeSellerId,
        customerId: customerId && UUID_PATTERN.test(customerId) ? customerId : undefined,
        filter,
        search: url.searchParams.get("q") ?? "",
        page,
        pageSize,
      }),
      repository.countWaiting(scopeSellerId),
      repository.listNumbers(user.role === "vendedor" ? scopeSellerId : undefined),
    ]);

    return Response.json({
      conversations: list.conversations,
      total: list.total,
      waitingTotal,
      numbers,
      page,
      pageSize,
      schemaReady: true,
    } satisfies WhatsAppInboxResponse);
  } catch (error) {
    if (isMissingWhatsAppSchemaError(error)) {
      return Response.json(emptyInbox(1, DEFAULT_PAGE_SIZE, false));
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Falha ao carregar conversas." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  if (user.role !== "administrador") {
    return Response.json({ error: "Apenas administradores podem vincular numeros." }, { status: 403 });
  }

  try {
    const command = (await request.json()) as ConversationCommand;
    if (command.action !== "vincular_numero" || !UUID_PATTERN.test(command.numberId ?? "")) {
      return Response.json({ error: "Acao invalida." }, { status: 400 });
    }
    if (command.sellerId !== null && !UUID_PATTERN.test(command.sellerId ?? "")) {
      return Response.json({ error: "Vendedor invalido." }, { status: 400 });
    }

    const number = await new SupabaseCrmWhatsAppRepository().linkNumberToSeller(
      command.numberId,
      command.sellerId,
    );
    if (!number) return Response.json({ error: "Numero nao encontrado." }, { status: 404 });
    return Response.json({ ok: true, number });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Falha ao vincular numero." },
      { status: isMissingWhatsAppSchemaError(error) ? 503 : 400 },
    );
  }
}

// Vendedor sempre ve apenas a propria carteira; null = vendedor sem cadastro vinculado.
function resolveSellerScope(user: CrmSessionUser, requestedSellerId: string | null) {
  if (user.role === "vendedor") return user.sellerId ?? null;
  return requestedSellerId && UUID_PATTERN.test(requestedSellerId) ? requestedSellerId : undefined;
}

function emptyInbox(page: number, pageSize: number, schemaReady: boolean): WhatsAppInboxResponse {
  return { conversations: [], numbers: [], total: 0, waitingTotal: 0, page, pageSize, schemaReady };
}

function positiveInteger(value: string | null, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

async function requireUser(): Promise<CrmSessionUser | Response> {
  const cookieStore = await cookies();
  const user = readSessionToken(cookieStore.get(CRM_SESSION_COOKIE)?.value);
  return user ?? Response.json({ error: "Sessao expirada." }, { status: 401 });
}
