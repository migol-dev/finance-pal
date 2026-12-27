import {
    FixedItem, Transaction, Goal, GoalFolder, Debt, DebtPayment,
    GoalAccountRelease, GoalSpendMeta, GoalSurplusDisposition,
    ChangeLogEntry, ChangeAction, ChangeEntity, IconRef,
    Account, Currency, UserProfile,
    CreditCardMeta, InvestmentMeta, InstallmentMeta,
    NotificationPreferences, DEFAULT_NOTIFICATION_PREFS, NotificationRepeatFrequency
} from "@/lib/finance";
import { validationSchemas } from '@/lib/validators';
import { CURRENT_SCHEMA_VERSION } from '@/lib/schema-migrations';
import { isSafeImageSource, normalizeSafePurchaseUrl } from '@/lib/url-safety';

export { CURRENT_SCHEMA_VERSION as SCHEMA_VERSION };

/* ─────────────────────────────  Identificadores y Diff  ───────────────────────────── */

export function generateSecureId(): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    // Fallback for environments without crypto.randomUUID
    const array = new Uint8Array(16);
    crypto.getRandomValues(array);
    array[6] = (array[6] & 0x0f) | 0x40; // version 4
    array[8] = (array[8] & 0x3f) | 0x80; // variant 10
    const hex = Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUUID(s: string): boolean {
    return UUID_RE.test(s);
}

export function diffFields<T>(prev: T, next: Partial<T>): { field: string; from?: unknown; to?: unknown }[] {
    const out: { field: string; from?: unknown; to?: unknown }[] = [];
    const prevRecord = prev as Record<string, unknown>;
    const nextRecord = next as Record<string, unknown>;
    for (const k of Object.keys(nextRecord)) {
        if (k === "id") continue;
        const a = prevRecord[k];
        const b = nextRecord[k];
        if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ field: k, from: a, to: b });
    }
    return out;
}

export function logEntry(
    entity: ChangeEntity,
    entityId: string,
    action: ChangeAction,
    label: string,
    changes?: { field: string; from?: unknown; to?: unknown }[]
): ChangeLogEntry {
    return { id: generateSecureId(), at: new Date().toISOString(), entity, entityId, action, label, changes };
}

/* ─────────────────────────────  Validadores Zod  ───────────────────────────── */

export function validateEntityData<T>(
    schemaKey: keyof typeof validationSchemas,
    data: unknown
): { success: true; data: T } | { success: false; error: string } {
    const schema = validationSchemas[schemaKey];
    const result = schema.safeParse(data);
    if (result.success) return { success: true, data: result.data as unknown as T };
    const issues = result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
    return { success: false, error: `Validation failed: ${issues}` };
}

export function validateAndThrow<T>(schemaKey: keyof typeof validationSchemas, data: unknown): T {
    const result = validateEntityData<T>(schemaKey, data);
    if (!result.success) throw new Error(result.error);
    return result.data;
}

/* ─────────────────────────────  Limpiadores para exportación  ───────────────────────────── */

export function sanitizeAccountForExport(account: Account, opts: { excludeBankDetails?: boolean }): Account {
    if (!opts.excludeBankDetails) return account;
    return {
        ...account,
        clabe: undefined,
        bank: undefined,
        holderName: undefined,
        creditCard: account.creditCard
            ? { ...account.creditCard, last4: undefined }
            : undefined,
    };
}

export function sanitizeTransactionForExport(
    tx: Transaction,
    opts: { excludeReceipts?: boolean; excludeBankDetails?: boolean }
): Transaction {
    const result = { ...tx };
    if (opts.excludeReceipts) {
        result.receipt = undefined;
    }
    if (opts.excludeBankDetails) {
        result.externalPayee = undefined;
    }
    return result;
}

export function sanitizeDebtPaymentForExport(
    payment: DebtPayment,
    opts: { excludeBankDetails?: boolean }
): DebtPayment {
    if (!opts.excludeBankDetails) return payment;
    return {
        ...payment,
        externalPayee: undefined,
    };
}

