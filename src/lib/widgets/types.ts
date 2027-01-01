import type { AccentColor, PaymentMethod, Transaction } from "@/lib/finance/types";

export type WidgetFamilyId =
  | "liquidity_pulse"
  | "quick_capture"
  | "goal_spotlight"
  | "budgets_radar"
  | "credit_radar"
  | "upcoming_bills"
  | "investments_gat"
  | "daily_ledger";

export type WidgetThemeStyle =
  | "editorial_light"
  | "obsidian_dark"
  | "material_you"
  | "follow_app";

export type WidgetPrivacyLevel = "visible" | "masked_toggle" | "percentages_only";

export interface QuickCapturePreset {
  id: string;
  label: string;
  type: "expense" | "income" | "transfer";
  amount?: number;
  category: string;
  accountId?: string;
  transferToAccountId?: string;
  paymentMethod?: PaymentMethod;
  iconId?: string;
}

export interface WidgetInstanceConfig {
  appWidgetId: number;
  family: WidgetFamilyId;
  widthDp: number;
  heightDp: number;
  themeStyle: WidgetThemeStyle;
  accentColor: AccentColor;
  backgroundOpacityPct: number;
  privacyLevel: WidgetPrivacyLevel;
  isMasked: boolean;
  showQuickActions: boolean;
  showTrendBadges: boolean;
  targetGoalIds?: string[];
  targetGoalFolderId?: string;
  targetBudgetCategories?: string[];
  targetAccountIds?: string[];
  quickAmounts?: [number, number];
  presets?: QuickCapturePreset[];
  updatedAt: string;
}

export interface WidgetSnapshotAccount {
  id: string;
  name: string;
  type: "bank" | "cash" | "credit_card" | "investment" | "other";
  balanceCents: number;
  last4?: string;
}

export interface WidgetSnapshotGoal {
  id: string;
  folderId?: string;
  name: string;
  iconId: string;
  color: string;
  savedCents: number;
  targetCents: number;
  pct: number;
  paceStatus: "ahead" | "ontrack" | "behind" | "done";
  suggestedMonthlyCents: number;
  deadline?: string;
}

export interface WidgetSnapshotBudget {
  id: string;
  category: string;
  iconId: string;
  spentCents: number;
  limitCents: number;
  remainingCents: number;
  pct: number;
  status: "ok" | "warning" | "exceeded";
  projectedEomCents?: number;
}

export interface WidgetSnapshotCreditCard {
  accountId: string;
  name: string;
  last4?: string;
  paymentToAvoidInterestCents: number;
  nextStatementCents: number;
  deferredMsiCents: number;
  availableCreditCents: number;
  creditLimitCents: number;
  utilizationPct: number;
  utilizationTone: "healthy" | "moderate" | "high";
  dueDateISO: string;
  daysUntilDue: number;
  activePlansCount: number;
}

export interface WidgetSnapshotUpcomingBill {
  id: string;
  kind: "fixed_item" | "credit_card_due";
  title: string;
  subtitle: string;
  amountCents: number;
  dueISO: string;
  daysUntil: number;
  accountId?: string;
}

export interface WidgetSnapshotInvestment {
  accountId: string;
  name: string;
  balanceCents: number;
  annualRatePct: number;
  liquidity: "instant" | "term";
  dailyYieldCents: number;
  monthlyYieldCents: number;
  suggestedYieldCents: number;
  daysUntilMaturity: number | null;
}

export interface WidgetSnapshotRecentTx {
  id: string;
  concept: string;
  category: string;
  iconId: string;
  type: Transaction["type"];
  amountCents: number;
  dateISO: string;
  accountName: string;
  msiLabel?: string;
}

export interface WidgetDomainSnapshot {
  schemaVersion: 1;
  generatedAt: string;
  currency: string;
  appTheme: "light" | "dark";
  appAccent: AccentColor;
  hero: {
    availableMoneyCents: number;
    cashCents: number;
    debitBankCents: number;
    investmentsTotalCents: number;
    goalsSavedCents: number;
    creditDueThisCycleCents: number;
    monthlyNetFlowCents: number;
    trendPct: string;
    trendDirection: "up" | "down" | "flat";
  };
  accounts: WidgetSnapshotAccount[];
  goals: WidgetSnapshotGoal[];
  budgets: WidgetSnapshotBudget[];
  creditCards: WidgetSnapshotCreditCard[];
  upcomingBills: WidgetSnapshotUpcomingBill[];
  investments: WidgetSnapshotInvestment[];
  dailyPulse: {
    spentTodayCents: number;
    safeDailyAllowanceCents: number;
    recentTransactions: WidgetSnapshotRecentTx[];
  };
  expenseCategories?: string[];
  incomeCategories?: string[];
}

export type PendingWidgetAction =
  | {
      actionId: string;
      createdAt: string;
      kind: "create_transaction";
      syncedToCloud?: boolean;
      payload: {
        txId?: string;
        type: "expense" | "income" | "transfer";
        amountCents: number;
        concept: string;
        category: string;
        accountId?: string;
        transferToAccountId?: string;
        installmentMonths?: number;
        paymentMethod?: PaymentMethod;
        note?: string;
        dateISO?: string;
      };
    }
  | {
      actionId: string;
      createdAt: string;
      kind: "contribute_goal";
      syncedToCloud?: boolean;
      payload: {
        goalId: string;
        amountCents: number;
        accountId?: string;
        note?: string;
        dateISO?: string;
      };
    }
  | {
      actionId: string;
      createdAt: string;
      kind: "record_fixed_item";
      syncedToCloud?: boolean;
      payload: {
        fixedId: string;
        dueISO: string;
      };
    }
  | {
      actionId: string;
      createdAt: string;
      kind: "credit_investment_yield";
      syncedToCloud?: boolean;
      payload: {
        accountId: string;
        amountCents: number;
      };
    };

export interface WidgetCloudAuthPayload {
  supabaseUrl: string;
  anonKey: string;
  userId: string;
  accessToken: string;
  expiresAtEpochSec: number;
}

export const ALL_WIDGET_FAMILY_IDS: readonly WidgetFamilyId[] = [
  "liquidity_pulse",
  "quick_capture",
  "goal_spotlight",
  "budgets_radar",
  "credit_radar",
  "upcoming_bills",
  "investments_gat",
  "daily_ledger",
] as const;

export const DEFAULT_QUICK_AMOUNTS: [number, number] = [200, 500];
export const DEFAULT_WIDGET_OPACITY_PCT = 100;
