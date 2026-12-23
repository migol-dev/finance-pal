import type {
  Account,
  CreditCardMeta,
  Denomination,
  InvestmentCompounding,
  InvestmentLiquidity,
  InvestmentMeta,
} from "@/lib/finance";

export const INPUT_CLASS = "min-h-[48px] sm:min-h-[40px] rounded-lg text-sm";
export const SELECT_TRIGGER_CLASS = INPUT_CLASS;

export interface AccountDraft {
  name: string;
  type: Account["type"];
  initialBalance: string;
  currency: string;
  denoms: Denomination[];
  clabe: string;
  bankName: string;
  holderName: string;
  creditLimit: string;
  cutDay: string;
  dueDay: string;
  previousDebt: string;
  creditBalanceSign?: "debt" | "credit";
  last4: string;
  annualRatePct: string;
  liquidity: InvestmentLiquidity;
  compounding: InvestmentCompounding;
  maturityDate: string;
}

function makeBlankDraft(defaultType: Account["type"]): AccountDraft {
  return {
    name: defaultType === "cash" ? "Efectivo" : "",
    type: defaultType,
    initialBalance: "0",
    currency: "MXN",
    denoms: [],
    clabe: "",
    bankName: "",
    holderName: "",
    creditLimit: "",
    cutDay: "",
    dueDay: "",
    previousDebt: "",
    creditBalanceSign: "debt",
    last4: "",
    annualRatePct: "",
    liquidity: "instant",
    compounding: "daily",
    maturityDate: "",
  };
}

function creditDraftFrom(initial: Account) {
  const card = initial.creditCard;
  return {
    creditLimit: card ? String(card.creditLimit) : "",
    cutDay: card ? String(card.cutDay) : "",
    dueDay: card ? String(card.dueDay) : "",
    previousDebt: card ? String(Math.abs(initial.initialBalance ?? 0)) : "",
    creditBalanceSign: ((initial.initialBalance ?? 0) > 0 ? "credit" : "debt") as "debt" | "credit",
    last4: card?.last4 ?? "",
  };
}

function investmentDraftFrom(meta: InvestmentMeta | undefined) {
  return {
    annualRatePct: meta ? String(meta.annualRatePct) : "",
    liquidity: meta?.liquidity ?? "instant",
    compounding: meta?.compounding ?? "daily",
    maturityDate: meta?.maturityDate ?? "",
  };
}

export function makeInitialDraft(
  initial: Account | null,
  defaultType: Account["type"],
): AccountDraft {
  if (!initial) return makeBlankDraft(defaultType);
  return {
    name: initial.name,
    type: initial.type,
    initialBalance: String(initial.initialBalance ?? 0),
    currency: initial.currency ?? "MXN",
    denoms: initial.denominations ?? [],
    clabe: initial.clabe ?? "",
    bankName: initial.bank ?? "",
    holderName: initial.holderName ?? "",
    ...creditDraftFrom(initial),
    ...investmentDraftFrom(initial.investment),
  };
}

function parseNumber(raw: string): number | null {
  if (raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function validateCreditNumbers(draft: AccountDraft): string | null {
  const limit = parseNumber(draft.creditLimit);
  if (limit === null || limit <= 0 || limit > 1e12) {
    return "Ingresa un límite de crédito mayor a 0.";
  }
  const cut = parseNumber(draft.cutDay);
  if (cut === null || !Number.isInteger(cut) || cut < 1 || cut > 31) {
    return "El día de corte debe ser un número entero entre 1 y 31.";
  }
  const due = parseNumber(draft.dueDay);
  if (due === null || !Number.isInteger(due) || due < 1 || due > 31) {
    return "El día límite de pago debe ser un número entero entre 1 y 31.";
  }
  return null;
}

function validateCreditExtras(draft: AccountDraft): string | null {
  const debt = draft.previousDebt.trim() === "" ? 0 : parseNumber(draft.previousDebt);
  if (debt === null || debt < 0) {
    return "La deuda actual previa debe ser un número mayor o igual a 0.";
  }
  const last4 = draft.last4.trim();
  if (last4 && !/^\d{4}$/.test(last4)) {
    return "Últimos 4 dígitos: ingresa exactamente 4 números.";
  }
  return null;
}

function validateInvestmentDraft(draft: AccountDraft): string | null {
  const rate = parseNumber(draft.annualRatePct);
  if (rate === null || rate < 0 || rate > 100) {
    return "La tasa anual debe estar entre 0 y 100.";
  }
  if (draft.liquidity === "term" && !draft.maturityDate) {
    return "Selecciona la fecha de vencimiento.";
  }
  if (draft.liquidity === "term" && !/^\d{4}-\d{2}-\d{2}$/.test(draft.maturityDate)) {
    return "La fecha de vencimiento no es válida.";
  }
  return null;
}

export function validateAccountTypeFields(draft: AccountDraft): string | null {
  if (draft.type === "credit_card") {
    return validateCreditNumbers(draft) ?? validateCreditExtras(draft);
  }
  if (draft.type === "investment") return validateInvestmentDraft(draft);
  return null;
}

export interface AccountTypePayload {
  initialBalance: number;
  creditCard?: CreditCardMeta;
  investment?: InvestmentMeta;
}

function buildCreditPayload(draft: AccountDraft, initial: Account | null): AccountTypePayload {
  const last4 = draft.last4.trim();
  const debt = parseNumber(draft.previousDebt) ?? 0;
  const keepPositive =
    draft.creditBalanceSign === "credit" ||
    (draft.creditBalanceSign === undefined && (initial?.initialBalance ?? 0) > 0);
  const initialBalance = debt === 0 ? 0 : keepPositive ? Math.abs(debt) : -Math.abs(debt);
  return {
    initialBalance,
    creditCard: {
      creditLimit: parseNumber(draft.creditLimit) ?? 0,
      cutDay: Math.floor(parseNumber(draft.cutDay) ?? 1),
      dueDay: Math.floor(parseNumber(draft.dueDay) ?? 1),
      ...(last4 ? { last4 } : {}),
    },
  };
}

function buildInvestmentPayload(
  draft: AccountDraft,
  fallbackBalance: number,
  initial: Account | null,
): AccountTypePayload {
  const lastYieldCreditedAt =
    initial?.investment?.lastYieldCreditedAt ??
    (!initial ? new Date().toISOString() : undefined);
  return {
    initialBalance: fallbackBalance,
    investment: {
      annualRatePct: parseNumber(draft.annualRatePct) ?? 0,
      liquidity: draft.liquidity,
      compounding: draft.compounding,
      ...(draft.liquidity === "term" && draft.maturityDate
        ? { maturityDate: draft.maturityDate }
        : {}),
      ...(lastYieldCreditedAt ? { lastYieldCreditedAt } : {}),
    },
  };
}

export function resolveTypePayload(
  draft: AccountDraft,
  fallbackBalance: number,
  initial: Account | null,
): AccountTypePayload {
  if (draft.type === "credit_card") return buildCreditPayload(draft, initial);
  if (draft.type === "investment") {
    return buildInvestmentPayload(draft, fallbackBalance, initial);
  }
  return { initialBalance: fallbackBalance };
}
