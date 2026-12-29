import { fmt } from "@/lib/finance";
import type { QuickCapturePreset, WidgetDomainSnapshot } from "@/lib/widgets";
import { DEFAULT_QUICK_CAPTURE_PRESETS } from "./widget-catalog";

export type PresetAccount = WidgetDomainSnapshot["accounts"][number];

export const FALLBACK_EXPENSE_CATEGORIES = [
  "Alimentación",
  "Transporte",
  "Vivienda",
  "Servicios",
  "Salud",
  "Educación",
  "Entretenimiento",
  "Compras",
  "Familia y Mascotas",
  "Deudas",
  "Otros",
];

export const FALLBACK_INCOME_CATEGORIES = [
  "Trabajo / Sueldo",
  "Negocio / Ventas",
  "Rendimientos",
  "Regalos",
  "Otros",
];

export const PRESET_TYPE_LABELS: Record<QuickCapturePreset["type"], string> = {
  expense: "Gasto",
  income: "Ingreso",
  transfer: "Traspaso",
};

export const SELECT_CLASS =
  "h-10 min-h-[40px] w-full rounded-lg border border-border-subtle bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

export const ICON_ACTION_CLASS =
  "inline-flex size-10 min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-card text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-35";

function createPresetId(): string {
  return `preset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clonePreset(preset: QuickCapturePreset): QuickCapturePreset {
  return { ...preset };
}

export function cloneDefaultPresets(): QuickCapturePreset[] {
  return DEFAULT_QUICK_CAPTURE_PRESETS.map(clonePreset);
}

export function resolvePresets(presets: QuickCapturePreset[]): QuickCapturePreset[] {
  return presets.length > 0 ? presets : cloneDefaultPresets();
}

export function resolveExpenseCategories(snapshot: WidgetDomainSnapshot): string[] {
  return snapshot.expenseCategories && snapshot.expenseCategories.length > 0
    ? snapshot.expenseCategories
    : FALLBACK_EXPENSE_CATEGORIES;
}

export function resolveIncomeCategories(snapshot: WidgetDomainSnapshot): string[] {
  return snapshot.incomeCategories && snapshot.incomeCategories.length > 0
    ? snapshot.incomeCategories
    : FALLBACK_INCOME_CATEGORIES;
}

export function isPresetAmountValid(preset: QuickCapturePreset): boolean {
  return (
    typeof preset.amount === "number" &&
    Number.isFinite(preset.amount) &&
    preset.amount > 0
  );
}

export function presetSummary(preset: QuickCapturePreset): string {
  const typeLabel = PRESET_TYPE_LABELS[preset.type] ?? "Gasto";
  const amountLabel = isPresetAmountValid(preset)
    ? fmt(Number(preset.amount))
    : "Monto pendiente";
  return `${typeLabel} · ${amountLabel} · ${preset.category || "Sin categoría"}`;
}

export function categoryOptionsFor(
  preset: QuickCapturePreset,
  expenseCategories: string[],
  incomeCategories: string[],
): string[] {
  const baseCategories = preset.type === "income" ? incomeCategories : expenseCategories;
  return baseCategories.includes(preset.category)
    ? baseCategories
    : [preset.category, ...baseCategories].filter(Boolean);
}

export function originAccountsFor(
  preset: QuickCapturePreset,
  accounts: PresetAccount[],
): PresetAccount[] {
  return preset.type === "transfer"
    ? accounts.filter((account) => account.type !== "credit_card")
    : accounts;
}

export function destinationAccountsFor(
  preset: QuickCapturePreset,
  accounts: PresetAccount[],
): PresetAccount[] {
  return accounts.filter((account) => account.id !== preset.accountId);
}

function patchToTransfer(
  prev: QuickCapturePreset,
  accounts: PresetAccount[],
): QuickCapturePreset {
  const sourceIsCredit =
    prev.accountId !== undefined &&
    accounts.some(
      (account) => account.id === prev.accountId && account.type === "credit_card",
    );
  const accountId = sourceIsCredit ? undefined : prev.accountId;
  const transferToAccountId =
    prev.transferToAccountId && prev.transferToAccountId !== accountId
      ? prev.transferToAccountId
      : undefined;
  return {
    ...prev,
    type: "transfer",
    category: "Traspaso",
    accountId,
    transferToAccountId,
  };
}

export function patchTypeChange(
  prev: QuickCapturePreset,
  nextType: QuickCapturePreset["type"],
  accounts: PresetAccount[],
  expenseCategories: string[],
  incomeCategories: string[],
): QuickCapturePreset {
  if (nextType === "transfer") return patchToTransfer(prev, accounts);
  const categories = nextType === "income" ? incomeCategories : expenseCategories;
  const category = categories.includes(prev.category)
    ? prev.category
    : (categories[0] ?? "Otros");
  return {
    ...prev,
    type: nextType,
    category,
    transferToAccountId: undefined,
  };
}

export function parseAmountInput(raw: string): number | undefined {
  if (raw === "") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function patchOriginChange(
  prev: QuickCapturePreset,
  rawAccountId: string,
): QuickCapturePreset {
  const accountId = rawAccountId || undefined;
  return {
    ...prev,
    accountId,
    transferToAccountId:
      prev.transferToAccountId === accountId ? undefined : prev.transferToAccountId,
  };
}

export function movePreset(
  list: QuickCapturePreset[],
  index: number,
  direction: -1 | 1,
): QuickCapturePreset[] | null {
  const target = index + direction;
  if (target < 0 || target >= list.length) return null;
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

export function createNewPreset(
  currentCount: number,
  expenseCategories: string[],
): QuickCapturePreset {
  return {
    id: createPresetId(),
    label: `Preset ${currentCount + 1}`,
    type: "expense",
    amount: 50,
    category: expenseCategories[0] ?? "Alimentación",
  };
}
