import type { IconRef, PaymentMethod, Transaction } from "@/lib/finance";

export type TxType = "income" | "expense" | "saving" | "transfer";
export type DatePresetKey = "all" | "today" | "yesterday" | "last7" | "last30" | "custom";

export type MovimientoRow =
  | (Transaction & { _virtual?: false; _debtId?: undefined })
  | {
      id: string;
      type: "income" | "expense" | "saving";
      category: string;
      concept: string;
      amount: number;
      date: string;
      note?: string;
      icon?: IconRef;
      paymentMethod?: PaymentMethod;
      accountId?: string;
      transferToAccountId?: string;
      externalPayee?: { clabe?: string; bank?: string; name?: string };
      receipt?: string;
      goalMeta?: undefined;
      _virtual: true;
      _debtId: string;
    };

export interface GroupedDay {
  dateKey: string;
  displayDate: string;
  items: MovimientoRow[];
  dailyNet: number;
}

export const FILTER_TABS = [
  { k: "all", label: "Todo" },
  { k: "expense", label: "Gastos" },
  { k: "income", label: "Ingresos" },
  { k: "saving", label: "Ahorros" },
  { k: "transfer", label: "Traspasos" },
] as const;

export const DATE_PRESETS: { key: DatePresetKey; label: string }[] = [
  { key: "all", label: "Mes activo" },
  { key: "today", label: "Hoy" },
  { key: "yesterday", label: "Ayer" },
  { key: "last7", label: "7 días" },
  { key: "last30", label: "30 días" },
  { key: "custom", label: "Personalizado" },
];
