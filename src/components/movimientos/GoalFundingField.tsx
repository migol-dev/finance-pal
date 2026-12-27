import { useMemo } from "react";
import {
  Account,
  Goal,
  Transaction,
  analyzeGoalFundingPool,
  fmt,
  fromCents,
  getGoalLifecycleState,
} from "@/lib/finance";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PiggyBank } from "lucide-react";

interface GoalFundingFieldProps {
  type: string;
  goals: Goal[];
  transactions: Transaction[];
  accounts: Account[];
  selectedGoalId: string;
  onGoalChange: (goalId: string) => void;
  amount: number;
  countInBudget: boolean;
  onCountInBudgetChange: (v: boolean) => void;
}

function GoalFundingSummary({
  goalName,
  available,
  amount,
  countInBudget,
  onCountInBudgetChange,
}: {
  goalName: string;
  available: number;
  amount: number;
  countInBudget: boolean;
  onCountInBudgetChange: (v: boolean) => void;
}) {
  const excess = Math.max(0, amount - available);
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] text-muted-foreground">
        {excess > 0.005 ? (
          <>
            Cubre <span className="font-mono-tabular font-semibold text-success">{fmt(available)}</span> · Excedente:{" "}
            <span className="font-mono-tabular font-semibold text-warning">{fmt(excess)}</span>
          </>
        ) : (
          <>
            Cubierto 100% con <span className="font-semibold text-foreground">{goalName}</span> (sin doble descuento)
          </>
        )}
      </p>
      <label className="flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer">
        <input
          type="checkbox"
          checked={countInBudget}
          onChange={(e) => onCountInBudgetChange(e.target.checked)}
          className="rounded border-border-subtle"
        />
        <span>Contar también en mi presupuesto mensual</span>
      </label>
    </div>
  );
}

export function GoalFundingField({
  type,
  goals,
  transactions,
  accounts,
  selectedGoalId,
  onGoalChange,
  amount,
  countInBudget,
  onCountInBudgetChange,
}: GoalFundingFieldProps) {
  const readyGoals = useMemo(
    () =>
      goals
        .map((goal) => {
          const pool = analyzeGoalFundingPool(goal, transactions, accounts);
          const lifecycle = getGoalLifecycleState(goal, pool);
          return { goal, lifecycle, available: fromCents(pool.availableInGoalCents) };
        })
        .filter((item) => item.lifecycle === "ready" && item.available > 0),
    [goals, transactions, accounts],
  );

  if (type !== "expense" || readyGoals.length === 0) return null;
  const selected = readyGoals.find((item) => item.goal.id === selectedGoalId);

  return (
    <div className="space-y-2 rounded-lg border border-border-subtle bg-surface-subtle/60 p-2.5">
      <Label className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
        <PiggyBank className="size-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Cubrir con meta cumplida (opcional)</span>
      </Label>
      <Select
        value={selectedGoalId || "none"}
        onValueChange={(value) => onGoalChange(value === "none" ? "" : value)}
      >
        <SelectTrigger className="h-9 text-xs rounded-lg bg-card">
          <SelectValue placeholder="No vincular a ninguna meta" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none" className="text-xs">No vincular a ninguna meta</SelectItem>
          {readyGoals.map(({ goal, available }) => (
            <SelectItem key={goal.id} value={goal.id} className="text-xs">
              {goal.name} ({fmt(available)} disp.)
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {selected && amount > 0 && (
        <GoalFundingSummary
          goalName={selected.goal.name}
          available={selected.available}
          amount={amount}
          countInBudget={countInBudget}
          onCountInBudgetChange={onCountInBudgetChange}
        />
      )}
    </div>
  );
}
