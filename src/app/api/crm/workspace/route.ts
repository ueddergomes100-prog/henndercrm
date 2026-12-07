import { getCarteiraConfig } from "@/lib/crm-carteira-config";
import { getCarteiraCustomerIds, resolveCarteiraRecordSeller } from "@/services/crm-carteira-service";
import { cookies } from "next/headers";
import type {
  CrmAgendaEvent,
  CrmContactRecord,
  CrmOpportunity,
  CrmSessionUser,
  CrmSnapshot,
  RepurchaseAlertStatus,
} from "@/domain/crm/types";
import type {
  CustomerContactUpdateInput,
  ManualCustomerInput,
  ManualRepurchaseAlertInput,
} from "@/infrastructure/crm-workspace-contract";
import { getCrmWorkspaceRepository } from "@/infrastructure/crm-workspace-provider";
import { SupabaseCrmSnapshotRepository } from "@/infrastructure/supabase/supabase-crm-snapshot-repository";
import { CRM_SESSION_COOKIE, readSessionToken } from "@/lib/crm-auth";
import { getCachedCrmSnapshot, invalidateCrmSnapshotCache } from "@/lib/crm-snapshot-cache";

type WorkspaceAction =
  | { action: "create_contact"; record: Omit<CrmContactRecord, "id"> }
  | { action: "create_manual_customer"; customer: ManualCustomerInput }
  | { action: "create_manual_alert"; alert: ManualRepurchaseAlertInput }
  | { action: "update_customer_contact"; contact: CustomerContactUpdateInput }
  | { action: "update_alert"; id: string; status: RepurchaseAlertStatus }
  | { action: "create_agenda"; event: Omit<CrmAgendaEvent, "id"> }
  | { action: "update_agenda"; id: string; event: Partial<Omit<CrmAgendaEvent, "id">> }
  | { action: "delete_agenda"; id: string }
  | { action: "create_opportunity"; opportunity: Omit<CrmOpportunity, "id"> }
  | {
      action: "update_opportunity";
      id: string;
      opportunity: Partial<Omit<CrmOpportunity, "id">>;
    }
  | { action: "delete_opportunity"; id: string };

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const workspace = await getCrmWorkspaceRepository().getWorkspace();
  if (user.role !== "vendedor") return Response.json(workspace);
  if (!user.sellerId) {
    return Response.json({
      contacts: [],
      alertStatuses: {},
      agenda: [],
      opportunities: [],
    });
  }

  const snapshot = await new SupabaseCrmSnapshotRepository().getSnapshot();
  const allowedSellerId = resolveSnapshotSellerId(user.sellerId, snapshot);
  const customerIds = getSellerCustomerIds(allowedSellerId, snapshot);
  const alertIds = new Set(
    snapshot.alerts
      .filter((alert) => customerIds.has(alert.customerId))
      .map((alert) => alert.id),
  );

  return Response.json({
    contacts: workspace.contacts.filter(
      (contact) =>
        (recordOwner(contact.customerId, contact.sellerId, snapshot) === allowedSellerId) &&
        customerIds.has(contact.customerId),
    ),
    alertStatuses: Object.fromEntries(
      Object.entries(workspace.alertStatuses).filter(([id]) => alertIds.has(id)),
    ),
    agenda: workspace.agenda.filter((event) => recordOwner(event.customerId, event.sellerId, snapshot) === allowedSellerId),
    opportunities: workspace.opportunities.filter(
      (opportunity) => recordOwner(opportunity.customerId, opportunity.sellerId, snapshot) === allowedSellerId,
    ),
  });
}

function getSellerCustomerIds(sellerId: string, snapshot: CrmSnapshot) {
  return getCarteiraCustomerIds(sellerId, snapshot, getCarteiraConfig());
}
function recordOwner(customerId: string | undefined, sellerId: string | undefined, snapshot: CrmSnapshot) {
  return resolveCarteiraRecordSeller(customerId, sellerId, snapshot, getCarteiraConfig());
}

function resolveSnapshotSellerId(sellerId: string, snapshot: CrmSnapshot) {
  if (snapshot.sellers.some((seller) => seller.id === sellerId)) return sellerId;
  return "";
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;

  try {
    const command = (await request.json()) as WorkspaceAction;
    const repository = getCrmWorkspaceRepository();
    const denied = await denyUnauthorizedChange(user, command, repository);
    if (denied) return denied;

    switch (command.action) {
      case "create_contact":
        return changedResponse(
          await repository.createContact(
            await assignContactOwner(user, command.record),
          ),
          201,
        );
      case "create_manual_customer":
        return changedResponse(
          await repository.createManualCustomer(command.customer),
          201,
        );
      case "create_manual_alert":
        return changedResponse(
          await repository.createManualAlert(command.alert),
          201,
        );
      case "update_customer_contact":
        return changedResponse(
          await repository.updateCustomerContact(
            await assignCustomerContactOwner(user, command.contact),
          ),
        );
      case "update_alert":
        return changedResponse(
          await repository.updateAlertStatus(command.id, command.status),
        );
      case "create_agenda":
        return changedResponse(
          await repository.createAgendaEvent(command.event),
          201,
        );
      case "update_agenda":
        return changedResponse(
          await repository.updateAgendaEvent(command.id, command.event),
        );
      case "delete_agenda":
        await repository.deleteAgendaEvent(command.id);
        return changedResponse({ ok: true });
      case "create_opportunity":
        return changedResponse(
          await repository.createOpportunity(command.opportunity),
          201,
        );
      case "update_opportunity":
        return changedResponse(
          await repository.updateOpportunity(
            command.id,
            command.opportunity,
          ),
        );
      case "delete_opportunity":
        await repository.deleteOpportunity(command.id);
        return changedResponse({ ok: true });
      default:
        return Response.json({ error: "Ação inválida." }, { status: 400 });
    }
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Falha ao salvar alteração." },
      { status: 400 },
    );
  }
}

