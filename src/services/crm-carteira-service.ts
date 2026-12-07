import type { CrmCustomer, CrmDashboard, CrmSessionUser, CrmSnapshot } from "../domain/crm/types";

export interface CarteiraConfig { days: number; recoverySellerId?: string }
type CustomerDays = { daysWithoutPurchase?: number; days?: number };

export function resolveCustomerPreferredSellerId(
  customer: Pick<CrmCustomer, "preferredSeller">, sellers: CrmSnapshot["sellers"],
) {
  if (!customer.preferredSeller) return undefined;
  return sellers.find((seller) => String(seller.uniplusId) === String(customer.preferredSeller?.sellerId))?.id;
}

export function isRecoveryCustomer(customer: CustomerDays, config?: CarteiraConfig) {
  const days = customer.daysWithoutPurchase ?? customer.days;
  return Boolean(config?.recoverySellerId && Number.isFinite(days) && days! >= config.days);
}

// Funciona com o domínio e com o view model da tela. Sem configuração conserva o escopo anterior.
export function canAccessCarteiraCustomer(
  user: Pick<CrmSessionUser, "role" | "sellerId">,
  customer: CustomerDays,
  normalAccess: boolean,
  config?: CarteiraConfig,
) {
  if (user.role !== "vendedor") return true;
  if (!user.sellerId) return false;
  return isRecoveryCustomer(customer, config) ? user.sellerId === config?.recoverySellerId : normalAccess;
}

export function getCarteiraCustomerIds(sellerId: string, snapshot: CrmSnapshot, config = snapshot.carteiraConfig) {
  const seller = snapshot.sellers.find((item) => item.id === sellerId);
  const normalIds = new Set<string>();
  for (const sale of snapshot.sales) if (sale.sellerId === sellerId) normalIds.add(sale.customerId);
  for (const alert of snapshot.alerts) if (alert.sellerId === sellerId) normalIds.add(alert.customerId);
  return new Set(snapshot.customers.filter((customer) => canAccessCarteiraCustomer(
    { role: "vendedor", sellerId }, customer,
    config?.recoverySellerId && customer.preferredSeller
      ? Boolean(seller && customer.preferredSeller.sellerId === seller.uniplusId)
      : normalIds.has(customer.id) || Boolean(seller && customer.preferredSeller?.sellerId === seller.uniplusId), config,
  )).map((customer) => customer.id));
}

export function resolveCarteiraRecordSeller(
  customerId: string | undefined, originalSellerId: string | undefined, snapshot: CrmSnapshot,
  config = snapshot.carteiraConfig,
) {
  const customer = snapshot.customers.find((item) => item.id === customerId);
  if (!customer || !config?.recoverySellerId) return originalSellerId;
  if (isRecoveryCustomer(customer, config)) return config.recoverySellerId;
  return snapshot.sellers.find((seller) => seller.uniplusId === customer.preferredSeller?.sellerId)?.id ?? originalSellerId;
}

