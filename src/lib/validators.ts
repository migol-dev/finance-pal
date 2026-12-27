import { z } from 'zod';
import { 
  ItemType, Frequency, Priority, PaymentMethod, AccountType, 
  ChangeAction, ChangeEntity, IconRef, Denomination,
  Currency, ThemeMode, NotificationRepeatFrequency, NotificationPreferences
} from '@/lib/finance';
import { isSafeExternalHttpsUrl, isSafeImageDataUrl, normalizeSafePurchaseUrl } from '@/lib/url-safety';
import { sanitizeForLog as sanitizeLogValue } from '@/lib/log-sanitizer';

// Global icon schema: images may be local data URLs or safe external HTTPS URLs.
// The per-kind limits are enforced in a discriminated union so an external URL
// can never inherit the much larger data-URL budget.
const iconRefSchema: z.ZodType<IconRef> = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('icon'),
    value: z.string().min(1).max(40),
  }).strict(),
  z.object({
    kind: z.literal('emoji'),
    value: z.string().min(1).max(16),
  }).strict(),
  z.object({
    kind: z.literal('image'),
    value: z.string().refine(
      (value) => isSafeImageDataUrl(value) || isSafeExternalHttpsUrl(value),
      { message: 'Invalid image source' }
    ),
  }).strict(),
]) as unknown as z.ZodType<IconRef>;

const denominationSchema: z.ZodType<Denomination> = z.object({
  value: z.number().positive().finite(),
  count: z.number().int().nonnegative().max(10000),
  kind: z.enum(['bill', 'coin']).optional(),
});

const paymentMethodSchema = z.enum(['cash', 'transfer', 'card', 'other']) satisfies z.ZodEnum<{ [K in PaymentMethod]: K }>;
const itemTypeSchema = z.enum(['income_fixed', 'expense_fixed', 'expense_variable', 'saving_fixed']) satisfies z.ZodEnum<{ [K in ItemType]: K }>;
export const frequencySchema = z.enum([
  'monthly',
  'biweekly',
  'weekly',
  'yearly',
  'one_time',
  'bimonthly',
  'quarterly',
  'fourmonthly',
  'biannual',
]) satisfies z.ZodEnum<{ [K in Frequency]: K }>;
const prioritySchema = z.enum(['low', 'medium', 'high']) satisfies z.ZodEnum<{ [K in Priority]: K }>;
const accountTypeSchema = z.enum(['bank', 'cash', 'credit_card', 'investment', 'other']) satisfies z.ZodEnum<{ [K in AccountType]: K }>;

export const creditCardMetaSchema = z.object({
  creditLimit: z.number().finite().positive().max(1e12),
  cutDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
  last4: z.string().regex(/^\d{4}$/, 'Last4 must be exactly 4 digits').optional(),
}).strict();

export const investmentMetaSchema = z.object({
  annualRatePct: z.number().finite().min(0).max(100),
  liquidity: z.enum(['instant', 'term']),
  compounding: z.enum(['daily', 'monthly', 'at_maturity']),
  maturityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format').optional(),
  lastYieldCreditedAt: z.string().datetime({ offset: true }).or(z.string().date()).optional(),
}).strict();

export const installmentMetaSchema = z.object({
  months: z.number().int().min(2).max(60),
  totalAmount: z.number().finite().positive().max(1e12),
  alreadyPaidCount: z.number().int().min(0).max(59).optional(),
  firstBillingMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  settledEarlyAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format').optional(),
}).strict().refine(
  (v) => (v.alreadyPaidCount ?? 0) < v.months,
  { message: 'alreadyPaidCount must be lower than months', path: ['alreadyPaidCount'] }
);
const transactionTypeSchema = z.enum(['income', 'expense', 'saving', 'transfer']);
const changeActionSchema = z.enum(['create', 'update', 'delete']) satisfies z.ZodEnum<{ [K in ChangeAction]: K }>;
const changeEntitySchema = z.enum(['transaction', 'fixed', 'goal', 'debt', 'budget']) satisfies z.ZodEnum<{ [K in ChangeEntity]: K }>;
const currencySchema = z.enum(['MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN', 'BRL']) satisfies z.ZodEnum<{ [K in Currency]: K }>;
const themeModeSchema = z.enum(['light', 'dark', 'system']) satisfies z.ZodEnum<{ [K in ThemeMode]: K }>;

