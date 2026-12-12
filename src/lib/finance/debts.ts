import type { Debt } from "./types";

/** Determines if a debt represents money owed by the user ('yo_debo') */
export function isIOweDebt(d: Debt | { type?: string; note?: string }): boolean {
  return (d.type ?? "me_deben") === "yo_debo" || (d.note ? d.note.includes("[yo_debo]") : false);
}
