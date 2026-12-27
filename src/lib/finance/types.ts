import type { AppIconId } from "../icon-ids";
import type { SUPPORTED_CURRENCIES } from "../../../shared/catalogs";

export type ItemType = "income_fixed" | "expense_fixed" | "expense_variable" | "saving_fixed";
export type Frequency =
  | "monthly"
  | "biweekly"
  | "weekly"
  | "yearly"
  | "one_time"
  | "bimonthly"
  | "quarterly"
  | "fourmonthly"
  | "biannual";
export type Priority = "low" | "medium" | "high";
export type PaymentMethod = "cash" | "transfer" | "card" | "other";

export type AccountType = "bank" | "cash" | "credit_card" | "investment" | "other";

export interface CreditCardMeta {
  creditLimit: number; // > 0, <= 1e12
  cutDay: number;      // entero 1..31
  dueDay: number;      // entero 1..31 (si dueDay <= cutDay vence el mes siguiente al corte)
  last4?: string;      // opcional, estrictamente /^\d{4}$/
}

export type InvestmentLiquidity = "instant" | "term";
export type InvestmentCompounding = "daily" | "monthly" | "at_maturity";

export interface InvestmentMeta {
  annualRatePct: number;              // 0..100 (ej. 12.5)
  liquidity: InvestmentLiquidity;
  compounding: InvestmentCompounding;
  maturityDate?: string;              // YYYY-MM-DD opcional si liquidity === "term"
  lastYieldCreditedAt?: string;       // ISO timestamp opcional
}

export interface InstallmentMeta {
  months: number;                     // entero 2..60
  totalAmount: number;                // monto total original de la compra (> 0)
  alreadyPaidCount?: number;          // entero 0..(months - 1), default 0
  firstBillingMonth: string;          // "YYYY-MM" del primer corte donde cae la cuota 1 (o la siguiente cuota pendiente)
  settledEarlyAt?: string;            // ISO date YYYY-MM-DD opcional al liquidar anticipadamente
}

export interface Denomination {
  value: number;
  count: number;
  kind?: "bill" | "coin";
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initialBalance?: number;
  currency?: string;
  /** For cash accounts: list of denominations (bills/coins) */
  denominations?: Denomination[];
  // Optional bank metadata for bank accounts
  clabe?: string;       // 18-digit CLABE interbancaria
  bank?: string;        // Bank name / institución
  holderName?: string;  // Titular de la cuenta
  creditCard?: CreditCardMeta;
  investment?: InvestmentMeta;
}

/** Visual identity: typed SVG icon, legacy emoji, or image (dataURL or HTTPS URL) */
export interface IconRef {
  kind: "icon" | "emoji" | "image";
  value: string; // AppIconId, legacy emoji char, dataURL, or safe HTTPS URL
}

export interface FixedItem {
  id: string;
  type: ItemType;
  category: string;
  concept: string;
  amount: number;
  frequency: Frequency;
  active: boolean;
  note?: string;
  startDate: string;
  endDate: string;
  priority: Priority;
  payDay?: number;     // day of month (1-31) - optional
  payWeekDay?: number; // day of week (0=Sunday..6=Saturday) - optional
  icon?: IconRef;
  paymentMethod?: PaymentMethod;
  accountId?: string;
}

export interface GoalAccountRelease {
  accountId: string;
  cents: number;
}

export interface GoalSpendMeta {
  goalId: string;
  /** Céntimos de este gasto cubiertos con el saldo disponible de la meta (<= toCents(tx.amount)). */
  fundedCents: number;
  /** Céntimos dentro de fundedCents que ya habían sido descontados de cuentas vía movimientos `saving` y se liberan a sus cuentas origen. */
  accountReleases: GoalAccountRelease[];
  /** false por defecto: la parte cubierta por la meta NO consume presupuestos mensuales en /presupuestos. */
  countInBudget?: boolean;
  /** Si se pagó con tarjeta de crédito y se eligió abonar de inmediato a la tarjeta, ID del primer traspaso vinculado (retrocompatibilidad). */
  linkedCardPaymentTxId?: string;
  /** Si se pagó con tarjeta de crédito y se eligió abonar de inmediato usando fondos de varias cuentas, IDs de todos los traspasos vinculados. */
  linkedCardPaymentTxIds?: string[];
}

export interface GoalContribution {
  id: string;
  date: string;
  amount: number;
  accountId?: string;
  txId?: string;
  /** Si proviene del sobrante de otra meta, evita duplicar ahorro mensual y conserva si ya fue descontado de cuentas. */
  sourceGoalId?: string;
  alreadyDeductedCents?: number;
}

export interface GoalSurplusDisposition {
  id: string;
  date: string;
  kind: "return_to_account" | "transfer_to_goal";
  amountCents: number;
  accountId?: string;
  targetGoalId?: string;
  targetContributionId?: string;
  /** Liberaciones a cuentas líquidas cuando kind === "return_to_account". */
  accountReleases?: GoalAccountRelease[];
}

export interface Transaction {
  id: string;
  type: "income" | "expense" | "saving" | "transfer";
  category: string;
  concept: string;
  amount: number;
  date: string; // ISO
  note?: string;
  icon?: IconRef;
  paymentMethod?: PaymentMethod;
  fixedId?: string; // optional reference to originating FixedItem
  accountId?: string; // optional reference to an Account
  // For transfers: destination account id (internal) or external payee info
  transferToAccountId?: string;
  externalPayee?: { clabe?: string; bank?: string; name?: string };
  // Optional receipt image as data URL or filesystem path
  receipt?: string;
  installments?: InstallmentMeta;
  isYield?: boolean;
  goalMeta?: GoalSpendMeta;
}

