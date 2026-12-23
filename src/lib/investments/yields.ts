import { parseDateLocal } from "../finance/date";
import type { InvestmentCompounding, InvestmentMeta } from "../finance/types";
import type { InvestmentProjection } from "./types";

const MS_PER_DAY = 86400000;

interface YieldSnapshot {
  dailyYield: number;
  monthlyYield: number;
  annualYield: number;
  effectiveAnnualRatePct: number;
}

function computeYieldSnapshot(
  principal: number,
  rate: number,
  compounding: InvestmentCompounding,
): YieldSnapshot {
  if (compounding === "monthly") {
    const monthlyYield = principal * (rate / 12);
    return {
      dailyYield: monthlyYield / 30,
      monthlyYield,
      annualYield: principal * (Math.pow(1 + rate / 12, 12) - 1),
      effectiveAnnualRatePct: (Math.pow(1 + rate / 12, 12) - 1) * 100,
    };
  }
  if (compounding === "at_maturity") {
    return {
      dailyYield: principal * (rate / 365),
      monthlyYield: principal * (rate * (30 / 365)),
      annualYield: principal * rate,
      effectiveAnnualRatePct: rate * 100,
    };
  }
  return {
    dailyYield: principal * (rate / 365),
    monthlyYield: principal * (Math.pow(1 + rate / 365, 30) - 1),
    annualYield: principal * (Math.pow(1 + rate / 365, 365) - 1),
    effectiveAnnualRatePct: (Math.pow(1 + rate / 365, 365) - 1) * 100,
  };
}

function daysSinceLastCredit(meta: InvestmentMeta, ref: Date): number {
  let effectiveRef = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  if (meta.liquidity === "term" && meta.maturityDate) {
    const maturity = parseDateLocal(meta.maturityDate);
    if (!Number.isNaN(maturity.getTime())) {
      const maturityDay = new Date(
        maturity.getFullYear(),
        maturity.getMonth(),
        maturity.getDate(),
      );
      if (maturityDay.getTime() < effectiveRef.getTime()) {
        effectiveRef = maturityDay;
      }
    }
  }
  if (meta.lastYieldCreditedAt) {
    const last = parseDateLocal(meta.lastYieldCreditedAt);
    if (!Number.isNaN(last.getTime())) {
      const lastDay = new Date(last.getFullYear(), last.getMonth(), last.getDate());
      const diff = Math.round((effectiveRef.getTime() - lastDay.getTime()) / MS_PER_DAY);
      return Math.min(365, Math.max(0, diff));
    }
  }
  return Math.max(1, effectiveRef.getDate());
}

function yieldForDays(
  principal: number,
  rate: number,
  compounding: InvestmentCompounding,
  days: number,
): number {
  if (principal <= 0 || rate <= 0 || days <= 0) return 0;
  if (compounding === "monthly") {
    return principal * (Math.pow(1 + rate / 12, days / 30) - 1);
  }
  if (compounding === "at_maturity") {
    return principal * rate * (days / 365);
  }
  return principal * (Math.pow(1 + rate / 365, days) - 1);
}

function maturityInfo(
  meta: InvestmentMeta,
  ref: Date,
): { daysUntilMaturity: number | null; isMatured: boolean } {
  if (meta.liquidity !== "term" || !meta.maturityDate) {
    return { daysUntilMaturity: null, isMatured: false };
  }
  const maturity = parseDateLocal(meta.maturityDate);
  if (Number.isNaN(maturity.getTime())) {
    return { daysUntilMaturity: null, isMatured: false };
  }
  const refDay = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const maturityDay = new Date(
    maturity.getFullYear(),
    maturity.getMonth(),
    maturity.getDate(),
  );
  const days = Math.round((maturityDay.getTime() - refDay.getTime()) / MS_PER_DAY);
  return { daysUntilMaturity: days, isMatured: days <= 0 };
}

export function computeInvestmentProjection(
  balance: number,
  meta: InvestmentMeta,
  referenceDate: Date = new Date(),
): InvestmentProjection {
  const ref = referenceDate ?? new Date();
  const principal = Math.max(0, Number.isFinite(balance) ? balance : 0);
  const rawRate = Number.isFinite(meta?.annualRatePct) ? meta.annualRatePct : 0;
  const annualRatePct = Math.min(100, Math.max(0, rawRate));
  const rate = annualRatePct / 100;
  const compounding = meta?.compounding ?? "daily";
  const snapshot = computeYieldSnapshot(principal, rate, compounding);
  const days = daysSinceLastCredit(meta, ref);
  const suggestedYieldToCredit =
    Math.round(yieldForDays(principal, rate, compounding, days) * 100) / 100;
  const maturity = maturityInfo(meta, ref);

  return {
    balance: principal,
    annualRatePct,
    dailyYield: snapshot.dailyYield,
    monthlyYield: snapshot.monthlyYield,
    annualYield: snapshot.annualYield,
    effectiveAnnualRatePct: snapshot.effectiveAnnualRatePct,
    suggestedYieldToCredit,
    daysSinceLastCredit: days,
    daysUntilMaturity: maturity.daysUntilMaturity,
    isMatured: maturity.isMatured,
  };
}
