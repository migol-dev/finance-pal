import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useFinanceData } from "@/hooks/useFinanceData";
import { Debt, fmt, isIOweDebt } from "@/lib/finance";
import { Header } from "@/components/app/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  DebtDirectionFilter,
  DebtStatusFilter,
  computeDebtTotals,
  computeDebtsPerPerson,
  getDebtAmortization,
} from "./debt-helpers";
import { DebtListSection } from "./DebtListSection";
import { DebtInspectorContent } from "./DebtInspectorContent";
import { DeudasDialogs } from "./DeudasDialogs";

export function DeudasV2() {
  const { debts, accounts, addDebt, updateDebt, removeDebt, addDebtPayment, removeDebtPayment } =
    useFinanceData();
  const [params] = useSearchParams();

  const [directionFilter, setDirectionFilter] = useState<DebtDirectionFilter>("all");
  const [statusFilter, setStatusFilter] = useState<DebtStatusFilter>("all");
  const [personFilter, setPersonFilter] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const [openNewModal, setOpenNewModal] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [deleteDebt, setDeleteDebt] = useState<Debt | null>(null);
  const [deletePayment, setDeletePayment] = useState<{
    debtId: string;
    paymentId: string;
    amount: number;
  } | null>(null);

  useEffect(() => {
    const id = params.get("id");
    if (id && debts.some((d) => d.id === id)) {
      setSelectedId(id);
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setIsMobileDrawerOpen(true);
      }
    }
  }, [params, debts]);

  const totals = useMemo(() => computeDebtTotals(debts), [debts]);
  const perPerson = useMemo(() => computeDebtsPerPerson(debts), [debts]);

  const visibleDebts = useMemo(() => {
    return debts.filter((d) => {
      const { settled } = getDebtAmortization(d);
      const isOwe = isIOweDebt(d);

      if (directionFilter === "me_deben" && isOwe) return false;
      if (directionFilter === "yo_debo" && !isOwe) return false;

      if (statusFilter === "pending" && settled) return false;
      if (statusFilter === "settled" && !settled) return false;

      if (personFilter && d.person.trim().toLowerCase() !== personFilter) return false;

      if (query.trim()) {
        const q = query.toLowerCase();
        if (!d.person.toLowerCase().includes(q) && !d.concept.toLowerCase().includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [debts, directionFilter, statusFilter, personFilter, query]);

  const selectedDebt = useMemo(() => debts.find((d) => d.id === selectedId) || null, [debts, selectedId]);

  const handleSelectDebt = (d: Debt) => {
    setSelectedId(d.id);
    if (window.innerWidth < 1024) {
      setIsMobileDrawerOpen(true);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] pb-24 text-foreground">
      <Header
        title="Deudas y Préstamos"
        subtitle="Control de amortización, cobros y pagos a terceros"
        action={
          <Button
            onClick={() => setOpenNewModal(true)}
            className="rounded-xl gradient-primary text-primary-foreground border-0 shadow-glow h-9 sm:h-10 text-xs sm:text-sm px-2.5 sm:px-4 font-medium shrink-0"
          >
            <Plus className="size-3.5 sm:size-4 mr-1 sm:mr-1.5" />
            <span className="hidden sm:inline">Nueva Deuda</span>
            <span className="sm:hidden">Deuda</span>
          </Button>
        }
      />

      <section className="px-4 sm:px-6 mb-6">
        <div className="py-4 border-y border-[#E4E0D8] dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
              Balance Neto de Deudas
            </span>
            <div className="flex items-baseline gap-3 mt-1 flex-wrap">
              <span
                className={`text-3xl sm:text-4xl font-extrabold font-mono-tabular tracking-tight ${
                  totals.netBalance > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : totals.netBalance < 0
                    ? "text-rose-700 dark:text-rose-400"
                    : "text-foreground"
                }`}
              >
                {totals.netBalance > 0 ? `+${fmt(totals.netBalance)}` : fmt(totals.netBalance)}
              </span>
              <span
                className={`text-xs font-semibold font-mono-tabular px-2.5 py-0.5 rounded-full border ${
                  totals.netBalance >= 0
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                    : "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20"
                }`}
              >
                {totals.netBalance >= 0 ? "A tu favor" : "En contra"}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Diferencia neta entre activos y pasivos por cobrar y pagar
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:gap-8 pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-[#E4E0D8] dark:border-white/10 md:pl-8 shrink-0">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <ArrowDownLeft className="size-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} />
                Me deben (Por cobrar)
              </span>
              <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
                {fmt(totals.pendingToCollect)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Cobrado <span className="font-mono-tabular font-medium">{fmt(totals.collectedLent)}</span> de{" "}
                <span className="font-mono-tabular">{fmt(totals.totalLent)}</span>
              </p>
            </div>

            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <ArrowUpRight className="size-3.5 text-rose-600 dark:text-rose-400" strokeWidth={1.75} />
                Mis deudas (Por pagar)
                <span className="sr-only">Yo debo (Por pagar)</span>
              </span>
              <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-rose-700 dark:text-rose-400 mt-1">
                {fmt(totals.pendingToPay)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Abonado <span className="font-mono-tabular font-medium">{fmt(totals.paidBorrowed)}</span> de{" "}
                <span className="font-mono-tabular">{fmt(totals.totalBorrowed)}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {perPerson.length > 0 && (
        <section className="px-4 sm:px-6 mb-5" aria-label="Filtro por persona">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
              Contactos con deuda
            </span>
            {personFilter && (
              <button
                onClick={() => setPersonFilter(null)}
                className="text-xs text-primary font-semibold hover:underline"
              >
                Limpiar filtro de persona
              </button>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {perPerson.map((p) => {
              const key = p.person.trim().toLowerCase();
              const active = personFilter === key;
              const allSettled = p.settled === p.count;
              return (
                <button
                  key={key}
                  onClick={() => setPersonFilter(active ? null : key)}
                  className={`shrink-0 rounded-xl border p-2.5 min-w-[140px] text-left transition active:scale-[0.98] ${
                    active
                      ? "border-primary bg-primary/10 text-primary font-medium"
                      : "border-[#E4E0D8] dark:border-white/10 bg-card hover:border-primary/40 text-foreground"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <p className="font-semibold text-xs truncate flex-1">{p.person}</p>
                    {allSettled && <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    {p.count} {p.count === 1 ? "registro" : "registros"}
                  </p>
                  <p className="text-xs font-bold font-mono-tabular mt-1 text-foreground">{fmt(p.pending)}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="px-4 sm:px-6 mb-6 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-muted/40 border border-[#E4E0D8] dark:border-white/10">
            {(
              [
                { k: "all", label: "Todas" },
                { k: "me_deben", label: "Me deben" },
                { k: "yo_debo", label: "Yo debo" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.k}
                onClick={() => setDirectionFilter(tab.k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  directionFilter === tab.k
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-muted/40 border border-[#E4E0D8] dark:border-white/10">
            {(
              [
                { k: "all", label: "Todos los estados" },
                { k: "pending", label: "Pendientes" },
                { k: "settled", label: "Saldadas" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.k}
                onClick={() => setStatusFilter(tab.k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  statusFilter === tab.k
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por persona, concepto o motivo..."
            className="pl-9 pr-9 h-10 rounded-xl bg-card border-[#E4E0D8] dark:border-white/10 text-xs sm:text-sm"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 size-5 flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </section>

      <main className="px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <DebtListSection
            totalDebtsCount={debts.length}
            visibleDebts={visibleDebts}
            selectedId={selectedId}
            onSelectDebt={handleSelectDebt}
            onOpenNew={() => setOpenNewModal(true)}
            onResetFilters={() => {
              setDirectionFilter("all");
              setStatusFilter("all");
              setPersonFilter(null);
              setQuery("");
            }}
          />

          <aside className="hidden lg:block lg:col-span-5 sticky top-20" aria-label="Inspector de deuda">
            {selectedDebt ? (
              <DebtInspectorContent
                debt={selectedDebt}
                accounts={accounts}
                onClose={() => setSelectedId(null)}
                onEdit={() => setEditingDebt(selectedDebt)}
                onDelete={() => setDeleteDebt(selectedDebt)}
                onAddPayment={(payment) => addDebtPayment(selectedDebt.id, payment)}
                onDeletePayment={(paymentId, amount) =>
                  setDeletePayment({ debtId: selectedDebt.id, paymentId, amount })
                }
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-[#E4E0D8] dark:border-white/10 p-10 text-center flex flex-col items-center justify-center bg-card/40">
                <SlidersHorizontal className="size-8 text-muted-foreground mb-3" strokeWidth={1.5} />
                <h4 className="font-display-v2 text-base font-semibold text-foreground mb-1">
                  Inspector de Amortización
                </h4>
                <p className="text-xs text-muted-foreground max-w-[260px] leading-relaxed">
                  Selecciona una deuda de la lista para registrar abonos con un toque, consultar el historial de pagos o editar sus valores.
                </p>
              </div>
            )}
          </aside>
        </div>
      </main>

      <DeudasDialogs
        selectedDebt={selectedDebt}
        accounts={accounts}
        isMobileDrawerOpen={isMobileDrawerOpen}
        setIsMobileDrawerOpen={setIsMobileDrawerOpen}
        openNewModal={openNewModal}
        setOpenNewModal={setOpenNewModal}
        editingDebt={editingDebt}
        setEditingDebt={setEditingDebt}
        deleteDebt={deleteDebt}
        setDeleteDebt={setDeleteDebt}
        deletePayment={deletePayment}
        setDeletePayment={setDeletePayment}
        selectedId={selectedId}
        setSelectedId={setSelectedId}
        addDebt={addDebt}
        updateDebt={updateDebt}
        removeDebt={removeDebt}
        addDebtPayment={addDebtPayment}
        removeDebtPayment={removeDebtPayment}
      />
    </div>
  );
}
