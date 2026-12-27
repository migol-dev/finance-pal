import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { GoalInspectorContent } from "@/components/metas/GoalInspectorContent";
import { GoalFundingField } from "@/components/movimientos/GoalFundingField";
import type { Account, Goal, Transaction } from "@/lib/finance";

const BANK_ID = "11111111-1111-4111-8111-111111111111";
const GOAL_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const accounts: Account[] = [
  { id: BANK_ID, name: "Débito BBVA", type: "bank", initialBalance: 10000 },
];

const readyGoal: Goal = {
  id: GOAL_ID,
  name: "Viaje a Cancún",
  target: 15000,
  saved: 15000,
  emoji: "plane",
  color: "gradient-primary",
  achievedAt: "2026-12-01T12:00:00.000Z",
  contributions: [
    {
      id: "55555555-5555-4555-8555-555555555555",
      date: "2026-12-01T12:00:00.000Z",
      amount: 15000,
      accountId: BANK_ID,
    },
  ],
};

describe("Metas spend & finalize UI flows", () => {
  it("shows spend and finalize actions for ready goals and invokes callbacks", () => {
    const onOpenSpend = vi.fn();
    const onOpenFinalize = vi.fn();

    render(
      <MemoryRouter>
        <GoalInspectorContent
          goal={readyGoal}
          accounts={accounts}
          transactions={[]}
          onClose={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onTogglePin={vi.fn()}
          onContribute={vi.fn()}
          onOpenSpend={onOpenSpend}
          onOpenFinalize={onOpenFinalize}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Usar ahorro de la meta")).toBeInTheDocument();
    expect(screen.getByText("Disponible para gastar")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Registrar gasto de meta" }));
    expect(onOpenSpend).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Finalizar meta" }));
    expect(onOpenFinalize).toHaveBeenCalledTimes(1);
  });

  it("shows finalized badge and reopen button when goal is finalized", () => {
    const onReopen = vi.fn().mockResolvedValue(undefined);
    const finalizedGoal: Goal = {
      ...readyGoal,
      finalizedAt: "2026-12-20T12:00:00.000Z",
    };

    render(
      <MemoryRouter>
        <GoalInspectorContent
          goal={finalizedGoal}
          accounts={accounts}
          transactions={[]}
          onClose={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onTogglePin={vi.fn()}
          onContribute={vi.fn()}
          onReopen={onReopen}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Meta cumplida y finalizada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reabrir meta/i }));
    expect(onReopen).toHaveBeenCalledTimes(1);
  });

  it("renders GoalFundingField only for expense when ready goals have available funds", () => {
    const { rerender } = render(
      <GoalFundingField
        type="income"
        goals={[readyGoal]}
        transactions={[]}
        accounts={accounts}
        selectedGoalId=""
        onGoalChange={vi.fn()}
        amount={5000}
        countInBudget={false}
        onCountInBudgetChange={vi.fn()}
      />,
    );
    expect(screen.queryByText(/Cubrir con meta cumplida/i)).not.toBeInTheDocument();

    rerender(
      <GoalFundingField
        type="expense"
        goals={[readyGoal]}
        transactions={[] as Transaction[]}
        accounts={accounts}
        selectedGoalId={GOAL_ID}
        onGoalChange={vi.fn()}
        amount={16000}
        countInBudget={false}
        onCountInBudgetChange={vi.fn()}
      />,
    );
    expect(screen.getByText(/Cubrir con meta cumplida/i)).toBeInTheDocument();
    expect(screen.getByText(/Excedente:/i)).toBeInTheDocument();
  });

  it("shows surplus destination notice when a goal with transferred surplus is reopened (M7)", () => {
    const destGoalId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const destGoal: Goal = {
      id: destGoalId,
      name: "Viaje a Japón",
      target: 5000,
      saved: 1500,
      emoji: "plane",
      color: "gradient-primary",
    };
    const reopenedGoal: Goal = {
      id: GOAL_ID,
      name: "Laptop",
      target: 1000,
      saved: 1500,
      emoji: "laptop",
      color: "gradient-primary",
      achievedAt: "2026-12-01T12:00:00.000Z",
      surplusDispositions: [
        {
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          date: "2026-12-20T12:00:00.000Z",
          kind: "transfer_to_goal",
          amountCents: 150000,
          targetGoalId: destGoalId,
        },
      ],
    };

    render(
      <MemoryRouter>
        <GoalInspectorContent
          goal={reopenedGoal}
          goals={[reopenedGoal, destGoal]}
          accounts={accounts}
          transactions={[]}
          onClose={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onTogglePin={vi.fn()}
          onContribute={vi.fn()}
          onOpenSpend={vi.fn()}
          onOpenFinalize={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Saldo agotado · cerrar meta/i)).toBeInTheDocument();
    expect(screen.getByText(/transferido a/i)).toBeInTheDocument();
    expect(screen.getByText("Viaje a Japón")).toBeInTheDocument();
  });
});
