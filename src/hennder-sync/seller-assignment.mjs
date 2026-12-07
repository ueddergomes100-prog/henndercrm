// Define o vendedor comercial de cada venda antes do filtro de vendedores da plataforma.
// singleSellerId (UNIPLUS_SYNC_SINGLE_SELLER_ID) atribui toda venda, inclusive as sem
// vendedor no Uniplus, a um unico vendedor; tem prioridade sobre as reatribuicoes.
export function assignSaleSeller(sale, { singleSellerId, sellerReassignments } = {}) {
  const targetSellerId = singleSellerId
    ?? (sale.sellerId ? sellerReassignments?.get(Number(sale.sellerId)) : undefined);
  if (!targetSellerId || targetSellerId === sale.sellerId) return sale;
  return {
    ...sale,
    originalSellerId: sale.sellerId ?? null,
    sellerId: targetSellerId,
  };
}

// A migração local usa sempre o vendedor real do Uniplus.
// As opções legadas ficam disponíveis somente no caminho de volta ao Supabase.
export function resolveSellerAssignment(env) {
  if (env.DATABASE_URL) return { singleSellerId: undefined, sellerReassignments: new Map() };
  const parsed = Number.parseInt(env.UNIPLUS_SYNC_SINGLE_SELLER_ID ?? "", 10);
  const sellerReassignments = new Map();
  for (const entry of String(env.UNIPLUS_SYNC_SELLER_REASSIGNMENTS ?? "").split(",")) {
    const [from, to] = entry.split(":").map((value) => Number.parseInt(value, 10));
    if (from > 0 && to > 0) sellerReassignments.set(from, to);
  }
  return { singleSellerId: parsed > 0 ? parsed : undefined, sellerReassignments };
}
