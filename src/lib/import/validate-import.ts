import { z } from "zod";
import type {
  Account,
  Budget,
  ChangeLogEntry,
  Debt,
  FixedItem,
  Goal,
  GoalFolder,
  ThemeMode,
  Transaction,
  UserProfile,
} from "@/lib/finance";
import { isObj, migrateImported } from "@/lib/sanitizers";
import {
  MAX_ENTITY_COUNTS,
  importAccountSchema,
  importBudgetSchema,
  importChangeLogEntrySchema,
  importDebtSchema,
  importFixedItemSchema,
  importGoalFolderSchema,
  importGoalSchema,
  importProfileSchema,
  importThemeSchema,
  importTransactionSchema,
  safeParseImportJson,
} from "./schemas";

export interface ValidatedImportData {
  fixedItems?: FixedItem[];
  transactions?: Transaction[];
  accounts?: Account[];
  goals?: Goal[];
  goalFolders?: GoalFolder[];
  debts?: Debt[];
  budgets?: Budget[];
  changeLog?: ChangeLogEntry[];
  theme?: ThemeMode;
  profile?: UserProfile;
}

export type ParseImportResult =
  | { ok: true; data: ValidatedImportData; warnings: string[] }
  | { ok: false; error: string };

const ARRAY_LIMIT_KEYS: Array<keyof typeof MAX_ENTITY_COUNTS> = [
  "accounts",
  "transactions",
  "fixedItems",
  "goals",
  "goalFolders",
  "debts",
  "budgets",
  "changeLog",
];

function checkArrayLimits(data: Record<string, unknown>): string | null {
  for (const key of ARRAY_LIMIT_KEYS) {
    const val = data[key];
    if (Array.isArray(val) && val.length > MAX_ENTITY_COUNTS[key]) {
      return `El archivo excede el límite máximo de registros permitido (${key}).`;
    }
  }
  return null;
}

function validateArrayWithSchema<T>(
  rawList: unknown,
  schema: z.ZodType<T>,
  entityLabel: string,
  warnings: string[]
): T[] | undefined {
  if (!Array.isArray(rawList)) return undefined;
  const valid: T[] = [];
  let dropped = 0;
  for (const item of rawList) {
    const res = schema.safeParse(item);
    if (res.success) {
      valid.push(res.data);
    } else {
      dropped++;
    }
  }
  if (dropped > 0) {
    warnings.push(`Se omitieron ${dropped} registro(s) inválidos en ${entityLabel}.`);
  }
  return valid;
}

function normalizeFixedFrequency(rawList: unknown): unknown {
  if (!Array.isArray(rawList)) return rawList;
  return rawList.map((item) => {
    if (!isObj(item)) return item;
    if (item.frequency === "annual") return { ...item, frequency: "yearly" };
    return item;
  });
}

function buildValidatedPayload(
  raw: Record<string, unknown>,
  warnings: string[]
): ValidatedImportData {
  const accounts = validateArrayWithSchema(raw.accounts, importAccountSchema, "cuentas", warnings);
  const transactions = validateArrayWithSchema(
    raw.transactions,
    importTransactionSchema,
    "movimientos",
    warnings
  );
  const fixedItems = validateArrayWithSchema(
    normalizeFixedFrequency(raw.fixedItems),
    importFixedItemSchema,
    "conceptos fijos",
    warnings
  );
  const goals = validateArrayWithSchema(raw.goals, importGoalSchema, "metas", warnings);
  const goalFolders = validateArrayWithSchema(
    raw.goalFolders,
    importGoalFolderSchema,
    "carpetas",
    warnings
  );
  const debts = validateArrayWithSchema(raw.debts, importDebtSchema, "deudas", warnings);
  const budgets = validateArrayWithSchema(
    raw.budgets,
    importBudgetSchema,
    "presupuestos",
    warnings
  );
  const changeLog = validateArrayWithSchema(
    raw.changeLog,
    importChangeLogEntrySchema,
    "historial",
    warnings
  );

  const themeParsed = raw.theme !== undefined ? importThemeSchema.safeParse(raw.theme) : null;
  const profileParsed = raw.profile != null ? importProfileSchema.safeParse(raw.profile) : null;

  return {
    accounts: accounts as Account[] | undefined,
    transactions: transactions as Transaction[] | undefined,
    fixedItems: fixedItems as FixedItem[] | undefined,
    goals: goals as Goal[] | undefined,
    goalFolders: goalFolders as GoalFolder[] | undefined,
    debts: debts as Debt[] | undefined,
    budgets: budgets as Budget[] | undefined,
    changeLog: changeLog as ChangeLogEntry[] | undefined,
    theme: themeParsed?.success ? themeParsed.data : undefined,
    profile: profileParsed?.success ? (profileParsed.data as UserProfile) : undefined,
  };
}

export function parseAndValidateImport(json: string): ParseImportResult {
  const parsedRes = safeParseImportJson(json);
  if (!parsedRes.ok) return parsedRes;

  const root = parsedRes.data;
  if (!isObj(root) && !isObj((root as Record<string, unknown>)?.data)) {
    return { ok: false, error: "Formato inválido: se esperaba un objeto JSON" };
  }

  const rootObj = root as Record<string, unknown>;
  if (rootObj.app && rootObj.app !== "finance-pal" && rootObj.app !== "migol-finanzas") {
    return { ok: false, error: "Este archivo no pertenece a Finance Pal." };
  }

  const { data: migratedRaw, warnings } = migrateImported(rootObj);
  if (!isObj(migratedRaw)) {
    return { ok: false, error: "Formato inválido en el contenido del respaldo." };
  }

  const limitError = checkArrayLimits(migratedRaw);
  if (limitError) {
    return { ok: false, error: limitError };
  }

  const validated = buildValidatedPayload(migratedRaw, warnings);
  return { ok: true, data: validated, warnings };
}
