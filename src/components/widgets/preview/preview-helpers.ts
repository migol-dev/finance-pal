import type { WidgetSnapshotCreditCard, WidgetSnapshotInvestment } from "@/lib/widgets";

export function dueText(days: number): string {
  if (days < 0) return `Venció ${-days}d`;
  if (days === 0) return "Vence hoy";
  if (days === 1) return "Vence mañana";
  return `Vence en ${days}d`;
}

export function cardTitle(card: { name: string; last4?: string }): string {
  return card.last4 ? `${card.name} ••${card.last4}` : card.name;
}

export function usageTone(tone: string): string {
  if (tone === "high") return "danger";
  if (tone === "moderate") return "warning";
  return "ok";
}

export function dueTone(card: WidgetSnapshotCreditCard): string {
  return card.daysUntilDue <= 3 && card.paymentToAvoidInterestCents > 0 ? "warning" : "ok";
}

export function investmentLiquidityLabel(inv: WidgetSnapshotInvestment): string {
  return inv.liquidity === "instant"
    ? "Disponible 24/7"
    : `Vence en ${inv.daysUntilMaturity ?? 0}d`;
}

export function investmentLiquidityShort(inv: WidgetSnapshotInvestment): string {
  return inv.liquidity === "instant" ? "24/7" : `${inv.daysUntilMaturity ?? 0}d`;
}