export const accountSchema = z.object({
  id: z.string().uuid({ message: 'Invalid account ID format' }),
  name: z.string().min(1, 'Name required').max(100, 'Name too long'),
  type: accountTypeSchema,
  initialBalance: z.number().finite().optional(),
  currency: currencySchema.optional(),
  denominations: z.array(denominationSchema).max(50).optional(),
  clabe: z.string().regex(/^\d{18}$/, 'CLABE must be 18 digits').optional(),
  bank: z.string().max(100).optional(),
  holderName: z.string().max(100).optional(),
  creditCard: creditCardMetaSchema.optional(),
  investment: investmentMetaSchema.optional(),
}).strict();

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

export const goalContributionSchema = z.object({
  id: z.string().uuid(),
  date: z.string().datetime({ offset: true, local: true }).or(z.string().date()),
  amount: z.number().finite().max(1e12),
  accountId: z.string().uuid().optional(),
  txId: z.string().uuid().optional(),
  sourceGoalId: z.string().uuid().optional(),
  alreadyDeductedCents: z.number().int().nonnegative().max(1e14).optional(),
}).strict();

export const goalSurplusDispositionSchema = z.object({
  id: z.string().uuid(),
  date: z.string().datetime({ offset: true, local: true }).or(z.string().date()),
  kind: z.enum(['return_to_account', 'transfer_to_goal']),
  amountCents: z.number().int().positive().max(1e14),
  accountId: z.string().uuid().optional(),
  targetGoalId: z.string().uuid().optional(),
  targetContributionId: z.string().uuid().optional(),
  accountReleases: z.array(goalAccountReleaseSchema).max(50).optional(),
}).strict();

export const transactionSchema = z.object({
  id: z.string().uuid({ message: 'Invalid transaction ID format' }),
  type: transactionTypeSchema,
  category: z.string().min(1).max(50),
  concept: z.string().min(1, 'Concept required').max(200, 'Concept too long'),
  amount: z.number().positive().finite().max(1e12, 'Amount too large'),
  date: z.string().datetime({ offset: true, local: true }).or(z.string().date()),
  note: z.string().max(1000).optional(),
  icon: iconRefSchema.optional(),
  paymentMethod: paymentMethodSchema.optional(),
  fixedId: z.string().uuid().optional(),
  accountId: z.string().uuid().optional(),
  transferToAccountId: z.string().uuid().optional(),
  externalPayee: z.object({
    clabe: z.string().regex(/^(\d{4}|\d{18})$/).optional(),
    bank: z.string().max(100).optional(),
    name: z.string().max(100).optional(),
  }).strict().optional(),
  receipt: z.string().max(10000000).optional(),
  installments: installmentMetaSchema.optional(),
  isYield: z.boolean().optional(),
  goalMeta: goalSpendMetaSchema.optional(),
}).strict();

export const fixedItemSchema = z.object({
  id: z.string().uuid({ message: 'Invalid fixed item ID format' }),
  type: itemTypeSchema,
  category: z.string().min(1).max(50),
  concept: z.string().min(1, 'Concept required').max(200, 'Concept too long'),
  amount: z.number().positive().finite().max(1e12),
  frequency: frequencySchema,
  active: z.boolean(),
  note: z.string().max(1000).optional(),
  startDate: z.string().datetime({ offset: true, local: true }).or(z.string().date()),
  endDate: z.string().datetime({ offset: true, local: true }).or(z.string().date()),
  priority: prioritySchema,
  payDay: z.number().int().min(1).max(31, 'Día de pago debe ser entre 1 y 31').optional(),
  payWeekDay: z.number().int().min(0).max(6).optional(),
  icon: iconRefSchema.optional(),
  paymentMethod: paymentMethodSchema.optional(),
  accountId: z.string().uuid().optional(),
}).strict().refine(
  (data) => {
    if (data.frequency === 'monthly' || data.frequency === 'bimonthly' || 
        data.frequency === 'quarterly' || data.frequency === 'fourmonthly' || 
        data.frequency === 'biannual') {
      return data.payDay !== undefined && data.payDay >= 1 && data.payDay <= 31;
    }
    if (data.frequency === 'weekly') {
      return data.payWeekDay !== undefined && data.payWeekDay >= 0 && data.payWeekDay <= 6;
    }
    return true;
  },
  { message: 'Día de pago debe ser entre 1 y 31', path: ['payDay'] }
);