export function sanitizeProfileForExport(profile: UserProfile, opts: { excludeEmail?: boolean }): UserProfile {
    if (!opts.excludeEmail) return profile;
    return {
        ...profile,
        email: undefined,
    };
}

/* ─────────────────────────────  Type Guards  ───────────────────────────── */

export const isStr = (v: unknown): v is string => typeof v === "string";
export const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
export const isBool = (v: unknown): v is boolean => typeof v === "boolean";
export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function inSet<T extends string>(set: readonly T[], v: unknown): v is T {
    return typeof v === "string" && (set as readonly string[]).includes(v);
}

/* ─────────────────────────────  Sanitizadores de entidad  ───────────────────────────── */

export function sanitizeIcon(v: unknown): IconRef | undefined {
    if (!isObj(v) || !isStr(v.value)) return undefined;
    const value = v.value;

    if (v.kind === "icon") {
        return value.length >= 1 && value.length <= 40 ? { kind: "icon", value } : undefined;
    }
    if (v.kind === "emoji") {
        return value.length >= 1 && value.length <= 16 ? { kind: "emoji", value } : undefined;
    }
    if (v.kind === "image") {
        return isSafeImageSource(value) ? { kind: "image", value } : undefined;
    }
    return undefined;
}

export function sanitizeFixed(raw: unknown): FixedItem | null {
    if (!isObj(raw) || !isStr(raw.concept) || !isNum(raw.amount)) return null;
    const types = ["income_fixed", "expense_fixed", "expense_variable", "saving_fixed"] as const;
    const freqs = ["monthly", "biweekly", "weekly", "yearly", "one_time", "bimonthly", "quarterly", "fourmonthly", "biannual"] as const;
    const prios = ["low", "medium", "high"] as const;
    const pays = ["cash", "transfer", "card", "other"] as const;
    const rawFreq = raw.frequency === "annual" ? "yearly" : raw.frequency;
    return {
        id: isStr(raw.id) && isValidUUID(raw.id) ? raw.id : generateSecureId(),
        type: inSet(types, raw.type) ? raw.type : "expense_fixed",
        category: isStr(raw.category) ? raw.category : "Otros",
        concept: raw.concept,
        amount: raw.amount,
        frequency: inSet(freqs, rawFreq) ? rawFreq : "monthly",
        active: isBool(raw.active) ? raw.active : true,
        note: isStr(raw.note) ? raw.note : undefined,
        startDate: isStr(raw.startDate) ? raw.startDate : new Date().toISOString(),
        endDate: isStr(raw.endDate) ? raw.endDate : `${new Date().getFullYear() + 5}-12-31T00:00:00.000Z`,
        priority: inSet(prios, raw.priority) ? raw.priority : "medium",
        payDay: isNum(raw.payDay) ? raw.payDay : undefined,
        payWeekDay: isNum(raw.payWeekDay) ? raw.payWeekDay : undefined,
        icon: sanitizeIcon(raw.icon),
        paymentMethod: inSet(pays, raw.paymentMethod) ? raw.paymentMethod : undefined,
        accountId: isStr(raw.accountId) && isValidUUID(raw.accountId) ? raw.accountId : undefined,
    };
}

