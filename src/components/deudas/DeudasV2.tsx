import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useFinanceData } from "@/hooks/useFinanceData";
import { Debt, fmt, isIOweDebt } from "@/lib/finance";
import { PageHeader } from "@/components/app/PageHeader";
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

function DeudasHeader({ onNew }: { onNew: () => void }) {
  return (
    <PageHeader
      title="Deudas y Préstamos"
      subtitle="Control de amortización, cobros y pagos a terceros"
      actions={
        <Button
          onClick={onNew}
          aria-label="Nueva deuda"
          title="Nueva deuda"
          className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 rounded-lg text-xs sm:text-sm px-2.5 sm:px-4 font-medium gap-1.5 shrink-0"
        >
          <Plus className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">Nueva Deuda</span>
        </Button>
      }
    />
  );
}

function DeudasSummary({ debts }: { debts: Debt[] }) {
  const totals = useMemo(() => computeDebtTotals(debts), [debts]);
  const balanceTone =
    totals.netBalance > 0 ? "text-success" : totals.netBalance < 0 ? "text-destructive" : "text-foreground";
  const balanceBadge =
    totals.netBalance >= 0
      ? "bg-success/10 text-success border-success/20"
      : "bg-destructive/10 text-destructive border-destructive/20";

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-4 mb-6">
      <div className="py-4 border-y border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
            Balance Neto de Deudas
          </span>
          <div className="flex items-baseline gap-3 mt-1 flex-wrap">
            <span className={`text-3xl sm:text-4xl font-extrabold font-mono-tabular tracking-tight ${balanceTone}`}>
              {totals.netBalance > 0 ? `+${fmt(totals.netBalance)}` : fmt(totals.netBalance)}
            </span>
            <span className={`text-xs font-semibold font-mono-tabular px-2.5 py-0.5 rounded-full border ${balanceBadge}`}>
              {totals.netBalance >= 0 ? "A tu favor" : "En contra"}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Diferencia neta entre activos y pasivos por cobrar y pagar
          </p>
        </div>

        <div className="grid grid-cols-2 gap-6 sm:gap-8 pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-border-subtle md:pl-8 shrink-0">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <ArrowDownLeft className="size-3.5 text-success" strokeWidth={1.75} aria-hidden="true" />
              Me deben (Por cobrar)
            </span>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-success mt-1">
              {fmt(totals.pendingToCollect)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Cobrado <span className="font-mono-tabular font-medium">{fmt(totals.collectedLent)}</span> de{" "}
              <span className="font-mono-tabular">{fmt(totals.totalLent)}</span>
            </p>
          </div>

          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <ArrowUpRight className="size-3.5 text-destructive" strokeWidth={1.75} aria-hidden="true" />
              Mis deudas (Por pagar)
              <span className="sr-only">Yo debo (Por pagar)</span>
            </span>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-destructive mt-1">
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
  );
}

function DeudasContacts({
  debts,
  personFilter,
  onPersonFilterChange,
}: {
  debts: Debt[];
  personFilter: string | null;
  onPersonFilterChange: (value: string | null) => void;
}) {
  const perPerson = useMemo(() => computeDebtsPerPerson(debts), [debts]);
  if (perPerson.length === 0) return null;

  return (
    <section className="px-4 sm:px-6 lg:px-0 mb-5" aria-label="Filtro por persona">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
          Contactos con deuda
        </span>
        {personFilter && (
          <button
            type="button"
            onClick={() => onPersonFilterChange(null)}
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
              type="button"
              onClick={() => onPersonFilterChange(active ? null : key)}
              className={`shrink-0 rounded-xl border p-2.5 min-w-[140px] text-left transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.98] ${
                active
                  ? "border-primary bg-primary/10 text-primary font-medium"
                  : "border-border-subtle bg-card hover:border-primary/40 text-foreground"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <p className="font-semibold text-xs truncate flex-1">{p.person}</p>
                {allSettled && <CheckCircle2 className="size-3 text-success shrink-0" aria-hidden="true" />}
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
  );
}

const DIRECTION_TABS = [
  { k: "all", label: "Todas" },
  { k: "me_deben", label: "Me deben" },
  { k: "yo_debo", label: "Yo debo" },
] as const;

const STATUS_TABS = [
  { k: "all", label: "Todos los estados" },
  { k: "pending", label: "Pendientes" },
  { k: "settled", label: "Saldadas" },
] as const;

function DeudasFilters({
  directionFilter,
  statusFilter,
  query,
  onDirectionFilterChange,
  onStatusFilterChange,
  onQueryChange,
}: {
  directionFilter: DebtDirectionFilter;
  statusFilter: DebtStatusFilter;
  query: string;
  onDirectionFilterChange: (value: DebtDirectionFilter) => void;
  onStatusFilterChange: (value: DebtStatusFilter) => void;
  onQueryChange: (value: string) => void;
}) {
  return (
    <section className="px-4 sm:px-6 lg:px-0 mb-6 space-y-3">
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-muted/40 border border-border-subtle">
          {DIRECTION_TABS.map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => onDirectionFilterChange(tab.k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                directionFilter === tab.k
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-muted/40 border border-border-subtle">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => onStatusFilterChange(tab.k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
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
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar por persona, concepto o motivo..."
          className="pl-9 pr-9 h-10 rounded-lg bg-card border-border-subtle text-xs sm:text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label="Limpiar búsqueda"
            className="absolute right-3 top-1/2 -translate-y-1/2 size-5 flex items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}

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

  const selectedDebt = useMemo(
    () => debts.find((d) => d.id === selectedId) || null,
    [debts, selectedId],
  );

  const handleSelectDebt = (d: Debt) => {
    setSelectedId(d.id);
    if (window.innerWidth < 1024) {
      setIsMobileDrawerOpen(true);
    }
  };

  const resetFilters = () => {
    setDirectionFilter("all");
    setStatusFilter("all");
    setPersonFilter(null);
    setQuery("");
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] pb-24 text-foreground">
      <DeudasHeader onNew={() => setOpenNewModal(true)} />
      <div className="pt-4">
        <DeudasSummary debts={debts} />
        <DeudasContacts
          debts={debts}
          personFilter={personFilter}
          onPersonFilterChange={setPersonFilter}
        />
        <DeudasFilters
          directionFilter={directionFilter}
          statusFilter={statusFilter}
          query={query}
          onDirectionFilterChange={setDirectionFilter}
          onStatusFilterChange={setStatusFilter}
          onQueryChange={setQuery}
        />
      </div>

      <section className="px-4 sm:px-6 lg:px-0" aria-label="Listado de deudas">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <DebtListSection
            totalDebtsCount={debts.length}
            visibleDebts={visibleDebts}
            selectedId={selectedId}
            onSelectDebt={handleSelectDebt}
            onOpenNew={() => setOpenNewModal(true)}
            onResetFilters={resetFilters}
          />

          <aside
            className="hidden lg:block lg:col-span-5 sticky top-20"
            aria-label="Inspector de deuda"
          >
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
              <div className="rounded-xl border border-dashed border-border-subtle p-10 text-center flex flex-col items-center justify-center bg-card/40">
                <SlidersHorizontal
                  className="size-8 text-muted-foreground mb-3"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <h4 className="text-base font-semibold text-foreground mb-1">
                  Inspector de Amortización
                </h4>
                <p className="text-xs text-muted-foreground max-w-[260px] leading-relaxed">
                  Selecciona una deuda de la lista para registrar abonos con un toque, consultar
                  el historial de pagos o editar sus valores.
                </p>
              </div>
            )}
          </aside>
        </div>
      </section>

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