function changedResponse<T>(value: T, status = 200) {
  invalidateCrmSnapshotCache();
  return Response.json(value, { status });
}

async function requireUser(): Promise<CrmSessionUser | Response> {
  const cookieStore = await cookies();
  const user = readSessionToken(cookieStore.get(CRM_SESSION_COOKIE)?.value);
  return user ?? Response.json({ error: "Sessão expirada." }, { status: 401 });
}

async function assignContactOwner(
  user: CrmSessionUser,
  record: Omit<CrmContactRecord, "id">,
) {
  const snapshot = await getCachedCrmSnapshot();
  const sellerId = user.role !== "vendedor"
    ? record.sellerId
    : resolveSnapshotSellerId(user.sellerId ?? "", snapshot);
  const seller = sellerId
    ? snapshot.sellers.find((item) => item.id === sellerId)
    : undefined;

  return {
    ...record,
    sellerId: seller?.id ?? record.sellerId,
    responsible: seller?.name ?? record.responsible,
  };
}

async function assignCustomerContactOwner(
  user: CrmSessionUser,
  contact: CustomerContactUpdateInput,
) {
  if (user.role !== "vendedor") return contact;
  const snapshot = await getCachedCrmSnapshot();
  return {
    ...contact,
    sellerId: resolveSnapshotSellerId(user.sellerId ?? "", snapshot),
  };
}

async function denyUnauthorizedChange(
  user: CrmSessionUser,
  command: WorkspaceAction,
  repository: ReturnType<typeof getCrmWorkspaceRepository>,
) {
  if (user.role !== "vendedor") return null;
  if (!user.sellerId) {
    return Response.json({ error: "Usuario sem vendedor vinculado." }, { status: 403 });
  }

  const snapshot = await getCachedCrmSnapshot();
  const needsWorkspace =
    command.action === "update_agenda" ||
    command.action === "delete_agenda" ||
    command.action === "update_opportunity" ||
    command.action === "delete_opportunity";
  const workspace = needsWorkspace ? await repository.getWorkspace() : undefined;
  const allowedSellerId = resolveSnapshotSellerId(user.sellerId, snapshot);
  let assignedSellerId: string | undefined;

  switch (command.action) {
    case "create_contact":
      assignedSellerId = getSellerCustomerIds(allowedSellerId, snapshot).has(command.record.customerId)
        ? allowedSellerId
        : undefined;
      break;
    case "create_manual_customer":
      assignedSellerId = command.customer.sellerId || allowedSellerId;
      break;
    case "create_manual_alert":
      assignedSellerId =
        getSellerCustomerIds(allowedSellerId, snapshot).has(command.alert.customerId) &&
        (!command.alert.sellerId || command.alert.sellerId === allowedSellerId)
          ? allowedSellerId
          : undefined;
      break;
    case "update_customer_contact":
      assignedSellerId = getSellerCustomerIds(allowedSellerId, snapshot).has(command.contact.customerId)
        ? allowedSellerId
        : undefined;
      break;
    case "update_alert":
      assignedSellerId = command.id.startsWith("manual-alert-")
        ? allowedSellerId
        : (() => { const alert = snapshot.alerts.find((alert) => alert.id === command.id); return recordOwner(alert?.customerId, alert?.sellerId, snapshot); })();
      break;
    case "create_agenda":
      assignedSellerId = recordOwner(command.event.customerId, command.event.sellerId, snapshot);
      break;
    case "update_agenda":
    case "delete_agenda":
      assignedSellerId = (() => { const event = workspace?.agenda.find((event) => event.id === command.id); return recordOwner(event?.customerId, event?.sellerId, snapshot); })();
      break;
    case "create_opportunity":
      assignedSellerId = recordOwner(command.opportunity.customerId, command.opportunity.sellerId, snapshot);
      break;
    case "update_opportunity":
    case "delete_opportunity":
      assignedSellerId = (() => { const item = workspace?.opportunities.find((entry) => entry.id === command.id); return recordOwner(item?.customerId, item?.sellerId, snapshot); })();
      break;
  }

  const proposed = command.action === "update_agenda" ? command.event
    : command.action === "update_opportunity" ? command.opportunity : undefined;
  if (proposed && ((proposed.customerId && !getSellerCustomerIds(allowedSellerId, snapshot).has(proposed.customerId)) ||
    (proposed.sellerId && proposed.sellerId !== allowedSellerId))) {
    return Response.json({ error: "Esta ação pertence à carteira de outro vendedor." }, { status: 403 });
  }

  return assignedSellerId === allowedSellerId
    ? null
    : Response.json(
        { error: "Esta ação pertence à carteira de outro vendedor." },
        { status: 403 },
      );
}