export function sanitizeTx(raw: unknown): Transaction | null {
    if (!isObj(raw) || !isStr(raw.concept) || !isNum(raw.amount)) return null;
    const types = ["income", "expense", "saving", "transfer"] as const;
    const pays = ["cash", "transfer", "card", "other"] as const;
    return {
        id: isStr(raw.id) && isValidUUID(raw.id) ? raw.id : generateSecureId(),
        type: inSet(types, raw.type) ? raw.type : "expense",
        category: isStr(raw.category) ? raw.category : "Otros",
        concept: raw.concept,
        amount: raw.amount,
        date: isStr(raw.date) ? raw.date : new Date().toISOString(),
        note: isStr(raw.note) ? raw.note : undefined,
        icon: sanitizeIcon(raw.icon),
        paymentMethod: inSet(pays, raw.paymentMethod) ? raw.paymentMethod : undefined,
        fixedId: isStr(raw.fixedId) && isValidUUID(raw.fixedId) ? raw.fixedId : undefined,
        accountId: isStr(raw.accountId) && isValidUUID(raw.accountId) ? raw.accountId : undefined,
        transferToAccountId: isStr(raw.transferToAccountId) && isValidUUID(raw.transferToAccountId) ? raw.transferToAccountId : undefined,
        externalPayee: isObj(raw.externalPayee)
            ? {
                clabe: isStr(raw.externalPayee.clabe) ? raw.externalPayee.clabe : undefined,
                bank: isStr(raw.externalPayee.bank) ? raw.externalPayee.bank : undefined,
                name: isStr(raw.externalPayee.name) ? raw.externalPayee.name : undefined,
            }
            : undefined,
        receipt: isStr(raw.receipt) ? raw.receipt : undefined,
        installments: sanitizeInstallmentMeta(raw.installments),
        isYield: isBool(raw.isYield) ? raw.isYield : undefined,
        goalMeta: sanitizeGoalSpendMeta(raw.goalMeta),
    };
}

export function sanitizeGoalAccountReleases(raw: unknown): GoalAccountRelease[] {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((r): r is Record<string, unknown> => isObj(r) && isStr(r.accountId) && isValidUUID(r.accountId) && isNum(r.cents) && r.cents > 0)
        .map((r) => ({ accountId: r.accountId as string, cents: Math.round(r.cents as number) }))
        .slice(0, 50);
}

export function sanitizeGoalSpendMeta(raw: unknown): GoalSpendMeta | undefined {
    if (!isObj(raw)) return undefined;
    if (!isStr(raw.goalId) || !isValidUUID(raw.goalId)) return undefined;
    if (!isNum(raw.fundedCents) || raw.fundedCents < 0 || raw.fundedCents > 1e14) return undefined;
    return {
        goalId: raw.goalId,
        fundedCents: Math.round(raw.fundedCents),
        accountReleases: sanitizeGoalAccountReleases(raw.accountReleases),
        countInBudget: isBool(raw.countInBudget) ? raw.countInBudget : undefined,
        linkedCardPaymentTxId: isStr(raw.linkedCardPaymentTxId) && isValidUUID(raw.linkedCardPaymentTxId)
            ? raw.linkedCardPaymentTxId
            : undefined,
        linkedCardPaymentTxIds: Array.isArray(raw.linkedCardPaymentTxIds)
            ? raw.linkedCardPaymentTxIds
                .filter((id): id is string => isStr(id) && isValidUUID(id))
                .slice(0, 50)
            : undefined,
    };
}

export function sanitizeGoalSurplusDispositions(raw: unknown): GoalSurplusDisposition[] | undefined {
    if (!Array.isArray(raw)) return undefined;
    return raw
        .filter((d): d is Record<string, unknown> => isObj(d) && isStr(d.date) && isNum(d.amountCents) && d.amountCents > 0 && (d.kind === "return_to_account" || d.kind === "transfer_to_goal"))
        .map((d) => ({
            id: isStr(d.id) && isValidUUID(d.id) ? d.id : generateSecureId(),
            date: d.date as string,
            kind: d.kind as "return_to_account" | "transfer_to_goal",
            amountCents: Math.round(d.amountCents as number),
            accountId: isStr(d.accountId) && isValidUUID(d.accountId) ? d.accountId : undefined,
            targetGoalId: isStr(d.targetGoalId) && isValidUUID(d.targetGoalId) ? d.targetGoalId : undefined,
            targetContributionId: isStr(d.targetContributionId) && isValidUUID(d.targetContributionId) ? d.targetContributionId : undefined,
            accountReleases: Array.isArray(d.accountReleases) ? sanitizeGoalAccountReleases(d.accountReleases) : undefined,
        }))
        .slice(0, 1000);
}

