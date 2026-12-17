import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useFinanceData } from "@/hooks/useFinanceData";
import {
  getUpcomingOccurrencesForFixedItem,
  monthlyAmount,
  type Account,
  type FixedItem,
  type Frequency,
  type ItemType,
  type Transaction,
} from "@/lib/finance";

export type FixedTypeFilter = "all" | ItemType;
export type FixedFrequencyFilter = "all" | Frequency;

export interface FijosState {
  fixedItems: FixedItem[];
  accounts: Account[];
  visibleItems: FixedItem[];
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySaving: number;
  nextUpcoming: (FixedItem & { daysLeft: number }) | null;
  typeFilter: FixedTypeFilter;
  frequencyFilter: FixedFrequencyFilter;
  query: string;
  selectedId: string | null;
  selectedItem: FixedItem | null;
  isMobileDrawerOpen: boolean;
  isFormOpen: boolean;
  editingItem: FixedItem | null;
  deletingItem: FixedItem | null;
  setTypeFilter: (f: FixedTypeFilter) => void;
  setFrequencyFilter: (f: FixedFrequencyFilter) => void;
  setQuery: (q: string) => void;
  setSelectedId: (id: string | null) => void;
  setIsMobileDrawerOpen: (open: boolean) => void;
  setIsFormOpen: (open: boolean) => void;
  setDeletingItem: (item: FixedItem | null) => void;
  handleSelectItem: (id: string) => void;
  handleOpenNew: () => void;
  handleOpenEdit: (item: FixedItem) => void;
  handleSaveItem: (data: Omit<FixedItem, "id">) => Promise<void> | void;
  handleConfirmDelete: () => Promise<void> | void;
}

interface FijosDerived {
  visibleItems: FixedItem[];
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySaving: number;
  nextUpcoming: (FixedItem & { daysLeft: number }) | null;
}

function matchesFilters(
  item: FixedItem,
  typeFilter: FixedTypeFilter,
  frequencyFilter: FixedFrequencyFilter,
  query: string,
): boolean {
  if (typeFilter !== "all" && item.type !== typeFilter) return false;
  if (frequencyFilter !== "all" && item.frequency !== frequencyFilter) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = `${item.concept} ${item.category} ${item.note ?? ""}`.toLowerCase();
  return haystack.includes(q);
}

function findNextUpcoming(
  items: FixedItem[],
  transactions: Transaction[],
): (FixedItem & { daysLeft: number }) | null {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  let best: (FixedItem & { daysLeft: number }) | null = null;

  for (const item of items) {
    if (!item.active) continue;
    const occurrences = getUpcomingOccurrencesForFixedItem(item, transactions, today, 6);
    const nextPending = occurrences.find((occ) => !occ.alreadyRecorded);
    if (!nextPending) continue;
    const daysLeft = nextPending.daysUntil;
    if (!best || daysLeft < best.daysLeft) {
      best = { ...item, daysLeft };
    }
  }
  return best;
}

function deriveFijos(
  fixedItems: FixedItem[],
  transactions: Transaction[],
  typeFilter: FixedTypeFilter,
  frequencyFilter: FixedFrequencyFilter,
  query: string,
): FijosDerived {
  let monthlyIncome = 0;
  let monthlyExpense = 0;
  let monthlySaving = 0;

  for (const item of fixedItems) {
    if (!item.active) continue;
    const amount = monthlyAmount(item);
    if (item.type === "income_fixed") monthlyIncome += amount;
    else if (item.type === "saving_fixed") monthlySaving += amount;
    else monthlyExpense += amount;
  }

  return {
    visibleItems: fixedItems.filter((item) =>
      matchesFilters(item, typeFilter, frequencyFilter, query),
    ),
    monthlyIncome,
    monthlyExpense,
    monthlySaving,
    nextUpcoming: findNextUpcoming(fixedItems, transactions),
  };
}

function useFijosSelection(fixedItems: FixedItem[]) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  useEffect(() => {
    if (fixedItems.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (!selectedId || !fixedItems.some((item) => item.id === selectedId)) {
      setSelectedId(fixedItems[0].id);
    }
  }, [fixedItems, selectedId]);

  const selectedItem = useMemo(
    () => fixedItems.find((item) => item.id === selectedId) ?? null,
    [fixedItems, selectedId],
  );

  const handleSelectItem = useCallback((id: string) => {
    setSelectedId(id);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsMobileDrawerOpen(true);
    }
  }, []);

  return {
    selectedId,
    setSelectedId,
    selectedItem,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
    handleSelectItem,
  };
}

