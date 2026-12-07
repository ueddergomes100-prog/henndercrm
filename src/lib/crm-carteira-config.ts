import "server-only";
import type { CarteiraConfig } from "@/services/crm-carteira-service";
export function getCarteiraConfig(): CarteiraConfig {
  const days = Number(process.env.CRM_RECUPERACAO_DIAS || 90);
  return { days: Number.isInteger(days) && days > 0 ? days : 90,
    recoverySellerId: process.env.CRM_RECUPERACAO_VENDEDOR_ID?.trim() || undefined };
}