export function scopeSnapshotForUser(snapshot: CrmSnapshot, user: CrmSessionUser): CrmSnapshot {
  if (user.role !== "vendedor") return snapshot;

  const seller = resolveSnapshotSeller(user.sellerId, snapshot);
  if (!seller) {
    return {
      ...snapshot,
      dashboard: createScopedDashboard([], [], snapshot.referenceDate),
      customers: [],
      sellers: [],
      products: [],
      sales: [],
      saleItems: [],
      alerts: [],
      opportunities: [],
      agenda: [],
    };
  }

  const customerIds = getCarteiraCustomerIds(seller.id, snapshot);
  const configured = Boolean(snapshot.carteiraConfig?.recoverySellerId);
  const recoveryIds = new Set(snapshot.customers.filter((customer) => customerIds.has(customer.id) && isRecoveryCustomer(customer, snapshot.carteiraConfig)).map((customer) => customer.id));
  const sales = snapshot.sales.filter((sale) => sale.sellerId === seller.id || recoveryIds.has(sale.customerId));
  const saleIds = new Set(sales.map((sale) => sale.id));
  const saleCustomerIds = new Set(sales.map((sale) => sale.customerId));
  const saleSellerIds = new Set(sales.map((sale) => sale.sellerId));
  const alerts = snapshot.alerts.filter((alert) => configured ? customerIds.has(alert.customerId) : alert.sellerId === seller.id);
  const opportunities = snapshot.opportunities.filter(
    (opportunity) => customerIds.has(opportunity.customerId) || (!configured && opportunity.sellerId === seller.id),
  );
  if (!configured) for (const opportunity of opportunities) customerIds.add(opportunity.customerId);
  const customers = snapshot.customers.filter((customer) => customerIds.has(customer.id));
  const saleItems = snapshot.saleItems.filter((item) => saleIds.has(item.saleId));
  const productIds = new Set(saleItems.flatMap((item) => (item.productId ? [item.productId] : [])));
  const alertProductIds = new Set(alerts.flatMap((alert) => (alert.productId ? [alert.productId] : [])));
  const products = snapshot.products.filter(
    (product) => productIds.has(product.id) || alertProductIds.has(product.id),
  );
  const scopedCustomerIds = new Set(customers.map((customer) => customer.id));

  return {
    ...snapshot,
    dashboard: createScopedDashboard(customers, alerts, snapshot.referenceDate),
    customers,
    sellers: snapshot.sellers.filter((item) => item.id === seller.id || (configured && saleSellerIds.has(item.id))),
    ...(configured ? { salesCustomers: snapshot.customers.filter((customer) => saleCustomerIds.has(customer.id)) } : {}),
    products,
    sales,
    saleItems,
    alerts: alerts.filter((alert) => scopedCustomerIds.has(alert.customerId))
      .map((alert) => configured ? { ...alert, sellerId: seller.id, sellerName: seller.name } : alert),
    opportunities: opportunities.filter((opportunity) => scopedCustomerIds.has(opportunity.customerId))
      .map((opportunity) => configured ? { ...opportunity, sellerId: seller.id, sellerName: seller.name } : opportunity),
    agenda: snapshot.agenda.filter(
      (event) => configured
        ? event.customerId ? scopedCustomerIds.has(event.customerId) : event.sellerId === seller.id
        : event.sellerId === seller.id || Boolean(event.customerId && scopedCustomerIds.has(event.customerId)),
    ).map((event) => configured && event.customerId ? { ...event, sellerId: seller.id } : event),
  };
}

function resolveSnapshotSeller(sellerId: string | undefined, snapshot: CrmSnapshot) {
  if (!sellerId) return undefined;
  const exactSeller = snapshot.sellers.find((seller) => seller.id === sellerId);
  if (exactSeller) return exactSeller;
  return undefined;
}

function createScopedDashboard(
  customers: CrmCustomer[],
  alerts: CrmSnapshot["alerts"],
  referenceDate: string,
): CrmDashboard {
  const qualityTotal = customers.reduce((total, customer) => total + customer.registrationQualityScore, 0);
  return {
    activeCustomers: customers.filter((customer) => customer.activityStatus === "ativo").length,
    attentionCustomers: customers.filter((customer) => customer.activityStatus === "atencao").length,
    riskCustomers: customers.filter((customer) => customer.activityStatus === "risco").length,
    lostCustomers: customers.filter((customer) => customer.activityStatus === "perdido").length,
    alertsToday: alerts.filter((alert) => alert.status === "pendente" && alert.expectedDate === referenceDate).length,
    recoverableRevenue: customers.reduce((total, customer) => total + customer.potentialLost, 0),
    potentialLost: customers.reduce((total, customer) => total + customer.potentialLost, 0),
    averageRegistrationQuality: customers.length ? Math.round(qualityTotal / customers.length) : 0,
  };
}