function useFijosForm() {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FixedItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<FixedItem | null>(null);

  const handleOpenNew = useCallback(() => {
    setEditingItem(null);
    setIsFormOpen(true);
  }, []);

  const handleOpenEdit = useCallback((item: FixedItem) => {
    setEditingItem(item);
    setIsFormOpen(true);
  }, []);

  const closeForm = useCallback(() => {
    setIsFormOpen(false);
    setEditingItem(null);
  }, []);

  return {
    isFormOpen,
    setIsFormOpen,
    editingItem,
    deletingItem,
    setDeletingItem,
    handleOpenNew,
    handleOpenEdit,
    closeForm,
  };
}

function useFijosActions(
  form: ReturnType<typeof useFijosForm>,
  finance: ReturnType<typeof useFinanceData>,
) {
  const { addFixed, updateFixed, removeFixed } = finance;
  const { editingItem, deletingItem, closeForm, setDeletingItem } = form;

  const handleSaveItem = useCallback(
    async (data: Omit<FixedItem, "id">) => {
      try {
        if (editingItem) {
          await updateFixed(editingItem.id, data);
          toast.success("Concepto actualizado");
        } else {
          await addFixed(data);
          toast.success("Concepto agregado");
        }
        closeForm();
      } catch {
        toast.error("No se pudo guardar el concepto");
      }
    },
    [addFixed, updateFixed, editingItem, closeForm],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deletingItem) return;
    try {
      await removeFixed(deletingItem.id);
      toast.success("Concepto eliminado");
    } catch {
      toast.error("No se pudo eliminar el concepto");
    }
    setDeletingItem(null);
  }, [removeFixed, deletingItem, setDeletingItem]);

  return { handleSaveItem, handleConfirmDelete };
}

export function useFijosState(): FijosState {
  const finance = useFinanceData();
  const fixedItems = useMemo(() => finance.fixedItems ?? [], [finance.fixedItems]);
  const accounts = useMemo(() => finance.accounts ?? [], [finance.accounts]);
  const transactions = useMemo(() => finance.transactions ?? [], [finance.transactions]);

  const [typeFilter, setTypeFilter] = useState<FixedTypeFilter>("all");
  const [frequencyFilter, setFrequencyFilter] = useState<FixedFrequencyFilter>("all");
  const [query, setQuery] = useState("");

  const derived = useMemo(
    () => deriveFijos(fixedItems, transactions, typeFilter, frequencyFilter, query),
    [fixedItems, transactions, typeFilter, frequencyFilter, query],
  );
  const selection = useFijosSelection(fixedItems);
  const form = useFijosForm();
  const actions = useFijosActions(form, finance);

  return {
    fixedItems,
    accounts,
    visibleItems: derived.visibleItems,
    monthlyIncome: derived.monthlyIncome,
    monthlyExpense: derived.monthlyExpense,
    monthlySaving: derived.monthlySaving,
    nextUpcoming: derived.nextUpcoming,
    typeFilter,
    frequencyFilter,
    query,
    selectedId: selection.selectedId,
    selectedItem: selection.selectedItem,
    isMobileDrawerOpen: selection.isMobileDrawerOpen,
    isFormOpen: form.isFormOpen,
    editingItem: form.editingItem,
    deletingItem: form.deletingItem,
    setTypeFilter,
    setFrequencyFilter,
    setQuery,
    setSelectedId: selection.setSelectedId,
    setIsMobileDrawerOpen: selection.setIsMobileDrawerOpen,
    setIsFormOpen: form.setIsFormOpen,
    setDeletingItem: form.setDeletingItem,
    handleSelectItem: selection.handleSelectItem,
    handleOpenNew: form.handleOpenNew,
    handleOpenEdit: form.handleOpenEdit,
    handleSaveItem: actions.handleSaveItem,
    handleConfirmDelete: actions.handleConfirmDelete,
  };
}
