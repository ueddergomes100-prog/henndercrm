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
