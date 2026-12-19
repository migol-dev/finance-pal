import { memo } from "react";
import { Landmark, Plus } from "lucide-react";
import { AppIcon } from "@/components/icons/AppIcon";
import { Button } from "@/components/ui/button";
import { fmt, type Account } from "@/lib/finance";
import { cn } from "@/lib/utils";
import type { AccountGroupFilter, AccountWithMetrics } from "./useCuentasState";

interface AccountsListSectionProps {
  items: AccountWithMetrics[];
  selectedId: string | null;
  groupFilter: AccountGroupFilter;
  hasAnyAccounts: boolean;
  hasCashAccount: boolean;
  onSelect: (id: string) => void;
  onClearFilter: () => void;
  onNew: () => void;
  onNewCash: () => void;
}

const TYPE_LABEL: Record<Account["type"], string> = {
  bank: "Cuenta bancaria",
  cash: "Efectivo",
  credit_card: "Tarjeta de crédito",
  investment: "Inversión",
  other: "Otra cuenta",
};

function iconForAccount(type: Account["type"]) {
  if (type === "cash") return "cash";
  if (type === "bank") return "bank";
  if (type === "credit_card") return "card";
  if (type === "investment") return "piggy";
  return "wallet";
}

function accountSubtitle(account: Account): string {
  const parts = [TYPE_LABEL[account.type], account.currency ?? "MXN"];
  if (account.type === "bank" && account.clabe) {
    const digits = account.clabe.replace(/\s+/g, "");
    parts.push(`CLABE ••••${digits.slice(-4)}`);
  } else if (account.type === "credit_card" && account.creditCard) {
    const meta = account.creditCard;
    parts.push(meta.last4 ? `•••• ${meta.last4}` : `Corte día ${meta.cutDay}`);
  } else if (account.type === "investment") {
    parts.push(account.investment?.liquidity === "term" ? "Plazo fijo" : "A la vista");
  }
  return parts.join(" · ");
}

function balanceMeta(item: AccountWithMetrics): string {
  if (item.account.type === "credit_card" && item.creditStatement) {
    return `${item.creditStatement.utilizationPct.toFixed(1)}% de uso`;
  }
  return `${item.sharePct.toFixed(1)}%`;
}

function AccountRow({
  item,
  selected,
  onSelect,
}: {
  item: AccountWithMetrics;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const { account, balance } = item;
  const displayBalance = balance === 0 ? 0 : balance;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(account.id)}
        aria-pressed={selected}
        aria-label={`Seleccionar cuenta ${account.name}`}
        className={cn(
          "w-full min-h-[64px] px-3 py-3.5 flex items-center justify-between gap-3 text-left transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
          selected ? "bg-primary/5" : "hover:bg-muted/40",
        )}
      >
        <span className="flex items-center gap-3 min-w-0">
          <AppIcon
            name={iconForAccount(account.type)}
            className="size-5 shrink-0 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground truncate">
              {account.name}
            </span>
            <span className="block text-xs text-muted-foreground truncate mt-0.5">
              {accountSubtitle(account)}
            </span>
          </span>
        </span>
        <span className="text-right shrink-0">
          <span
            data-testid={`account-balance-${account.id}`}
            className={cn(
              "block text-sm sm:text-base font-semibold font-mono-tabular tracking-tight",
              balance < 0 ? "text-destructive" : "text-foreground",
            )}
          >
            {fmt(displayBalance)}
          </span>
          <span className="block text-xs text-muted-foreground font-mono-tabular mt-0.5">
            {balanceMeta(item)}
          </span>
        </span>
      </button>
    </li>
  );
}

function AccountsEmptyState({
  onNew,
  onNewCash,
}: {
  onNew: () => void;
  onNewCash: () => void;
}) {
  return (
    <div className="border-y border-border-subtle py-12 text-center space-y-4">
      <Landmark
        className="size-6 mx-auto text-muted-foreground"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="space-y-1 max-w-sm mx-auto">
        <h3 className="text-base font-semibold text-foreground">Aún no tienes cuentas</h3>
        <p className="text-sm text-muted-foreground">
          Agrega una cuenta bancaria o de efectivo para visualizar tu liquidez y distribución.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          onClick={onNew}
          className="min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium gap-2"
        >
          <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Nueva cuenta
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onNewCash}
          className="min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium"
        >
          Crear cuenta de efectivo
        </Button>
      </div>
    </div>
  );
}

function FilteredEmptyState({ onClearFilter }: { onClearFilter: () => void }) {
  return (
    <div className="border-y border-border-subtle py-10 text-center space-y-3">
      <h3 className="text-base font-semibold text-foreground">
        No hay cuentas en este grupo
      </h3>
      <p className="text-sm text-muted-foreground max-w-sm mx-auto">
        Prueba con otro grupo o vuelve a ver todas tus cuentas.
      </p>
      <Button
        type="button"
        variant="outline"
        onClick={onClearFilter}
        className="min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium"
      >
        Ver todas las cuentas
      </Button>
    </div>
  );
}

export const AccountsListSection = memo(function AccountsListSection({
  items,
  selectedId,
  groupFilter,
  hasAnyAccounts,
  hasCashAccount,
  onSelect,
  onClearFilter,
  onNew,
  onNewCash,
}: AccountsListSectionProps) {
  const isFilteredEmpty =
    items.length === 0 && hasAnyAccounts && groupFilter !== "all";
  return (
    <section aria-label="Lista de cuentas" className="pt-5">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Tus cuentas</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Selecciona una cuenta para ver su detalle y seguimiento.
          </p>
        </div>
        {items.length > 0 && !hasCashAccount && (
          <Button
            type="button"
            variant="outline"
            onClick={onNewCash}
            className="min-h-[48px] sm:min-h-[40px] rounded-lg text-xs font-medium"
          >
            Crear cuenta de efectivo
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        isFilteredEmpty ? (
          <FilteredEmptyState onClearFilter={onClearFilter} />
        ) : (
          <AccountsEmptyState onNew={onNew} onNewCash={onNewCash} />
        )
      ) : (
        <ul className="hairline-list divide-y divide-border-subtle border-y border-border-subtle">
          {items.map((item) => (
            <AccountRow
              key={item.account.id}
              item={item}
              selected={selectedId === item.account.id}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </section>
  );
});
