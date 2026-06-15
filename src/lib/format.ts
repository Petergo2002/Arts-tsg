import type { Money } from "./shopify";

export function formatMoney(money: Money): string {
  return new Intl.NumberFormat("sv-SE", {
    style: "currency",
    currency: money.currencyCode,
    maximumFractionDigits: 0,
  }).format(Number(money.amount));
}
