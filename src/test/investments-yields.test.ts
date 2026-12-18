import { describe, it, expect } from "vitest";
import { computeInvestmentProjection } from "@/lib/finance";
import type { InvestmentMeta } from "@/lib/finance";

const DAILY_META: InvestmentMeta = {
  annualRatePct: 12,
  liquidity: "instant",
  compounding: "daily",
};

describe("computeInvestmentProjection", () => {
  it("computes daily compounding yields and effective annual rate", () => {
    const projection = computeInvestmentProjection(100000, DAILY_META, new Date(2026, 4, 10));
    expect(projection.balance).toBe(100000);
    expect(projection.annualRatePct).toBe(12);
    expect(projection.dailyYield).toBeCloseTo(100000 * (0.12 / 365), 6);
    expect(projection.monthlyYield).toBeCloseTo(
      100000 * (Math.pow(1 + 0.12 / 365, 30) - 1),
      6,
    );
    expect(projection.annualYield).toBeCloseTo(
      100000 * (Math.pow(1 + 0.12 / 365, 365) - 1),
      6,
    );
    expect(projection.effectiveAnnualRatePct).toBeCloseTo(
      (Math.pow(1 + 0.12 / 365, 365) - 1) * 100,
      6,
    );
  });

  it("computes monthly compounding yields", () => {
    const meta: InvestmentMeta = {
      annualRatePct: 12,
      liquidity: "instant",
      compounding: "monthly",
    };
    const projection = computeInvestmentProjection(120000, meta, new Date(2026, 4, 31));
    expect(projection.monthlyYield).toBeCloseTo(1200, 6);
    expect(projection.dailyYield).toBeCloseTo(40, 6);
    expect(projection.annualYield).toBeCloseTo(
      120000 * (Math.pow(1.01, 12) - 1),
      6,
    );
    expect(projection.effectiveAnnualRatePct).toBeCloseTo(
      (Math.pow(1.01, 12) - 1) * 100,
      6,
    );
  });

  it("computes at-maturity simple yields", () => {
    const meta: InvestmentMeta = {
      annualRatePct: 10,
      liquidity: "term",
      compounding: "at_maturity",
      maturityDate: "2026-06-10",
    };
    const projection = computeInvestmentProjection(100000, meta, new Date(2026, 4, 31));
    expect(projection.dailyYield).toBeCloseTo(100000 * (0.1 / 365), 6);
    expect(projection.monthlyYield).toBeCloseTo(100000 * 0.1 * (30 / 365), 6);
    expect(projection.annualYield).toBeCloseTo(10000, 6);
    expect(projection.effectiveAnnualRatePct).toBeCloseTo(10, 6);
  });

  it("suggests an editable yield from lastYieldCreditedAt rounded to 2 decimals", () => {
    const meta: InvestmentMeta = {
      ...DAILY_META,
      lastYieldCreditedAt: "2026-05-01T12:00:00.000Z",
    };
    const projection = computeInvestmentProjection(100000, meta, new Date(2026, 4, 10));
    expect(projection.daysSinceLastCredit).toBe(9);
    const expected = Math.round(100000 * (Math.pow(1 + 0.12 / 365, 9) - 1) * 100) / 100;
    expect(projection.suggestedYieldToCredit).toBe(expected);
  });

  it("uses days elapsed in the current month when no last credit exists", () => {
    const projection = computeInvestmentProjection(50000, DAILY_META, new Date(2026, 4, 10));
    expect(projection.daysSinceLastCredit).toBe(10);
    const expected = Math.round(50000 * (Math.pow(1 + 0.12 / 365, 10) - 1) * 100) / 100;
    expect(projection.suggestedYieldToCredit).toBe(expected);
  });

  it("clamps elapsed days between 0 and 365", () => {
    const future = computeInvestmentProjection(
      100000,
      { ...DAILY_META, lastYieldCreditedAt: "2026-06-01T12:00:00.000Z" },
      new Date(2026, 4, 10),
    );
    expect(future.daysSinceLastCredit).toBe(0);
    expect(future.suggestedYieldToCredit).toBe(0);

    const old = computeInvestmentProjection(
      100000,
      { ...DAILY_META, lastYieldCreditedAt: "2024-01-01T12:00:00.000Z" },
      new Date(2026, 4, 10),
    );
    expect(old.daysSinceLastCredit).toBe(365);
  });

  it("tracks term maturity days and maturity flag", () => {
    const meta: InvestmentMeta = {
      annualRatePct: 8,
      liquidity: "term",
      compounding: "monthly",
      maturityDate: "2026-06-10",
    };
    const before = computeInvestmentProjection(10000, meta, new Date(2026, 4, 31));
    expect(before.daysUntilMaturity).toBe(10);
    expect(before.isMatured).toBe(false);

    const onDate = computeInvestmentProjection(10000, meta, new Date(2026, 5, 10));
    expect(onDate.daysUntilMaturity).toBe(0);
    expect(onDate.isMatured).toBe(true);

    const instant = computeInvestmentProjection(
      10000,
      { ...meta, liquidity: "instant" },
      new Date(2026, 4, 31),
    );
    expect(instant.daysUntilMaturity).toBeNull();
    expect(instant.isMatured).toBe(false);
  });

  it("clamps rate, protects negative balance and rounds suggested yield", () => {
    const clamped = computeInvestmentProjection(
      10000,
      { ...DAILY_META, annualRatePct: 150 },
      new Date(2026, 4, 10),
    );
    expect(clamped.annualRatePct).toBe(100);

    const negative = computeInvestmentProjection(
      -500,
      { ...DAILY_META, annualRatePct: -10 },
      new Date(2026, 4, 10),
    );
    expect(negative.balance).toBe(0);
    expect(negative.annualRatePct).toBe(0);
    expect(negative.dailyYield).toBe(0);
    expect(negative.suggestedYieldToCredit).toBe(0);

    const tiny = computeInvestmentProjection(
      333.33,
      {
        annualRatePct: 7.77,
        liquidity: "instant",
        compounding: "at_maturity",
        lastYieldCreditedAt: "2026-05-01T12:00:00.000Z",
      },
      new Date(2026, 4, 10),
    );
    const raw = 333.33 * 0.0777 * (9 / 365);
    expect(tiny.suggestedYieldToCredit).toBe(Math.round(raw * 100) / 100);
  });
});