export interface GoalFolder {
  id: string;
  name: string;
  color: string;
  icon?: IconRef;
  parentId?: string;
  order: number;
  createdAt: string;
}

export interface Goal {
  id: string;
  name: string;
  description?: string;
  target: number;
  saved: number;
  emoji: string;
  color: string;
  deadline?: string;
  icon?: IconRef;
  purchaseUrl?: string;
  contributions?: GoalContribution[];
  createdAt?: string;
  pinned?: boolean;
  folderId?: string;
  achievedAt?: string;
  finalizedAt?: string;
  surplusDispositions?: GoalSurplusDisposition[];
}

/** Records a payment received against a debt */
export interface DebtPayment {
  id: string;
  amount: number;
  date: string;
  note?: string;
  paymentMethod?: PaymentMethod;
  accountId?: string;
  /** For transfers: destination account id (internal) or external payee info */
  transferToAccountId?: string;
  externalPayee?: { clabe?: string; bank?: string; name?: string };
  /** Optional receipt image as data URL or filesystem path */
  receipt?: string;
}

/** Money someone owes you */
export interface Debt {
  id: string;
  person: string;
  concept: string;
  amount: number;       // total owed
  date: string;         // when the debt was created
  dueDate?: string;
  note?: string;
  icon?: IconRef;
  payments: DebtPayment[];
  accountId?: string;
  type?: "me_deben" | "yo_debo";
}

export type ChangeAction = "create" | "update" | "delete";
export type ChangeEntity = "transaction" | "fixed" | "goal" | "debt" | "budget";

export interface ChangeLogEntry {
  id: string;
  at: string;            // ISO
  entity: ChangeEntity;
  entityId: string;
  action: ChangeAction;
  label: string;         // human readable summary
  changes?: { field: string; from?: unknown; to?: unknown }[];
}

export interface CustomCategory {
  id: string;
  name: string; // Máximo 20 caracteres
  emoji: string;
  icon?: AppIconId;
  createdAt?: string;
}

export type ThemeMode = "light" | "dark" | "system";
export type AccentColor = "blue" | "violet" | "emerald" | "rose" | "amber";
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export interface UserProfile {
  name: string;
  email?: string;
  currency: Currency;
  avatar?: IconRef;
}

export type TextScale = "compact" | "normal" | "large" | "xlarge" | "custom";
export type ColorBlindMode = "none" | "protanopia" | "deuteranopia" | "tritanopia";

export interface AccessibilitySettings {
  textScale: TextScale;
  textScalePercent: number;
  highContrast: boolean;
  reduceMotion: boolean;
  dyslexicFont: boolean;
  underlineLinks: boolean;
  largeTouchTargets: boolean;
  colorBlindMode: ColorBlindMode;
  enhancedFocusRing: boolean;
}

export type NotificationRepeatFrequency = "daily" | "every_3_days" | "weekly" | "once";
export type NotificationPermissionState = "granted" | "denied" | "prompt" | "unsupported";

export interface NotificationPreferences {
  enabled: boolean;
  pushEnabled: boolean;
  localEnabled: boolean;
  inAppToastEnabled: boolean;
  // Alertas de Metas (límites de fecha y atraso según el plan)
  goalDeadlineReminders: boolean;
  upcomingDays: number[];                    // ej. [7, 3, 1, 0] (0 = mismo día del vencimiento)
  overdueAlert: boolean;
  overdueRepeat: NotificationRepeatFrequency;
  behindPaceAlert: boolean;
  behindPaceRepeat: NotificationRepeatFrequency;
  behindPaceTolerancePct: number;            // porcentaje del objetivo (2, 5, 10)
  // Alertas de Conceptos Fijos / Recurrentes (gastos, ingresos, ahorros)
  fixedItemReminders: boolean;
  notifyFixedExpenses: boolean;
  notifyFixedIncomes: boolean;
  notifyFixedSavings: boolean;
  fixedUpcomingDays: number[];               // ej. [3, 1, 0] (días antes + día de cobro)
  skipIfAlreadyRecorded: boolean;
  // Horario, canal y privacidad
  preferredTime: string;                     // "HH:mm" (ej. "09:00")
  quietHoursEnabled: boolean;
  quietHours: { start: string; end: string }; // ej. { start: "22:00", end: "08:00" }
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  hideAmountsInNotifications: boolean;
  budgetAlertsEnabled?: boolean;
  creditCardReminders?: boolean;
  creditCardUpcomingDays?: number[];         // default [5, 2, 0]
}

export interface AppSettings {
  accentColor: AccentColor;
  compactMode: boolean;
  glassEffect: boolean;
  conflictResolved?: boolean;
  notifications: NotificationPreferences;
  accessibility: AccessibilitySettings;
  customCategories?: CustomCategory[];
}

export interface GoalPaceInfo {
  remaining: number;
  days: number;
  perDay: number;
  perWeek: number;
  perMonth: number;
  overdue: boolean;
}

export interface GoalStatusInfo {
  kind: "ahead" | "ontrack" | "behind" | "done";
  diff: number;
  ideal: number;
  actual: number;
}

export interface FixedOccurrenceInfo {
  dueDate: Date;
  dueISO: string;
  daysUntil: number;
  alreadyRecorded: boolean;
  autoRecordedToday: boolean;
}
