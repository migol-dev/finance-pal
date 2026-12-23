import type { Debt } from "./types";

/** Determines if a debt represents money owed by the user ('yo_debo') */
export function isIOweDebt(d: Debt | { type?: string; note?: string }): boolean {
  if (d.type === "yo_debo") return true;
  if (d.type === "me_deben") return false;
  return Boolean(d.note && d.note.includes("[yo_debo]"));
}