export const goalSchema = z.object({
  id: z.string().uuid({ message: 'Invalid goal ID format' }),
  name: z.string().min(1, 'Name required').max(100, 'Name too long'),
  description: z.string().max(2000, 'Description too long').optional(),
  target: z.number().positive().finite().max(1e12),
  saved: z.number().nonnegative().finite().max(1e12),
  emoji: z.string().max(8).default('🎯'),
  color: z.string().max(50).default('gradient-primary'),
  deadline: z.string().datetime({ offset: true, local: true }).or(z.string().date()).optional(),
  icon: iconRefSchema.optional(),
  purchaseUrl: z.string().max(2048).optional().refine(
    (value) => value === undefined || value === '' || normalizeSafePurchaseUrl(value) !== undefined,
    { message: 'Invalid URL' }
  ),
  contributions: z.array(goalContributionSchema).max(10000).optional(),
  createdAt: z.string().datetime({ offset: true, local: true }).optional(),
  pinned: z.boolean().optional(),
  folderId: z.union([
    z.string().uuid(),
    z.object({ id: z.string().uuid() }).transform(obj => obj.id),
    z.null(),
    z.undefined()
  ]).optional(),
  achievedAt: z.string().datetime({ offset: true, local: true }).or(z.string().date()).optional(),
  finalizedAt: z.string().datetime({ offset: true, local: true }).or(z.string().date()).optional(),
  surplusDispositions: z.array(goalSurplusDispositionSchema).max(1000).optional(),
}).strict();

export const goalFolderSchema = z.object({
  id: z.string().uuid({ message: 'Invalid folder ID format' }),
  name: z.string().min(1, 'Name required').max(100, 'Name too long'),
  color: z.string().max(50).default('gradient-primary'),
  icon: iconRefSchema.optional(),
  parentId: z.union([
    z.string().uuid(),
    z.object({ id: z.string().uuid() }).transform(obj => obj.id),
    z.null(),
    z.undefined(),
    z.literal('')
  ]).optional().transform(val => (val === '' || val === null ? undefined : val)),
  order: z.number().int().nonnegative(),
  createdAt: z.string().datetime({ offset: true, local: true }).optional(),
}).strict();

export const debtPaymentSchema = z.object({
  id: z.string().uuid(),
  amount: z.number().positive().finite().max(1e12),
  date: z.string().datetime({ offset: true, local: true }).or(z.string().date()),
  note: z.string().max(500).optional(),
  paymentMethod: paymentMethodSchema.optional(),
  accountId: z.string().uuid().optional(),
  transferToAccountId: z.string().uuid().optional(),
  externalPayee: z.object({
    clabe: z.string().max(18).optional(),
    bank: z.string().max(100).optional(),
    name: z.string().max(100).optional(),
  }).optional(),
  receipt: z.string().max(5000000).optional(),
}).strict();

export const debtSchema = z.object({
  id: z.string().uuid({ message: 'Invalid debt ID format' }),
  person: z.string().min(1, 'Person required').max(100, 'Name too long'),
  concept: z.string().min(1).max(200),
  amount: z.number().positive().finite().max(1e12),
  date: z.string().datetime({ offset: true, local: true }).or(z.string().date()),
  dueDate: z.string().datetime({ offset: true, local: true }).or(z.string().date()).optional(),
  note: z.string().max(1000).optional(),
  icon: iconRefSchema.optional(),
  payments: z.array(debtPaymentSchema).max(1000),
  accountId: z.string().uuid().optional(),
  type: z.enum(["me_deben", "yo_debo"]).optional(),
}).strict();

export const changeLogEntrySchema = z.object({
  id: z.string().uuid(),
  at: z.string().datetime({ offset: true }),
  entity: changeEntitySchema,
  entityId: z.string().uuid(),
  action: changeActionSchema,
  label: z.string().min(1).max(200),
  changes: z.array(z.object({
    field: z.string().max(50),
    from: z.unknown().optional(),
    to: z.unknown().optional(),
  })).max(50).optional(),
}).strict();

export const userProfileSchema = z.object({
  name: z.string().min(1, 'Name required').max(50, 'Name too long'),
  email: z.string().email('Invalid email').max(254).optional(),
  currency: currencySchema,
  avatar: iconRefSchema.optional(),
}).strict();

const timeHHMMSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid HH:mm format');
export const notificationRepeatFrequencySchema = z.enum([
  'daily',
  'every_3_days',
  'weekly',
  'once',
]) satisfies z.ZodEnum<{ [K in NotificationRepeatFrequency]: K }>;

