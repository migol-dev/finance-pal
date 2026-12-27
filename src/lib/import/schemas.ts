import { z } from "zod";
import { generateSecureId } from "@/lib/sanitizers";
import { isSafeExternalHttpsUrl, isSafeImageDataUrl, normalizeSafePurchaseUrl } from "@/lib/url-safety";
import type { IconRef } from "@/lib/finance";

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const MAX_JSON_DEPTH = 32;
export const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const MAX_ENTITY_COUNTS = {
  accounts: 500,
  transactions: 50000,
  fixedItems: 5000,
  goals: 1000,
  goalFolders: 500,
  debts: 2000,
  budgets: 500,
  changeLog: 500,
} as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeUuidOrNew(value: unknown): string {
  return typeof value === "string" && UUID_RE.test(value) ? value : generateSecureId();
}

function isValidImportDate(value: string): boolean {
  if (!value || value.length > 64) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  const year = parsed.getUTCFullYear();
  return year >= 1970 && year <= 2100;
}

export function inspectJsonSafety(
  value: unknown,
  depth = 0
): { dangerous: boolean; tooDeep: boolean } {
  if (depth > MAX_JSON_DEPTH) return { dangerous: false, tooDeep: true };
  if (value === null || typeof value !== "object") {
    return { dangerous: false, tooDeep: false };
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const res = inspectJsonSafety(item, depth + 1);
      if (res.dangerous || res.tooDeep) return res;
    }
    return { dangerous: false, tooDeep: false };
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (DANGEROUS_KEYS.has(key)) return { dangerous: true, tooDeep: false };
    const res = inspectJsonSafety(obj[key], depth + 1);
    if (res.dangerous || res.tooDeep) return res;
  }
  return { dangerous: false, tooDeep: false };
}

export function safeParseImportJson(
  raw: string
): { ok: true; data: unknown } | { ok: false; error: string } {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ok: false, error: "Formato inválido: el archivo está vacío." };
  }
  if (new TextEncoder().encode(raw).byteLength > MAX_IMPORT_BYTES) {
    return { ok: false, error: "El archivo es demasiado grande (máx 10 MB)." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "El archivo no es un JSON válido." };
  }
  const safety = inspectJsonSafety(parsed);
  if (safety.dangerous) {
    return { ok: false, error: "El archivo contiene claves no permitidas." };
  }
  if (safety.tooDeep) {
    return { ok: false, error: "El archivo excede la profundidad máxima permitida." };
  }
  return { ok: true, data: parsed };
}

const importDateSchema = z.string().max(64).refine(isValidImportDate, "Fecha inválida");
const positiveAmountSchema = z.number().finite().positive().max(1e12);
const nonNegativeAmountSchema = z.number().finite().nonnegative().max(1e12);
const uuidOrGeneratedSchema = z.unknown().transform(normalizeUuidOrNew);
const optionalUuidSchema = z.string().uuid().optional().catch(undefined);

const importIconRefSchema: z.ZodType<IconRef> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("icon"), value: z.string().min(1).max(40) }),
  z.object({ kind: z.literal("emoji"), value: z.string().min(1).max(16) }),
  z.object({
    kind: z.literal("image"),
    value: z
      .string()
      .max(2_000_000)
      .refine((v) => isSafeImageDataUrl(v) || isSafeExternalHttpsUrl(v), "Origen de imagen inválido"),
  }),
]) as unknown as z.ZodType<IconRef>;

const optionalIconSchema = importIconRefSchema.optional().catch(undefined);
const paymentMethodEnum = z.enum(["cash", "transfer", "card", "other"]);
const currencyEnum = z.enum(["MXN", "USD", "EUR", "COP", "ARS", "CLP", "PEN", "BRL"]);

const FORBIDDEN_IMPORT_ROOT_KEYS = new Set([
  "cvv", "cvc", "cardNumber", "card_number", "pan", "securityCode", "pin",
]);
const rejectForbiddenImportRootKeys = z.unknown().superRefine((raw, ctx) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_IMPORT_ROOT_KEYS.has(key)) {
      ctx.addIssue({ code: "custom", message: `Campo no permitido: ${key}`, path: [key] });
    }
  }
});

export const creditCardMetaSchema = z.object({
  creditLimit: positiveAmountSchema,
  cutDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
  last4: z.string().regex(/^\d{4}$/).optional(),
}).strict();

export const investmentMetaSchema = z.object({
  annualRatePct: z.number().finite().min(0).max(100),
  liquidity: z.enum(["instant", "term"]),
  compounding: z.enum(["daily", "monthly", "at_maturity"]),
  maturityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  lastYieldCreditedAt: importDateSchema.optional(),
}).strict();

