import { memo, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ChevronDown, Copy, Pencil, PieChart, SlidersHorizontal, Trash2 } from "lucide-react";
import DenominationsEditor from "@/components/ui/DenominationsEditor";
import { DonutChart } from "@/components/charts/DonutChart";
import { AppIcon } from "@/components/icons/AppIcon";
import { Button } from "@/components/ui/button";
import { useFinanceData } from "@/hooks/useFinanceData";
import {
  cashTotalFromDenominations,
  fmt,
  fmtDate,
  type Account,
  type Denomination,
  type Transaction,
} from "@/lib/finance";
import { computeDenominationsDistribution } from "@/lib/distribution";
import { cn } from "@/lib/utils";
import type { AccountWithMetrics } from "./useCuentasState";

interface AccountInspectorPanelProps {
  item: AccountWithMetrics | null;
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
}

const TYPE_LABEL: Record<Account["type"], string> = {
  bank: "Cuenta bancaria",
  cash: "Efectivo",
  other: "Otra cuenta",
};

function ClabeBlock({ clabe, accountName }: { clabe: string; accountName: string }) {
  const [copied, setCopied] = useState(false);
  const digits = clabe.replace(/\s+/g, "");

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(digits);
      setCopied(true);
      toast.success("CLABE copiada");
    } catch {
      toast.error("No se pudo copiar la CLABE");
    }
  };

  return (
    <div className="py-4 border-t border-border-subtle space-y-2">
      <p className="text-xs font-medium text-muted-foreground">CLABE interbancaria</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-mono-tabular tracking-wide text-foreground break-all">
          {digits}
        </span>
        <Button
          type="button"
          variant="outline"
          onClick={handleCopy}
          aria-label={`Copiar CLABE de ${accountName}`}
          className="min-h-[48px] sm:min-h-[36px] rounded-lg text-xs font-medium gap-2 shrink-0"
        >
          <Copy className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          {copied ? "Copiada" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}

function BankMeta({ account }: { account: Account }) {
  return (
    <>
      {account.bank && (
        <div className="py-3 border-t border-border-subtle">
          <p className="text-xs font-medium text-muted-foreground">Banco</p>
          <p className="text-sm text-foreground mt-1">{account.bank}</p>
        </div>
      )}
      {account.holderName && (
        <div className="py-3 border-t border-border-subtle">
          <p className="text-xs font-medium text-muted-foreground">Titular</p>
          <p className="text-sm text-foreground mt-1">{account.holderName}</p>
        </div>
      )}
      {account.clabe && <ClabeBlock clabe={account.clabe} accountName={account.name} />}
    </>
  );
}

function CashDistribution({ denominations }: { denominations: Denomination[] }) {
  const [open, setOpen] = useState(false);
  const distribution = useMemo(
    () => computeDenominationsDistribution(denominations),
    [denominations],
  );

  if (distribution.slices.length === 0) return null;

  return (
    <div className="border-t border-border-subtle pt-3">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full min-h-[48px] sm:min-h-[40px] flex items-center justify-between gap-2 text-left text-xs font-medium text-muted-foreground hover:text-foreground transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="inline-flex items-center gap-2">
          <PieChart className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Mostrar distribución en gráfico</span>
          <span className="font-mono-tabular">({distribution.totalPieces} pzas)</span>
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
            open && "rotate-180",
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="pt-3">
          <DonutChart
            slices={distribution.slices}
            total={distribution.total}
            totalLabel="Total en efectivo"
            ariaLabel="Distribución de efectivo por denominación"
          />
        </div>
      )}
    </div>
  );
}

function CashBreakdown({
  account,
  balance,
}: {
  account: Account;
  balance: number;
}) {
  const { updateAccount } = useFinanceData();
  const [denoms, setDenoms] = useState<Denomination[]>(account.denominations ?? []);
  const total = denoms.length > 0 ? cashTotalFromDenominations(denoms) : 0;
  const matchesBalance = total === balance;

  const handleSave = async () => {
    if (!matchesBalance) {
      toast.error("El total del desglose no coincide con el saldo disponible.");
      return;
    }
    try {
      await updateAccount(account.id, {
        denominations: denoms.length > 0 ? denoms : undefined,
      });
      toast.success("Arqueo guardado");
    } catch {
      toast.error("No se pudo guardar el arqueo");
    }
  };

  return (
    <div className="py-4 border-t border-border-subtle space-y-3">
      <div>
        <p className="text-sm font-semibold text-foreground">Arqueo de efectivo en vivo</p>
        <p className="text-xs text-muted-foreground mt-0.5 font-mono-tabular">
          Saldo disponible: {fmt(balance)} · Total contado: {fmt(total)}
        </p>
      </div>
      <DenominationsEditor value={denoms} onChange={setDenoms} />
      {!matchesBalance && denoms.length > 0 && (
        <p role="alert" className="text-xs text-destructive">
          El total contado difiere del saldo disponible ({fmt(balance - total)} de diferencia).
        </p>
      )}
      <CashDistribution denominations={denoms} />
      <Button
        type="button"
        onClick={handleSave}
        className="w-full min-h-[48px] rounded-lg text-sm font-medium"
      >
        Guardar arqueo
      </Button>
    </div>
  );
}