export function sanitizeCreditCardMeta(raw: unknown): CreditCardMeta | undefined {
    if (!isObj(raw)) return undefined;
    const creditLimit = raw.creditLimit;
    const cutDay = raw.cutDay;
    const dueDay = raw.dueDay;
    if (!isNum(creditLimit) || creditLimit <= 0 || creditLimit > 1e12) return undefined;
    if (!isNum(cutDay) || !Number.isInteger(cutDay) || cutDay < 1 || cutDay > 31) return undefined;
    if (!isNum(dueDay) || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return undefined;
    const last4 = isStr(raw.last4) && /^\d{4}$/.test(raw.last4) ? raw.last4 : undefined;
    return { creditLimit, cutDay, dueDay, last4 };
}

export function sanitizeInvestmentMeta(raw: unknown): InvestmentMeta | undefined {
    if (!isObj(raw) || !isNum(raw.annualRatePct)) return undefined;
    const annualRatePct = Math.min(100, Math.max(0, raw.annualRatePct));
    const liquidity = raw.liquidity === "term" ? "term" : "instant";
    const compounding = inSet(["daily", "monthly", "at_maturity"] as const, raw.compounding)
        ? raw.compounding
        : "daily";
    const maturityDate =
        liquidity === "term" && isStr(raw.maturityDate) && /^\d{4}-\d{2}-\d{2}$/.test(raw.maturityDate)
            ? raw.maturityDate
            : undefined;
    const lastYieldCreditedAt =
        isStr(raw.lastYieldCreditedAt) && !Number.isNaN(Date.parse(raw.lastYieldCreditedAt))
            ? raw.lastYieldCreditedAt
            : undefined;
    return { annualRatePct, liquidity, compounding, maturityDate, lastYieldCreditedAt };
}

export function sanitizeInstallmentMeta(raw: unknown): InstallmentMeta | undefined {
    if (!isObj(raw)) return undefined;
    const months = raw.months;
    const totalAmount = raw.totalAmount;
    if (!isNum(months) || !Number.isInteger(months) || months < 2 || months > 60) return undefined;
    if (!isNum(totalAmount) || totalAmount <= 0 || totalAmount > 1e12) return undefined;
    if (!isStr(raw.firstBillingMonth) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw.firstBillingMonth)) return undefined;
    const alreadyPaidCount =
        isNum(raw.alreadyPaidCount) && Number.isInteger(raw.alreadyPaidCount) && raw.alreadyPaidCount >= 0
            ? raw.alreadyPaidCount
            : undefined;
    if (alreadyPaidCount !== undefined && alreadyPaidCount >= months) return undefined;
    const settledEarlyAt =
        isStr(raw.settledEarlyAt) && /^\d{4}-\d{2}-\d{2}$/.test(raw.settledEarlyAt)
            ? raw.settledEarlyAt
            : undefined;
    return {
        months,
        totalAmount,
        alreadyPaidCount,
        firstBillingMonth: raw.firstBillingMonth,
        settledEarlyAt,
    };
}

