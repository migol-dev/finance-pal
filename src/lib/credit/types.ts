import type { Transaction } from "../finance/types";

export type CreditUtilizationTone = "healthy" | "moderate" | "high";

export interface CreditBillingWindow {
  lastCutDate: Date;
  prevCutDate: Date;
  nextCutDate: Date;
  paymentDueDate: Date;
  daysUntilDue: number;
  daysUntilNextCut: number;
  statementYearMonth: string;
  nextStatementYearMonth: string;
}

export interface CreditCardStatement {
  accountId: string;
  creditLimit: number;
  totalUsed: number;
  availableCredit: number;
  utilizationPct: number;
  utilizationTone: CreditUtilizationTone;
  statementTotalDue: number;
  paymentsAfterLastCut: number;
  paymentToAvoidInterest: number;
  nextStatementBalance: number;
  deferredMsiTotal: number;
  activePlansCount: number;
  window: CreditBillingWindow;
}

export interface ActiveInstallmentPlan {
  transaction: Transaction;
  months: number;
  paidCount: number;
  remainingCount: number;
  monthlyCents: number;
  remainingCents: number;
  totalCents: number;
  nextBillingMonth: string | null;
  isSettled: boolean;
}
