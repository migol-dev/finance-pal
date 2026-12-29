import {
  DEFAULT_CATEGORY_EMOJI,
  DEFAULT_CATEGORY_ICON,
} from "../../../shared/catalogs";
import type { CustomCategory } from "@/lib/finance";

const MAX_SNAPSHOT_CATEGORIES = 24;

const CANONICAL_DEFAULT_CATEGORIES = new Set([
  ...Object.keys(DEFAULT_CATEGORY_ICON),
  ...Object.keys(DEFAULT_CATEGORY_EMOJI),
]);

export const INCOME_CATEGORY_ORDER = [
  "Trabajo / Sueldo",
  "Negocio / Ventas",
  "Rendimientos",
  "Regalos",
  "Otros",
] as const;

export const EXPENSE_CATEGORY_ORDER = [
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
] as const;

export function buildSnapshotCategories(
  preferredOrder: readonly string[],
  customCategories: CustomCategory[] | undefined,
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string | undefined) => {
    if (result.length >= MAX_SNAPSHOT_CATEGORIES) return;
    const name = raw?.trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(name);
  };

  for (const name of preferredOrder) {
    if (CANONICAL_DEFAULT_CATEGORIES.has(name)) push(name);
  }
  for (const custom of customCategories ?? []) {
    push(custom?.name);
  }

  return result;
}