export function sanitizeGoal(raw: unknown): Goal | null {
    if (!isObj(raw) || !isStr(raw.name) || !isNum(raw.target)) return null;
    const rawList: unknown[] = Array.isArray(raw.contributions) ? raw.contributions : [];
    const contributions = Array.isArray(raw.contributions)
        ? rawList
            .filter((c): c is Record<string, unknown> => isObj(c) && isNum(c.amount) && isStr(c.date))
            .map((c) => ({
                id: isStr(c.id) && isValidUUID(c.id) ? c.id : generateSecureId(),
                date: c.date as string,
                amount: c.amount as number,
                accountId: isStr(c.accountId) && isValidUUID(c.accountId) ? c.accountId : undefined,
                txId: isStr(c.txId) && isValidUUID(c.txId) ? c.txId : undefined,
                sourceGoalId: isStr(c.sourceGoalId) && isValidUUID(c.sourceGoalId) ? c.sourceGoalId : undefined,
                alreadyDeductedCents: isNum(c.alreadyDeductedCents) && c.alreadyDeductedCents >= 0 ? Math.round(c.alreadyDeductedCents) : undefined,
            }))
        : undefined;
    const folderId = isStr(raw.folderId) ? raw.folderId : isStr(raw.folder_id) ? raw.folder_id : undefined;
    return {
        id: isStr(raw.id) && isValidUUID(raw.id) ? raw.id : generateSecureId(),
        name: raw.name,
        description: isStr(raw.description) ? raw.description.slice(0, 2000) : undefined,
        target: raw.target,
        saved: isNum(raw.saved) ? raw.saved : 0,
        emoji: isStr(raw.emoji) ? raw.emoji : "🎯",
        color: isStr(raw.color) ? raw.color : "gradient-primary",
        deadline: isStr(raw.deadline) ? raw.deadline : undefined,
        icon: sanitizeIcon(raw.icon),
        purchaseUrl: isStr(raw.purchaseUrl) ? normalizeSafePurchaseUrl(raw.purchaseUrl) : undefined,
        contributions,
        createdAt: isStr(raw.createdAt) ? raw.createdAt : undefined,
        pinned: isBool(raw.pinned) ? raw.pinned : undefined,
        folderId: folderId && isValidUUID(folderId) ? folderId : undefined,
        achievedAt: isStr(raw.achievedAt) && !Number.isNaN(Date.parse(raw.achievedAt)) ? raw.achievedAt : undefined,
        finalizedAt: isStr(raw.finalizedAt) && !Number.isNaN(Date.parse(raw.finalizedAt)) ? raw.finalizedAt : undefined,
        surplusDispositions: sanitizeGoalSurplusDispositions(raw.surplusDispositions),
    } as Goal;
}

export function sanitizeGoalFolder(raw: unknown): GoalFolder | null {
    if (!isObj(raw) || !isStr(raw.name)) return null;
    return {
        id: isStr(raw.id) && isValidUUID(raw.id) ? raw.id : generateSecureId(),
        name: raw.name,
        color: isStr(raw.color) ? raw.color : "gradient-primary",
        icon: sanitizeIcon(raw.icon),
        parentId: isStr(raw.parentId) && isValidUUID(raw.parentId) ? raw.parentId : undefined,
        order: isNum(raw.order) ? raw.order : 0,
        createdAt: isStr(raw.createdAt) ? raw.createdAt : new Date().toISOString(),
    } as GoalFolder;
}

export function sanitizeDebt(raw: unknown): Debt | null {
    if (!isObj(raw) || !isStr(raw.person) || !isNum(raw.amount)) return null;
    const pays = ["cash", "transfer", "card", "other"] as const;
    const rawPayments: unknown[] = Array.isArray(raw.payments) ? raw.payments : [];
    const payments: DebtPayment[] = Array.isArray(raw.payments)
        ? rawPayments
            .filter((p): p is Record<string, unknown> => isObj(p) && isNum(p.amount))
            .map((p) => ({
                id: isStr(p.id) && isValidUUID(p.id) ? p.id : generateSecureId(),
                amount: p.amount as number,
                date: isStr(p.date) ? p.date : new Date().toISOString(),
                note: isStr(p.note) ? p.note : undefined,
                paymentMethod: inSet(pays, p.paymentMethod) ? p.paymentMethod : undefined,
                accountId: isStr(p.accountId) && isValidUUID(p.accountId) ? p.accountId : undefined,
                transferToAccountId: isStr(p.transferToAccountId) && isValidUUID(p.transferToAccountId) ? p.transferToAccountId : undefined,
                externalPayee: isObj(p.externalPayee)
                    ? {
                        clabe: isStr(p.externalPayee.clabe) ? p.externalPayee.clabe : undefined,
                        bank: isStr(p.externalPayee.bank) ? p.externalPayee.bank : undefined,
                        name: isStr(p.externalPayee.name) ? p.externalPayee.name : undefined,
                    }
                    : undefined,
                receipt: isStr(p.receipt) ? p.receipt : undefined,
            }))
        : [];
    return {
        id: isStr(raw.id) && isValidUUID(raw.id) ? raw.id : generateSecureId(),
        person: raw.person,
        concept: isStr(raw.concept) ? raw.concept : "Préstamo",
        amount: raw.amount,
        date: isStr(raw.date) ? raw.date : new Date().toISOString(),
        dueDate: isStr(raw.dueDate) ? raw.dueDate : undefined,
        note: isStr(raw.note) ? raw.note : undefined,
        icon: sanitizeIcon(raw.icon),
        payments,
        accountId: isStr(raw.accountId) && isValidUUID(raw.accountId) ? raw.accountId : undefined,
        type: raw.type === "yo_debo" || raw.type === "me_deben" ? raw.type : undefined,
    } as Debt;
}