function formatTxAmountDisplay(tx: Transaction, accountId: string) {
  if (tx.type === "income") {
    return { prefix: "+", tone: "text-primary" };
  }
  if (tx.type === "transfer") {
    const isIncoming = tx.transferToAccountId === accountId;
    return isIncoming
      ? { prefix: "+⇄", tone: "text-primary" }
      : { prefix: "−⇄", tone: "text-muted-foreground" };
  }
  return { prefix: "−", tone: "text-foreground" };
}

function RecentTransactions({
  transactions,
  accountId,
}: {
  transactions: Transaction[];
  accountId: string;
}) {
  return (
    <div className="py-4 border-t border-border-subtle space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Últimos movimientos</h3>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground font-mono-tabular">
            {transactions.length} de 5
          </span>
          <Link
            to="/movimientos"
            className="text-xs font-medium text-primary hover:underline underline-offset-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Ver movimientos
          </Link>
        </div>
      </div>
      {transactions.length === 0 ? (
        <p className="text-xs text-muted-foreground">Esta cuenta aún no tiene movimientos.</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {transactions.map((tx) => {
            const { prefix, tone } = formatTxAmountDisplay(tx, accountId);
            return (
              <li key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-foreground truncate">{tx.concept}</p>
                  <p className="text-xs text-muted-foreground font-mono-tabular mt-0.5">
                    {fmtDate(tx.date)} · {tx.category}
                  </p>
                </div>
                <span className={cn("text-sm font-semibold font-mono-tabular shrink-0", tone)}>
                  {prefix}
                  {fmt(Math.abs(tx.amount))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function InspectorPlaceholder() {
  return (
    <div className="rounded-xl border border-dashed border-border-subtle p-8 text-center">
      <SlidersHorizontal
        className="size-6 mx-auto text-muted-foreground"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <h3 className="mt-3 text-base font-semibold text-foreground">Detalle de la cuenta</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Selecciona una cuenta de la lista para revisar saldos, CLABE, arqueo de efectivo y
        movimientos recientes.
      </p>
    </div>
  );
}

function InspectorHeading({ account }: { account: Account }) {
  const isCash = account.type === "cash";
  const iconName = isCash ? "cash" : account.type === "bank" ? "bank" : "wallet";
  return (
    <div className="flex items-start gap-2.5 min-w-0">
      <AppIcon name={iconName} className="size-5 mt-1 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <h2 className="text-lg font-semibold tracking-tight text-foreground break-words">
          {account.name}
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          {TYPE_LABEL[account.type]} · {account.currency ?? "MXN"}
        </p>
      </div>
    </div>
  );
}

function InspectorActions({
  account,
  onEdit,
  onDelete,
}: {
  account: Account;
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
}) {
  const actionClass =
    "min-h-[48px] min-w-[48px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg p-0";
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onEdit(account)}
        aria-label={`Editar cuenta ${account.name}`}
        className={actionClass}
      >
        <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onDelete(account)}
        aria-label={`Eliminar cuenta ${account.name}`}
        className={`${actionClass} text-destructive hover:text-destructive hover:bg-destructive/10`}
      >
        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </Button>
    </div>
  );
}

function AccountBalanceSummary({
  balance,
  sharePct,
}: {
  balance: number;
  sharePct: number;
}) {
  return (
    <div className="mt-4">
      <p className="text-xs font-medium text-muted-foreground">Saldo disponible</p>
      <p
        className={cn(
          "mt-1 text-2xl sm:text-3xl font-semibold tracking-tight font-mono-tabular break-words",
          balance < 0 ? "text-destructive" : "text-foreground",
        )}
      >
        {fmt(balance)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground font-mono-tabular">
        {sharePct.toFixed(1)}% de la liquidez positiva
      </p>
    </div>
  );
}

export const AccountInspectorPanel = memo(function AccountInspectorPanel({
  item,
  onEdit,
  onDelete,
}: AccountInspectorPanelProps) {
  if (!item) return <InspectorPlaceholder />;
  const { account, balance, sharePct, recentTransactions } = item;
  return (
    <section aria-label={`Detalle de la cuenta ${account.name}`} className="pt-5 lg:pt-0">
      <div className="pb-4">
        <div className="flex items-start justify-between gap-3">
          <InspectorHeading account={account} />
          <InspectorActions account={account} onEdit={onEdit} onDelete={onDelete} />
        </div>
        <AccountBalanceSummary balance={balance} sharePct={sharePct} />
      </div>
      {account.type === "cash" ? (
        <CashBreakdown key={account.id} account={account} balance={balance} />
      ) : (
        <BankMeta key={account.id} account={account} />
      )}
      <RecentTransactions transactions={recentTransactions} accountId={account.id} />
    </section>
  );
});
