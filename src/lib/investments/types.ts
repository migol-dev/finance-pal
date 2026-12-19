export interface InvestmentProjection {
  balance: number;
  annualRatePct: number;
  dailyYield: number;
  monthlyYield: number;
  annualYield: number;
  effectiveAnnualRatePct: number;
  suggestedYieldToCredit: number;
  daysSinceLastCredit: number;
  daysUntilMaturity: number | null;
  isMatured: boolean;
}
