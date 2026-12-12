import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useFinanceData } from "@/hooks/useFinanceData";
import { getCategoriesIconMap } from "@/lib/finance";
import {
  computeAllBudgetProgress,
  evaluateBudgetStatus,
  fromCents,
  toCents,
  type Budget,
  type BudgetProgress,
} from "@/lib/budgets";
import type { BudgetFilterMode } from "./BudgetSummaryRail";

function filterProgressItems(
  items: BudgetProgress[],
  filter: BudgetFilterMode,
  search: string,
): BudgetProgress[] {
  const q = search.trim().toLowerCase();
  return items.filter((item) => {
    if (filter === "archived" && !item.budget.archived) return false;
    if (filter !== "archived" && item.budget.archived) return false;
    if (filter === "warning" && item.status !== "warning") return false;
    if (filter === "exceeded" && item.status !== "exceeded") return false;
    if (q && !item.budget.category.toLowerCase().includes(q)) return false;
    return true;
  });
}

function summarizeBudgets(allItems: BudgetProgress[]) {
  const activeItems = allItems.filter((p) => !p.budget.archived);
  let budgetedCents = 0;
  let spentCents = 0;
  let warning = 0;
  let exceeded = 0;

  for (const item of activeItems) {
    budgetedCents += toCents(item.budget.amount);
    spentCents += toCents(item.spent);
    if (item.status === "warning") warning++;
    if (item.status === "exceeded") exceeded++;
  }

  const globalPct = budgetedCents > 0 ? Math.round((spentCents / budgetedCents) * 1000) / 10 : 0;
  const globalStatus = evaluateBudgetStatus(globalPct, [80, 100]).status;

  return {
    totalBudgeted: fromCents(budgetedCents),
    totalSpent: fromCents(spentCents),
    globalPct,
    globalStatus,
    counts: {
      active: activeItems.length,
      warning,
      exceeded,
      archived: allItems.length - activeItems.length,
    },
  };
}

function useBudgetCrudActions(deps: {
  editingBudget: Budget | null;
  deletingBudget: Budget | null;
  setDeletingBudget: (b: Budget | null) => void;
  addBudget: (data: { category: string; amount: number; alertThresholds: number[] }) => Promise<unknown>;
  updateBudget: (id: string, data: { category: string; amount: number; alertThresholds: number[] }) => Promise<unknown>;
  removeBudget: (id: string) => Promise<unknown>;
  archiveBudget: (id: string, archived: boolean) => Promise<unknown>;
}) {
  const handleSave = async (payload: { category: string; amount: number; alertThresholds: number[] }) => {
    if (deps.editingBudget) {
      await deps.updateBudget(deps.editingBudget.id, payload);
      toast.success("Presupuesto actualizado");
    } else {
      await deps.addBudget(payload);
      toast.success("Presupuesto creado");
    }
  };

  const handleToggleArchive = async (budget: Budget) => {
    await deps.archiveBudget(budget.id, !budget.archived);
    toast.success(budget.archived ? "Presupuesto restaurado" : "Presupuesto archivado");
  };

  const handleConfirmDelete = async () => {
    if (!deps.deletingBudget) return;
    await deps.removeBudget(deps.deletingBudget.id);
    deps.setDeletingBudget(null);
    toast.success("Presupuesto eliminado");
  };

  return { handleSave, handleToggleArchive, handleConfirmDelete };
}

export function usePresupuestosState() {
  const finance = useFinanceData();
  const budgets = useMemo(() => finance.budgets ?? [], [finance.budgets]);
  const transactions = useMemo(() => finance.transactions ?? [], [finance.transactions]);
  const accounts = useMemo(() => finance.accounts ?? [], [finance.accounts]);

  const [filter, setFilter] = useState<BudgetFilterMode>("active");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [deletingBudget, setDeletingBudget] = useState<Budget | null>(null);

  const categoryIcons = useMemo(() => getCategoriesIconMap(finance.customCategories), [finance.customCategories]);

  const allProgress = useMemo(
    () =>
      computeAllBudgetProgress(
        budgets,
        transactions,
        {
          year: finance.activeYear,
          month: finance.activeMonth,
          knownCategories: Object.keys(categoryIcons),
          accountIds: accounts.map((a) => a.id),
        },
        true,
      ),
    [budgets, transactions, accounts, finance.activeYear, finance.activeMonth, categoryIcons],
  );

  const summary = useMemo(() => summarizeBudgets(allProgress), [allProgress]);
  const visibleItems = useMemo(() => filterProgressItems(allProgress, filter, search), [allProgress, filter, search]);
  const actions = useBudgetCrudActions({
    editingBudget,
    deletingBudget,
    setDeletingBudget,
    addBudget: finance.addBudget,
    updateBudget: finance.updateBudget,
    removeBudget: finance.removeBudget,
    archiveBudget: finance.archiveBudget,
  });

  return {
    budgets,
    activeYear: finance.activeYear,
    activeMonth: finance.activeMonth,
    filter,
    setFilter,
    search,
    setSearch,
    formOpen,
    setFormOpen,
    editingBudget,
    setEditingBudget,
    deletingBudget,
    setDeletingBudget,
    categoryIcons,
    summary,
    visibleItems,
    ...actions,
  };
}
