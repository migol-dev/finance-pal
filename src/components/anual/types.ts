import type { AppIconId } from "@/lib/icon-ids";
import type { PaymentMethod, Transaction } from "@/lib/finance";

export type AnualTab = "general" | "categorias" | "metodos" | "metas";

export interface MonthRow {
  mes: string;
  idx: number;
  Ingresos: number;
  Gastos: number;
  Ahorros: number;
  Neto: number;
  Tasa: number;
}

export interface AnualTotals {
  income: number;
  expense: number;
  saving: number;
  net: number;
}

export interface CategoryBreakdownRow {
  name: string;
  value: number;
}

export interface TopConceptRow {
  name: string;
  amount: number;
  count: number;
  sample: Transaction;
}

export interface MethodBreakdownRow {
  key: PaymentMethod;
  name: string;
  iconId: AppIconId;
  value: number;
}

export interface DebtsYearSummary {
  lent: number;
  collected: number;
  outstanding: number;
}

export const CATEGORY_COLORS = [
  "#1F7A5A",
  "#2383E2",
  "#D9730D",
  "#C86446",
  "#8B5CF6",
  "#EC4899",
  "#14B8A6",
  "#F59E0B",
];