export const notificationPreferencesSchema: z.ZodType<NotificationPreferences> = z.object({
  enabled: z.boolean(),
  pushEnabled: z.boolean(),
  localEnabled: z.boolean(),
  inAppToastEnabled: z.boolean(),
  goalDeadlineReminders: z.boolean(),
  upcomingDays: z.array(z.number().int().min(0).max(60)).max(20),
  overdueAlert: z.boolean(),
  overdueRepeat: notificationRepeatFrequencySchema,
  behindPaceAlert: z.boolean(),
  behindPaceRepeat: notificationRepeatFrequencySchema,
  behindPaceTolerancePct: z.number().min(1).max(50),
  fixedItemReminders: z.boolean(),
  notifyFixedExpenses: z.boolean(),
  notifyFixedIncomes: z.boolean(),
  notifyFixedSavings: z.boolean(),
  fixedUpcomingDays: z.array(z.number().int().min(0).max(60)).max(20),
  skipIfAlreadyRecorded: z.boolean(),
  preferredTime: timeHHMMSchema,
  quietHoursEnabled: z.boolean(),
  quietHours: z.object({
    start: timeHHMMSchema,
    end: timeHHMMSchema,
  }).strict(),
  soundEnabled: z.boolean(),
  vibrationEnabled: z.boolean(),
  hideAmountsInNotifications: z.boolean(),
  budgetAlertsEnabled: z.boolean().optional(),
  creditCardReminders: z.boolean().optional(),
  creditCardUpcomingDays: z.array(z.number().int().min(0).max(30)).max(20).optional(),
}).strict();

export const budgetSchema = z.object({
  id: z.string().uuid({ message: 'Invalid budget ID format' }),
  category: z.string().trim().min(1, 'Category required').max(80, 'Category too long'),
  amount: z.number().positive().finite().max(1e12),
  period: z.literal('monthly'),
  alertThresholds: z.array(z.number().int().min(1).max(500)).min(1).max(10),
  archived: z.boolean(),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
}).strict();

export const exportDataSchema = z.object({
  app: z.literal('finance-pal').or(z.literal('migol-finanzas')),
  version: z.number().int().positive(),
  exportedAt: z.string().datetime({ offset: true }),
  scopes: z.object({
    fixedItems: z.boolean(),
    transactions: z.boolean(),
    accounts: z.boolean(),
    goals: z.boolean(),
    debts: z.boolean(),
    changeLog: z.boolean(),
    theme: z.boolean(),
    profile: z.boolean(),
  }),
  data: z.object({
    fixedItems: z.array(fixedItemSchema).optional(),
    transactions: z.array(transactionSchema).optional(),
    accounts: z.array(accountSchema).optional(),
    goals: z.array(goalSchema).optional(),
    debts: z.array(debtSchema).optional(),
    changeLog: z.array(changeLogEntrySchema).optional(),
    theme: themeModeSchema.optional(),
    profile: userProfileSchema.optional(),
  }).strict(),
}).strict();

const syncNullableString = z.string().max(10_000_000).nullable().optional();
const syncNumber = z.number().finite().nullable().optional();
const syncId = z.string().min(1).max(128).optional();