export const installmentMetaSchema = z.object({
  months: z.number().int().min(2).max(60),
  totalAmount: positiveAmountSchema,
  alreadyPaidCount: z.number().int().min(0).max(59).optional(),
  firstBillingMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  settledEarlyAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict().refine(
  (v) => (v.alreadyPaidCount ?? 0) < v.months,
  { message: "alreadyPaidCount must be lower than months", path: ["alreadyPaidCount"] }
);

const importAccountObjectSchema = z.object({
  id: uuidOrGeneratedSchema,
  name: z.string().trim().min(1).max(100),
  type: z.enum(["bank", "cash", "credit_card", "investment", "other"]).default("bank"),
  initialBalance: z.number().finite().min(-1e12).max(1e12).optional().default(0),
  currency: currencyEnum.optional().catch(undefined),
  denominations: z
    .array(
      z.object({
        value: positiveAmountSchema,
        count: z.number().int().nonnegative().max(10000),
        kind: z.enum(["bill", "coin"]).optional(),
      })
    )
    .max(50)
    .optional(),
  clabe: z.string().max(32).optional(),
  bank: z.string().max(100).optional(),
  holderName: z.string().max(100).optional(),
  creditCard: creditCardMetaSchema.optional(),
  investment: investmentMetaSchema.optional(),
}).strip();
export const importAccountSchema = rejectForbiddenImportRootKeys.pipe(importAccountObjectSchema);

function isSafeImportReceiptRef(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("data:")) return isSafeImageDataUrl(trimmed);
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return isSafeExternalHttpsUrl(trimmed);
  return !/[<>]/.test(trimmed);
}

const importExternalPayeeSchema = z
  .object({
    clabe: z.string().max(32).optional(),
    bank: z.string().max(100).optional(),
    name: z.string().max(100).optional(),
  })
  .optional();

export const goalAccountReleaseSchema = z.object({
  accountId: z.string().uuid(),
  cents: z.number().int().positive().max(1e14),
}).strict();

export const goalSpendMetaSchema = z.object({
  goalId: z.string().uuid(),
  fundedCents: z.number().int().nonnegative().max(1e14),
  accountReleases: z.array(goalAccountReleaseSchema).max(50),
  countInBudget: z.boolean().optional(),
  linkedCardPaymentTxId: z.string().uuid().optional(),
  linkedCardPaymentTxIds: z.array(z.string().uuid()).max(50).optional(),
}).strict();

const importGoalSurplusDispositionSchema = z.object({
  id: uuidOrGeneratedSchema,
  date: importDateSchema,
  kind: z.enum(["return_to_account", "transfer_to_goal"]),
  amountCents: z.number().int().positive().max(1e14),
  accountId: optionalUuidSchema,
  targetGoalId: optionalUuidSchema,
  targetContributionId: optionalUuidSchema,
  accountReleases: z.array(goalAccountReleaseSchema).max(50).optional(),
}).strip();

const importTransactionObjectSchema = z.object({
  id: uuidOrGeneratedSchema,
  type: z.enum(["income", "expense", "saving", "transfer"]),
  category: z.string().min(1).max(50).default("Otros"),
  concept: z.string().trim().min(1).max(200),
  amount: positiveAmountSchema,
  date: importDateSchema,
  note: z.string().max(1000).optional(),
  icon: optionalIconSchema,
  paymentMethod: paymentMethodEnum.optional().catch(undefined),
  fixedId: optionalUuidSchema,
  accountId: optionalUuidSchema,
  transferToAccountId: optionalUuidSchema,
  externalPayee: importExternalPayeeSchema,
  receipt: z
    .string()
    .max(5_000_000)
    .refine(isSafeImportReceiptRef, "Comprobante inválido")
    .optional()
    .catch(undefined),
  installments: installmentMetaSchema.optional(),
  isYield: z.boolean().optional(),
  goalMeta: goalSpendMetaSchema.optional(),
}).strip();
export const importTransactionSchema = rejectForbiddenImportRootKeys.pipe(importTransactionObjectSchema);

export const importFixedItemSchema = z.object({
  id: uuidOrGeneratedSchema,
  type: z.enum(["income_fixed", "expense_fixed", "expense_variable", "saving_fixed"]),
  category: z.string().min(1).max(50).default("Otros"),
  concept: z.string().trim().min(1).max(200),
  amount: positiveAmountSchema,
  frequency: z
    .enum([
      "monthly",
      "biweekly",
      "weekly",
      "yearly",
      "one_time",
      "bimonthly",
      "quarterly",
      "fourmonthly",
      "biannual",
    ])
    .default("monthly"),
  active: z.boolean().default(true),
  note: z.string().max(1000).optional(),
  startDate: importDateSchema.optional().transform((v) => v ?? new Date().toISOString()),
  endDate: importDateSchema.optional().transform((v) => v ?? `${new Date().getFullYear() + 5}-12-31T00:00:00.000Z`),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  payDay: z.number().int().min(1).max(31).optional(),
  payWeekDay: z.number().int().min(0).max(6).optional(),
  icon: optionalIconSchema,
  paymentMethod: paymentMethodEnum.optional().catch(undefined),
  accountId: optionalUuidSchema,
});

export const importGoalSchema = z.object({
  id: uuidOrGeneratedSchema,
  name: z.string().trim().min(1).max(100),
  description: z.string().max(2000).optional(),
  target: positiveAmountSchema,
  saved: nonNegativeAmountSchema.default(0),
  emoji: z.string().max(16).default("target"),
  color: z.string().max(50).default("gradient-primary"),
  deadline: importDateSchema.optional(),
  icon: optionalIconSchema,
  purchaseUrl: z
    .string()
    .max(2048)
    .optional()
    .transform((v) => (v ? normalizeSafePurchaseUrl(v) : undefined)),
  contributions: z
    .array(
      z.object({
        id: uuidOrGeneratedSchema,
        date: importDateSchema,
        amount: z.number().finite().max(1e12),
        accountId: optionalUuidSchema,
        txId: optionalUuidSchema,
        sourceGoalId: optionalUuidSchema,
        alreadyDeductedCents: z.number().int().nonnegative().max(1e14).optional(),
      })
    )
    .max(10000)
    .optional(),
  createdAt: importDateSchema.optional(),
  pinned: z.boolean().optional(),
  folderId: optionalUuidSchema,
  achievedAt: importDateSchema.optional(),
  finalizedAt: importDateSchema.optional(),
  surplusDispositions: z.array(importGoalSurplusDispositionSchema).max(1000).optional(),
});

export const importGoalFolderSchema = z.object({
  id: uuidOrGeneratedSchema,
  name: z.string().trim().min(1).max(100),
  color: z.string().max(50).default("gradient-primary"),
  icon: optionalIconSchema,
  parentId: optionalUuidSchema,
  order: z.number().int().nonnegative().default(0),
  createdAt: importDateSchema.optional().transform((v) => v ?? new Date().toISOString()),
});

export const importDebtSchema = z.object({
  id: uuidOrGeneratedSchema,
  person: z.string().trim().min(1).max(100),
  concept: z.string().min(1).max(200).default("Préstamo"),
  amount: positiveAmountSchema,
  date: importDateSchema.optional().transform((v) => v ?? new Date().toISOString()),
  dueDate: importDateSchema.optional(),
  note: z.string().max(1000).optional(),
  icon: optionalIconSchema,
  payments: z
    .array(
      z.object({
        id: uuidOrGeneratedSchema,
        amount: positiveAmountSchema,
        date: importDateSchema.optional().transform((v) => v ?? new Date().toISOString()),
        note: z.string().max(500).optional(),
        paymentMethod: paymentMethodEnum.optional().catch(undefined),
        accountId: optionalUuidSchema,
        transferToAccountId: optionalUuidSchema,
        externalPayee: importExternalPayeeSchema,
        receipt: z
          .string()
          .max(5_000_000)
          .refine(isSafeImportReceiptRef, "Comprobante inválido")
          .optional()
          .catch(undefined),
      })
    )
    .max(1000)
    .default([]),
  accountId: optionalUuidSchema,
  type: z.enum(["me_deben", "yo_debo"]).optional(),
});

export const importBudgetSchema = z.object({
  id: uuidOrGeneratedSchema,
  category: z.string().trim().min(1).max(80),
  amount: positiveAmountSchema,
  period: z.literal("monthly").default("monthly"),
  alertThresholds: z
    .array(z.number().finite().int().min(1).max(500))
    .min(1)
    .max(10)
    .default([80, 100]),
  archived: z.boolean().default(false),
  createdAt: importDateSchema.optional().transform((v) => v ?? new Date().toISOString()),
  updatedAt: importDateSchema.optional().transform((v) => v ?? new Date().toISOString()),
});

export const importChangeLogEntrySchema = z.object({
  id: z.string().uuid(),
  at: importDateSchema,
  entity: z.enum(["transaction", "fixed", "goal", "debt", "budget"]),
  entityId: z.string().uuid(),
  action: z.enum(["create", "update", "delete"]),
  label: z.string().min(1).max(200),
  changes: z
    .array(
      z.object({
        field: z.string().max(50),
        from: z.unknown().optional(),
        to: z.unknown().optional(),
      })
    )
    .max(50)
    .optional(),
});

export const importProfileSchema = z.object({
  name: z.string().max(50).default(""),
  email: z.string().email().max(254).optional(),
  currency: currencyEnum.default("MXN"),
  avatar: optionalIconSchema,
});

export const importThemeSchema = z.enum(["light", "dark", "system"]);