export function sanitizeAccount(raw: unknown): Account | null {
    if (!isObj(raw) || !isStr(raw.name)) return null;
    const types = ["bank", "cash", "credit_card", "investment", "other"] as const;
    const rawDenoms: unknown[] = Array.isArray(raw.denominations) ? raw.denominations : [];
    const denoms = Array.isArray(raw.denominations)
        ? rawDenoms
            .filter((d): d is Record<string, unknown> => isObj(d) && isNum(d.value) && isNum(d.count))
            .map((d) => ({
                value: d.value as number,
                count: d.count as number,
                kind: d.kind === "coin" ? "coin" : "bill",
            }))
        : undefined;
    return {
        id: isStr(raw.id) && isValidUUID(raw.id) ? raw.id : generateSecureId(),
        name: raw.name,
        type: inSet(types, raw.type) ? raw.type : "bank",
        initialBalance: isNum(raw.initialBalance) ? raw.initialBalance : 0,
        currency: isStr(raw.currency) ? raw.currency : undefined,
        denominations: denoms,
        clabe: isStr(raw.clabe) ? raw.clabe : undefined,
        bank: isStr(raw.bank) ? raw.bank : undefined,
        holderName: isStr(raw.holderName) ? raw.holderName : undefined,
        creditCard: sanitizeCreditCardMeta(raw.creditCard),
        investment: sanitizeInvestmentMeta(raw.investment),
    } as Account;
}

export function sanitizeProfile(raw: unknown): UserProfile {
    const currencies: Currency[] = ["MXN", "USD", "EUR", "COP", "ARS", "CLP", "PEN", "BRL"];
    if (!isObj(raw)) return { name: "", currency: "MXN" };
    return {
        name: isStr(raw.name) ? raw.name : "",
        email: isStr(raw.email) ? raw.email : undefined,
        currency: currencies.includes(raw.currency as Currency) ? (raw.currency as Currency) : "MXN",
        avatar: sanitizeIcon(raw.avatar),
    };
}

const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const REPEAT_FREQS = ["daily", "every_3_days", "weekly", "once"] as const;

function sanitizeDaysArray(raw: unknown, fallback: number[]): number[] {
    if (!Array.isArray(raw)) return [...fallback];
    const cleaned = Array.from(
        new Set(
            raw
                .filter((x) => typeof x === "number" || (typeof x === "string" && x.trim() !== ""))
                .map((x) => Math.round(Number(x)))
                .filter((n) => Number.isInteger(n) && n >= 0 && n <= 60)
        )
    ).sort((a, b) => b - a);
    return cleaned.slice(0, 20);
}