/** Strict allowlist schemas for offline sync payloads (DB column names, partial updates allowed). */
export const syncPayloadSchemas = {
  accounts: z.object({
    id: syncId, user_id: syncId,
    name: z.string().min(1).max(200).optional(),
    type: z.string().min(1).max(50).optional(),
    initial_balance: syncNumber, currency: syncNullableString,
    denominations: z.array(z.unknown()).nullable().optional(),
    clabe: syncNullableString, bank: syncNullableString, holder_name: syncNullableString,
    credit_card_meta: z.unknown().optional(), investment_meta: z.unknown().optional(),
    created_at: syncNullableString, updated_at: syncNullableString,
  }).strict(),
  transactions: z.object({
    id: syncId, user_id: syncId,
    type: z.string().min(1).max(50).optional(),
    category: z.string().min(1).max(100).optional(),
    concept: z.string().min(1).max(500).optional(),
    amount: syncNumber, date: syncNullableString,
    note: syncNullableString, icon: z.unknown().optional(),
    payment_method: syncNullableString,
    fixed_id: syncNullableString, account_id: syncNullableString,
    transfer_to_account_id: syncNullableString,
    external_payee: z.unknown().optional(), receipt: syncNullableString,
    installments: z.unknown().optional(), is_yield: z.boolean().nullable().optional(),
    goal_meta: z.unknown().optional(),
    created_at: syncNullableString, updated_at: syncNullableString,
  }).strict(),
  fixed_items: z.object({
    id: syncId, user_id: syncId,
    type: z.string().min(1).max(50).optional(),
    category: z.string().min(1).max(100).optional(),
    concept: z.string().min(1).max(500).optional(),
    amount: syncNumber, frequency: syncNullableString,
    active: z.boolean().nullable().optional(),
    note: syncNullableString, start_date: syncNullableString, end_date: syncNullableString,
    priority: syncNullableString,
    pay_day: z.number().int().nullable().optional(),
    pay_week_day: z.number().int().nullable().optional(),
    icon: z.unknown().optional(), payment_method: syncNullableString,
    account_id: syncNullableString, created_at: syncNullableString, updated_at: syncNullableString,
  }).strict(),
  goals: z.object({
    id: syncId, user_id: syncId,
    name: z.string().min(1).max(200).optional(),
    description: syncNullableString,
    target: syncNumber, saved: syncNumber,
    emoji: syncNullableString, color: syncNullableString, deadline: syncNullableString,
    icon: z.unknown().optional(), purchase_url: syncNullableString,
    contributions: z.array(z.unknown()).nullable().optional(),
    pinned: z.boolean().nullable().optional(), folder_id: syncNullableString,
    achieved_at: syncNullableString, finalized_at: syncNullableString,
    surplus_dispositions: z.array(z.unknown()).nullable().optional(),
    created_at: syncNullableString, updated_at: syncNullableString,
  }).strict(),
  goal_folders: z.object({
    id: syncId, user_id: syncId,
    name: z.string().min(1).max(200).optional(),
    color: syncNullableString, icon: z.unknown().optional(),
    parent_id: syncNullableString, order: syncNumber,
    created_at: syncNullableString, updated_at: syncNullableString,
  }).strict(),
  debts: z.object({
    id: syncId, user_id: syncId,
    person: z.string().min(1).max(200).optional(),
    concept: z.string().min(1).max(500).optional(),
    amount: syncNumber, date: syncNullableString, due_date: syncNullableString,
    note: syncNullableString, icon: z.unknown().optional(),
    account_id: syncNullableString, payments: z.array(z.unknown()).optional(),
    created_at: syncNullableString, updated_at: syncNullableString,
  }).strict(),
  debt_payments: z.object({
    id: syncId, user_id: syncId, debt_id: syncNullableString,
    amount: syncNumber, date: syncNullableString, note: syncNullableString,
    payment_method: syncNullableString, account_id: syncNullableString,
    transfer_to_account_id: syncNullableString,
    external_payee: z.unknown().optional(), receipt_url: syncNullableString,
    created_at: syncNullableString, updated_at: syncNullableString,
  }).strict(),
  budgets: z.object({
    id: syncId, user_id: syncId,
    category: z.string().min(1).max(100).optional(),
    amount: syncNumber, period: syncNullableString,
    alert_thresholds: z.array(z.number()).nullable().optional(),
    archived: z.boolean().nullable().optional(),
    created_at: syncNullableString, updated_at: syncNullableString,
  }).strict(),
} as const;

export type SyncPayloadTable = keyof typeof syncPayloadSchemas;

export function validateEntity<T>(schema: z.ZodType<T>, data: unknown): { success: true; data: T } | { success: false; errors: z.ZodError } {
  const result = schema.safeParse(data);
  if (result.success) return { success: true, data: result.data };
  return { success: false, errors: result.error };
}

export function sanitizeForLog(data: unknown, maxLength: number = 200): string {
  try {
    // Preserve circularity failure signal expected by unit tests before redacting PII/secrets.
    JSON.stringify(data);
    const sanitized = sanitizeLogValue(data);
    const str = typeof sanitized === 'string' ? sanitized : JSON.stringify(sanitized);
    if (str.length <= maxLength) return str;
    return str.slice(0, maxLength) + '... [truncated]';
  } catch {
    return '[unserializable]';
  }
}

export const validationSchemas = {
  account: accountSchema,
  transaction: transactionSchema,
  fixedItem: fixedItemSchema,
  goal: goalSchema,
  goalFolder: goalFolderSchema,
  debt: debtSchema,
  debtPayment: debtPaymentSchema,
  budget: budgetSchema,
  changeLogEntry: changeLogEntrySchema,
  userProfile: userProfileSchema,
  notificationPreferences: notificationPreferencesSchema,
  exportData: exportDataSchema,
} as const;

export type ValidationSchemas = typeof validationSchemas;

