import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useFinanceData } from "@/hooks/useFinanceData";
import {
  DebtPayment,
  MONTHS,
  PAYMENT_METHOD_LABEL,
  getCategoriesMap,
  isIOweDebt,
  parseDateLocal,
} from "@/lib/finance";
import { isSupabaseEnabled } from "@/lib/supabase";
import type { DatePresetKey, GroupedDay, MovimientoRow, TxType } from "../types";

export function useMovimientosState() {
  const {
    transactions,
    addTx,
    updateTx,
    removeTx,
    uploadReceipt,
    removeDebt,
    removeDebtPayment,
    activeYear,
    activeMonth,
    setActive,
    debts,
    accounts,
    customCategories = [],
    syncFiltersToURL,
    setSyncFiltersToURL,
  } = useFinanceData();

  const syncInlineReceipt = useCallback(
    async (txId: string | void, receiptValue?: string) => {
      if (
        !txId ||
        !receiptValue ||
        !receiptValue.startsWith("data:image/") ||
        !uploadReceipt ||
        !isSupabaseEnabled
      ) {
        return;
      }
      const match = receiptValue.match(/^data:(image\/[^;]+);base64,/);
      const mimeType = match?.[1] || "image/webp";
      try {
        await uploadReceipt({ transactionId: txId, file: receiptValue, mimeType });
      } catch {
        // Respaldo local comprimido permanece intacto si no hay red
      }
    },
    [uploadReceipt]
  );

  const categoriesMap = useMemo(() => getCategoriesMap(customCategories), [customCategories]);
  const [params, setParams] = useSearchParams();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | TxType>("all");
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [datePreset, setDatePreset] = useState<DatePresetKey>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isEditingSelected, setIsEditingSelected] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newDefaultType, setNewDefaultType] = useState<TxType>("expense");
  const [deleteConfirm, setDeleteConfirm] = useState<MovimientoRow | null>(null);
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false);

  useEffect(() => {
    const n = params.get("new");
    if (n === "income" || n === "expense" || n === "saving" || n === "transfer") {
      setNewDefaultType(n as TxType);
      setIsNewModalOpen(true);
      params.delete("new");
      setParams(params, { replace: true });
    }

    const targetId = params.get("id");
    if (targetId) {
      const targetTx = transactions.find((t) => t.id === targetId);
      if (targetTx) {
        const d = parseDateLocal(targetTx.date);
        if (d.getFullYear() !== activeYear || d.getMonth() !== activeMonth) {
          setActive(d.getFullYear(), d.getMonth());
        }
      }
      setSelectedId(targetId);
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setIsMobileDrawerOpen(true);
      }
      const next = new URLSearchParams(params);
      next.delete("id");
      setParams(next, { replace: true });
    }

    const qsync = params.get("sync");
    if (syncFiltersToURL || qsync === "1" || qsync === "true") {
      setQuery(params.get("q") ?? "");
      setFilter((params.get("filter") as TxType | "all") ?? "all");
      setAccountFilter(params.get("account") ?? "all");
      setCategoryFilter(params.get("category") ?? "all");
      setDatePreset((params.get("datePreset") as DatePresetKey) ?? "all");
      setDateFrom(params.get("dateFrom") ?? "");
      setDateTo(params.get("dateTo") ?? "");
      if (qsync === "1" || qsync === "true") setSyncFiltersToURL(true);
    }
  }, [params, setParams, syncFiltersToURL, setSyncFiltersToURL, transactions, activeYear, activeMonth, setActive]);

  useEffect(() => {
    if (!syncFiltersToURL) return;
    const np = new URLSearchParams();
    if (query) np.set("q", query);
    if (filter !== "all") np.set("filter", filter);
    if (accountFilter !== "all") np.set("account", accountFilter);
    if (categoryFilter !== "all") np.set("category", categoryFilter);
    if (datePreset !== "all") np.set("datePreset", datePreset);
    if (dateFrom) np.set("dateFrom", dateFrom);
    if (dateTo) np.set("dateTo", dateTo);
    np.set("sync", "1");
    setParams(np, { replace: true });
  }, [filter, accountFilter, categoryFilter, query, datePreset, dateFrom, dateTo, syncFiltersToURL, setParams]);

  const inMonth = useMemo(
    () =>
      transactions.filter((t) => {
        const d = parseDateLocal(t.date);
        return d.getFullYear() === activeYear && d.getMonth() === activeMonth;
      }),
    [transactions, activeYear, activeMonth]
  );

  const buildDebtRows = useCallback(
    (onlyMonth: boolean) => {
      const rows: MovimientoRow[] = [];
      debts.forEach((d) => {
        const isYoDebo = isIOweDebt(d);
        const dd = parseDateLocal(d.date);
        if (!onlyMonth || (dd.getFullYear() === activeYear && dd.getMonth() === activeMonth)) {
          rows.push({
            id: `debt-${d.id}`,
            type: isYoDebo ? "income" : "expense",
            category: "Deudas",
            concept: isYoDebo ? `Deuda con ${d.person}` : `Préstamo a ${d.person}`,
            amount: d.amount,
            date: d.date,
            note: d.concept,
            icon: d.icon,
            accountId: d.accountId,
            _virtual: true,
            _debtId: d.id,
          });
        }
        (d.payments || []).forEach((p: DebtPayment) => {
          const pd = parseDateLocal(p.date);
          if (!onlyMonth || (pd.getFullYear() === activeYear && pd.getMonth() === activeMonth)) {
            rows.push({
              id: `pay-${d.id}-${p.id}`,
              type: isYoDebo ? "expense" : "income",
              category: "Deudas",
              concept: isYoDebo ? `Pago a ${d.person}` : `Abono a ${d.person}`,
              amount: p.amount,
              date: p.date,
              note: p.note,
              icon: d.icon,
              paymentMethod: p.paymentMethod,
              accountId: p.accountId,
              _virtual: true,
              _debtId: d.id,
            });
          }
        });
      });
      return rows;
    },
    [debts, activeYear, activeMonth]
  );

  const allRows: MovimientoRow[] = useMemo(() => {
    if (datePreset === "all") {
      return [...inMonth.map((t) => t as MovimientoRow), ...buildDebtRows(true)];
    }
    return [...transactions.map((t) => t as MovimientoRow), ...buildDebtRows(false)];
  }, [datePreset, inMonth, transactions, buildDebtRows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const dateOnly = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    let startDate: Date | undefined;
    let endDate: Date | undefined;

    if (datePreset && datePreset !== "all") {
      const today = new Date();
      if (datePreset === "today") {
        startDate = dateOnly(today);
        endDate = dateOnly(today);
      } else if (datePreset === "yesterday") {
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        startDate = dateOnly(y);
        endDate = dateOnly(y);
      } else if (datePreset === "last7") {
        const s = new Date(today);
        s.setDate(s.getDate() - 6);
        startDate = dateOnly(s);
        endDate = dateOnly(today);
      } else if (datePreset === "last30") {
        const s = new Date(today);
        s.setDate(s.getDate() - 29);
        startDate = dateOnly(s);
        endDate = dateOnly(today);
      } else if (datePreset === "custom" && dateFrom) {
        const d1 = dateOnly(parseDateLocal(dateFrom));
        const d2 = dateTo ? dateOnly(parseDateLocal(dateTo)) : d1;
        startDate = d1 <= d2 ? d1 : d2;
        endDate = d1 <= d2 ? d2 : d1;
      }
    }

    return allRows
      .filter((t) => filter === "all" || t.type === filter)
      .filter((t) => accountFilter === "all" || t.accountId === accountFilter || t.transferToAccountId === accountFilter)
      .filter((t) => categoryFilter === "all" || t.category === categoryFilter)
      .filter((t) => {
        if (!q) return true;
        const pmLabel = t.paymentMethod ? PAYMENT_METHOD_LABEL[t.paymentMethod] ?? "" : "";
        return (
          (t.concept || "").toLowerCase().includes(q) ||
          (t.category || "").toLowerCase().includes(q) ||
          (t.note || "").toLowerCase().includes(q) ||
          (t.externalPayee?.name || "").toLowerCase().includes(q) ||
          pmLabel.toLowerCase().includes(q)
        );
      })
      .filter((t) => {
        if (!startDate || !endDate) return true;
        const d = dateOnly(parseDateLocal(t.date));
        return d >= startDate && d <= endDate;
      })
      .sort((a, b) => parseDateLocal(b.date).getTime() - parseDateLocal(a.date).getTime());
  }, [allRows, filter, accountFilter, categoryFilter, query, datePreset, dateFrom, dateTo]);

  const groupedDays: GroupedDay[] = useMemo(() => {
    const groups: GroupedDay[] = [];
    const map = new Map<string, MovimientoRow[]>();

    filtered.forEach((item) => {
      const key = item.date.slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    });

    map.forEach((items, key) => {
      const d = parseDateLocal(key);
      const displayDate = `${d.getDate()} de ${MONTHS[d.getMonth()] ?? ""}, ${d.getFullYear()}`;
      const dailyNet = items.reduce((acc, t) => {
        if (t.type === "income") return acc + t.amount;
        if (t.type === "expense" || t.type === "saving") return acc - t.amount;
        return acc;
      }, 0);
      groups.push({ dateKey: key, displayDate, items, dailyNet });
    });

    return groups;
  }, [filtered]);

  const selectedRow = useMemo(
    () => (selectedId ? allRows.find((r) => r.id === selectedId) ?? null : null),
    [allRows, selectedId]
  );

  useEffect(() => {
    setIsEditingSelected(false);
  }, [selectedId]);

  const secondaryActiveCount = useMemo(() => {
    let count = 0;
    if (accountFilter !== "all") count += 1;
    if (categoryFilter !== "all") count += 1;
    if (datePreset !== "all") count += 1;
    if (filter === "saving" || filter === "transfer") count += 1;
    return count;
  }, [accountFilter, categoryFilter, datePreset, filter]);

  const hasActiveFilters =
    filter !== "all" ||
    accountFilter !== "all" ||
    categoryFilter !== "all" ||
    datePreset !== "all" ||
    query.trim() !== "";

  const resetFilters = () => {
    setFilter("all");
    setAccountFilter("all");
    setCategoryFilter("all");
    setDatePreset("all");
    setDateFrom("");
    setDateTo("");
    setQuery("");
  };

  const handleSelectRow = (row: MovimientoRow) => {
    setSelectedId(row.id);
    if (window.innerWidth < 1024) setIsMobileDrawerOpen(true);
  };

  const handleOpenNew = (initialType: TxType = "expense") => {
    setNewDefaultType(initialType);
    setIsNewModalOpen(true);
  };

  return {
    accounts,
    activeMonth,
    activeYear,
    customCategories,
    categoriesMap,
    addTx,
    updateTx,
    removeTx,
    removeDebt,
    removeDebtPayment,
    syncInlineReceipt,
    query,
    filtered,
    setQuery,
    filter,
    setFilter,
    accountFilter,
    setAccountFilter,
    categoryFilter,
    setCategoryFilter,
    datePreset,
    setDatePreset,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    isMoreFiltersOpen,
    setIsMoreFiltersOpen,
    secondaryActiveCount,
    hasActiveFilters,
    resetFilters,
    groupedDays,
    selectedId,
    setSelectedId,
    selectedRow,
    isEditingSelected,
    setIsEditingSelected,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
    isNewModalOpen,
    setIsNewModalOpen,
    newDefaultType,
    deleteConfirm,
    setDeleteConfirm,
    handleSelectRow,
    handleOpenNew,
  };
}