export function sanitizeNotificationPrefs(raw: unknown): NotificationPreferences {
    if (!isObj(raw)) return { ...DEFAULT_NOTIFICATION_PREFS, quietHours: { ...DEFAULT_NOTIFICATION_PREFS.quietHours } };
    const qh = isObj(raw.quietHours) ? raw.quietHours : {};
    const start = isStr(qh.start) && TIME_HHMM_RE.test(qh.start) ? qh.start : DEFAULT_NOTIFICATION_PREFS.quietHours.start;
    const end = isStr(qh.end) && TIME_HHMM_RE.test(qh.end) ? qh.end : DEFAULT_NOTIFICATION_PREFS.quietHours.end;
    const preferredTime =
        isStr(raw.preferredTime) && TIME_HHMM_RE.test(raw.preferredTime)
            ? raw.preferredTime
            : DEFAULT_NOTIFICATION_PREFS.preferredTime;

    const tol = isNum(raw.behindPaceTolerancePct)
        ? Math.min(50, Math.max(1, raw.behindPaceTolerancePct))
        : DEFAULT_NOTIFICATION_PREFS.behindPaceTolerancePct;

    return {
        enabled: isBool(raw.enabled) ? raw.enabled : DEFAULT_NOTIFICATION_PREFS.enabled,
        pushEnabled: isBool(raw.pushEnabled) ? raw.pushEnabled : DEFAULT_NOTIFICATION_PREFS.pushEnabled,
        localEnabled: isBool(raw.localEnabled) ? raw.localEnabled : DEFAULT_NOTIFICATION_PREFS.localEnabled,
        inAppToastEnabled: isBool(raw.inAppToastEnabled) ? raw.inAppToastEnabled : DEFAULT_NOTIFICATION_PREFS.inAppToastEnabled,
        goalDeadlineReminders: isBool(raw.goalDeadlineReminders)
            ? raw.goalDeadlineReminders
            : Array.isArray(raw.upcomingDays)
                ? raw.upcomingDays.length > 0
                : DEFAULT_NOTIFICATION_PREFS.goalDeadlineReminders,
        upcomingDays: sanitizeDaysArray(raw.upcomingDays, DEFAULT_NOTIFICATION_PREFS.upcomingDays),
        overdueAlert: isBool(raw.overdueAlert) ? raw.overdueAlert : DEFAULT_NOTIFICATION_PREFS.overdueAlert,
        overdueRepeat: inSet(REPEAT_FREQS, raw.overdueRepeat)
            ? (raw.overdueRepeat as NotificationRepeatFrequency)
            : DEFAULT_NOTIFICATION_PREFS.overdueRepeat,
        behindPaceAlert: isBool(raw.behindPaceAlert) ? raw.behindPaceAlert : DEFAULT_NOTIFICATION_PREFS.behindPaceAlert,
        behindPaceRepeat: inSet(REPEAT_FREQS, raw.behindPaceRepeat)
            ? (raw.behindPaceRepeat as NotificationRepeatFrequency)
            : DEFAULT_NOTIFICATION_PREFS.behindPaceRepeat,
        behindPaceTolerancePct: tol,
        fixedItemReminders: isBool(raw.fixedItemReminders) ? raw.fixedItemReminders : DEFAULT_NOTIFICATION_PREFS.fixedItemReminders,
        notifyFixedExpenses: isBool(raw.notifyFixedExpenses) ? raw.notifyFixedExpenses : DEFAULT_NOTIFICATION_PREFS.notifyFixedExpenses,
        notifyFixedIncomes: isBool(raw.notifyFixedIncomes) ? raw.notifyFixedIncomes : DEFAULT_NOTIFICATION_PREFS.notifyFixedIncomes,
        notifyFixedSavings: isBool(raw.notifyFixedSavings) ? raw.notifyFixedSavings : DEFAULT_NOTIFICATION_PREFS.notifyFixedSavings,
        fixedUpcomingDays: sanitizeDaysArray(raw.fixedUpcomingDays, DEFAULT_NOTIFICATION_PREFS.fixedUpcomingDays),
        skipIfAlreadyRecorded: isBool(raw.skipIfAlreadyRecorded)
            ? raw.skipIfAlreadyRecorded
            : DEFAULT_NOTIFICATION_PREFS.skipIfAlreadyRecorded,
        preferredTime,
        quietHoursEnabled: isBool(raw.quietHoursEnabled) ? raw.quietHoursEnabled : DEFAULT_NOTIFICATION_PREFS.quietHoursEnabled,
        quietHours: { start, end },
        soundEnabled: isBool(raw.soundEnabled) ? raw.soundEnabled : DEFAULT_NOTIFICATION_PREFS.soundEnabled,
        vibrationEnabled: isBool(raw.vibrationEnabled) ? raw.vibrationEnabled : DEFAULT_NOTIFICATION_PREFS.vibrationEnabled,
        hideAmountsInNotifications: isBool(raw.hideAmountsInNotifications)
            ? raw.hideAmountsInNotifications
            : DEFAULT_NOTIFICATION_PREFS.hideAmountsInNotifications,
        budgetAlertsEnabled: isBool(raw.budgetAlertsEnabled)
            ? raw.budgetAlertsEnabled
            : DEFAULT_NOTIFICATION_PREFS.budgetAlertsEnabled,
        creditCardReminders: isBool(raw.creditCardReminders)
            ? raw.creditCardReminders
            : DEFAULT_NOTIFICATION_PREFS.creditCardReminders,
        creditCardUpcomingDays: sanitizeCreditUpcomingDays(raw.creditCardUpcomingDays),
    };
}

