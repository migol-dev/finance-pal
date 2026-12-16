import { memo } from "react";
import { Landmark, Plus } from "lucide-react";
import { AppIcon } from "@/components/icons/AppIcon";
import { Button } from "@/components/ui/button";
import { fmt, type Account } from "@/lib/finance";
import { cn } from "@/lib/utils";
import type { AccountWithMetrics } from "./useCuentasState";

interface AccountsListSectionProps {
  items: AccountWithMetrics[];
  selectedId: string | null;
  hasCashAccount: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onNewCash: () => void;
}

const TYPE_LABEL: Record<Account["type"], string> = {
  bank: "Cuenta bancaria",
  cash: "Efectivo",
  other: "Otra cuenta",
};

function iconForAccount(type: Account["type"]) {
  if (type === "cash") return "cash";
  if (type === "bank") return "bank";
  return "wallet";
}

function accountSubtitle(account: Account): string {
  const parts = [TYPE_LABEL[account.type], account.currency ?? "MXN"];
  if (account.type === "bank" && account.clabe) {
    const digits = account.clabe.replace(/\s+/g, "");
    parts.push(`CLABE ••••${digits.slice(-4)}`);
  }
  return parts.join(" · ");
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
  const { account, balance, sharePct } = item;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(account.id)}
        aria-pressed={selected}
        aria-label={`Seleccionar cuenta ${account.name}`}
        className={cn(
          "w-full min-h-[64px] px-3 py-3.5 flex items-center justify-between gap-3 text-left transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
          selected ? "bg-primary/5" : "hover:bg-muted/40",
        )}
      >
        <span className="flex items-center gap-3 min-w-0">
          <AppIcon
            name={iconForAccount(account.type)}
            className="size-5 shrink-0 text-muted-foreground"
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
            {fmt(balance)}
          </span>
          <span className="block text-xs text-muted-foreground font-mono-tabular mt-0.5">
            {sharePct.toFixed(1)}%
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
      <Landmark className="size-6 mx-auto text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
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

export const AccountsListSection = memo(function AccountsListSection({
  items,
  selectedId,
  hasCashAccount,
  onSelect,
  onNew,
  onNewCash,
}: AccountsListSectionProps) {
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
        <AccountsEmptyState onNew={onNew} onNewCash={onNewCash} />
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
