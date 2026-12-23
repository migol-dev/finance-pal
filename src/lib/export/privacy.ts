import type { Account, Debt, FixedItem, Transaction, UserProfile } from "@/lib/finance";
import {
  sanitizeAccountForExport,
  sanitizeDebtPaymentForExport,
  sanitizeProfileForExport,
  sanitizeTransactionForExport,
} from "@/lib/sanitizers";

export interface JsonExportPrivacyOptions {
  excludePII?: boolean;
  excludeBankDetails?: boolean;
  excludeEmail?: boolean;
  excludeReceipts?: boolean;
  anonymizeSensitiveFields?: boolean;
}

export type ResolvedExportPrivacy = Required<JsonExportPrivacyOptions>;

export const DEFAULT_EXPORT_PRIVACY: ResolvedExportPrivacy = {
  excludePII: false,
  excludeBankDetails: true,
  excludeEmail: true,
  excludeReceipts: false,
  anonymizeSensitiveFields: false,
};

export function resolveExportPrivacy(
  scopes?: Partial<JsonExportPrivacyOptions>
): ResolvedExportPrivacy {
  const anonymize = Boolean(scopes?.anonymizeSensitiveFields);
  const fullPii = Boolean(scopes?.excludePII) || anonymize;
  return {
    excludePII: fullPii,
    anonymizeSensitiveFields: anonymize,
    excludeEmail: fullPii ? true : (scopes?.excludeEmail ?? DEFAULT_EXPORT_PRIVACY.excludeEmail),
    excludeBankDetails: fullPii
      ? true
      : (scopes?.excludeBankDetails ?? DEFAULT_EXPORT_PRIVACY.excludeBankDetails),
    excludeReceipts: fullPii
      ? true
      : (scopes?.excludeReceipts ?? DEFAULT_EXPORT_PRIVACY.excludeReceipts),
  };
}

function anonymizeDebts(debts: Debt[], privacy: ResolvedExportPrivacy): Debt[] {
  const personMap = new Map<string, string>();
  let idx = 1;
  return debts.map((debt) => {
    const payments = (debt.payments ?? []).map((p) => {
      const cleaned = sanitizeDebtPaymentForExport(p, privacy);
      return privacy.anonymizeSensitiveFields ? { ...cleaned, note: undefined } : cleaned;
    });
    if (!privacy.anonymizeSensitiveFields) return { ...debt, payments };
    const key = debt.person.trim().toLowerCase();
    let alias = personMap.get(key);
    if (!alias) {
      alias = `Contacto #${idx++}`;
      personMap.set(key, alias);
    }
    return { ...debt, person: alias, note: undefined, payments };
  });
}

export function applyExportPrivacy(
  input: {
    accounts: Account[];
    transactions: Transaction[];
    fixedItems: FixedItem[];
    debts: Debt[];
    profile: UserProfile;
  },
  privacy: ResolvedExportPrivacy
) {
  const accounts = input.accounts.map((acc, i) => {
    const cleaned = sanitizeAccountForExport(acc, privacy);
    return privacy.anonymizeSensitiveFields ? { ...cleaned, name: `Cuenta #${i + 1}` } : cleaned;
  });

  const transactions = input.transactions.map((tx) => {
    const cleaned = sanitizeTransactionForExport(tx, privacy);
    return privacy.anonymizeSensitiveFields ? { ...cleaned, note: undefined } : cleaned;
  });

  const fixedItems = privacy.anonymizeSensitiveFields
    ? input.fixedItems.map((f) => ({ ...f, note: undefined }))
    : input.fixedItems;

  const debts = anonymizeDebts(input.debts, privacy);

  const sanitizedProfile = sanitizeProfileForExport(input.profile, privacy);
  const profile = privacy.anonymizeSensitiveFields
    ? { name: "Usuario", currency: sanitizedProfile.currency }
    : sanitizedProfile;

  return { accounts, transactions, fixedItems, debts, profile };
}