function sanitizeCreditUpcomingDays(raw: unknown): number[] {
    const fallback = DEFAULT_NOTIFICATION_PREFS.creditCardUpcomingDays ?? [5, 2, 0];
    if (!Array.isArray(raw)) return [...fallback];
    const cleaned = Array.from(
        new Set(
            raw
                .map((x) => (typeof x === "number" ? x : Number(x)))
                .filter((n) => Number.isInteger(n) && n >= 0 && n <= 30)
        )
    ).sort((a, b) => b - a);
    return cleaned.slice(0, 20);
}

/* ─────────────────────────────  Normalizadores de importación  ───────────────────────────── */

const DANGEROUS_IMPORT_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Normalize keys from old app: Spanish → English, snake_case → camelCase, and coerce string numbers */
export function normalizeImportKeys(obj: unknown): unknown {
    if (obj === null || obj === undefined || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) return obj.map(normalizeImportKeys);
    const record = obj as Record<string, unknown>;
    const keyMap: Record<string, string> = {
        cuentas: "accounts", movimientos: "transactions", metas: "goals",
        carpetas_metas: "goalFolders",
        deudas: "debts", fijos: "fixedItems", conceptos: "fixedItems",
        historial: "changeLog", perfil: "profile", tema: "theme",
        initial_balance: "initialBalance", holder_name: "holderName",
        account_id: "accountId", fixed_id: "fixedId",
        payment_method: "paymentMethod", transfer_to_account_id: "transferToAccountId",
        external_payee: "externalPayee", due_date: "dueDate", purchase_url: "purchaseUrl",
        created_at: "createdAt", start_date: "startDate", end_date: "endDate",
        pay_day: "payDay", pay_week_day: "payWeekDay", user_id: "userId",
    };
    // Fields that should be coerced from string to number
    const numericFields = new Set([
        "amount", "target", "saved", "initialBalance", "value", "count",
        "creditLimit", "cutDay", "dueDay", "annualRatePct", "months",
        "totalAmount", "alreadyPaidCount",
    ]);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
        if (DANGEROUS_IMPORT_KEYS.has(k)) continue;
        const camel = k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
        const mapped = keyMap[camel] ?? keyMap[k] ?? camel;
        if (DANGEROUS_IMPORT_KEYS.has(mapped)) continue;
        let val: unknown = normalizeImportKeys(v);
        // Coerce string numbers to actual numbers for known numeric fields
        if (numericFields.has(mapped) && typeof val === "string") {
            const n = Number(val);
            if (!Number.isNaN(n) && Number.isFinite(n)) val = n;
        }
        out[mapped] = val;
    }
    return out;
}

/** Upgrade an older payload to current schema. Pure: returns sanitized data. */
export function migrateImported(payload: unknown): { data: unknown; warnings: string[] } {
    const warnings: string[] = [];
    const payloadRecord: Record<string, unknown> = isObj(payload) ? payload : {};
    const version: number = isNum(payloadRecord.version) ? (payloadRecord.version as number) : 1;
    const raw: unknown = isObj(payload) && payload.data !== undefined ? payload.data : (payload ?? {});
    if (version > CURRENT_SCHEMA_VERSION) warnings.push(`Importando datos de una versión más nueva (${version}). Algunos campos podrían ignorarse.`);
    if (version < CURRENT_SCHEMA_VERSION) warnings.push(`Migrando datos de versión ${version} a ${CURRENT_SCHEMA_VERSION}.`);
    // Always normalize keys (Spanish → English, snake_case → camelCase)
    const d = normalizeImportKeys(raw);
    return { data: d, warnings };
}
