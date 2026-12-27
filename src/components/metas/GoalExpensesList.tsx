import { Link } from "react-router-dom";
import { Account, Transaction, fmt, fmtDate, fromCents } from "@/lib/finance";
import { Receipt, ShoppingBag } from "lucide-react";
import { formatInstallmentBadge } from "@/components/movimientos/transaction-form-utils";

interface GoalExpensesListProps {
  expenses: Transaction[];
  accounts: Account[];
}

function ExpenseRow({ tx, accounts }: { tx: Transaction; accounts: Account[] }) {
  const account = accounts.find((a) => a.id === tx.accountId);
  const funded = fromCents(tx.goalMeta?.fundedCents ?? 0);
  const excess = Math.max(0, tx.amount - funded);
  const msiBadge = formatInstallmentBadge(tx);

  return (
    <Link
      to={`/movimientos?id=${tx.id}`}
      className="flex min-h-[48px] items-center justify-between gap-3 py-2.5 text-xs transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none hover:bg-muted/30 rounded-lg px-2 -mx-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="font-semibold text-foreground truncate">{tx.concept}</p>
          {tx.receipt && (
            <Receipt
              className="size-3 shrink-0 text-muted-foreground"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground mt-0.5">
          <span>{tx.category}</span>
          <span>·</span>
          <span>{fmtDate(tx.date)}</span>
          {account && (
            <>
              <span>·</span>
              <span className="truncate max-w-[120px]">{account.name}</span>
            </>
          )}
        </div>
        {msiBadge && (
          <span className="inline-block mt-1 rounded bg-surface-subtle border border-border-subtle px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-muted-foreground">
            {msiBadge}
          </span>
        )}
      </div>

      <div className="text-right shrink-0">
        <p className="font-mono-tabular text-xs font-bold text-foreground">
          -{fmt(tx.amount)}
        </p>
        <p className="font-mono-tabular text-[10px] text-success">
          Meta {fmt(funded)}
        </p>
        {excess > 0.005 && (
          <p className="font-mono-tabular text-[10px] text-warning">
            Extra {fmt(excess)}
          </p>
        )}
      </div>
    </Link>
  );
}

export function GoalExpensesList({ expenses, accounts }: GoalExpensesListProps) {
  if (expenses.length === 0) {
    return (
      <div className="py-5 text-center space-y-1.5 border border-dashed border-border-subtle rounded-xl bg-surface-subtle/40">
        <ShoppingBag
          className="size-5 mx-auto text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <p className="text-xs text-muted-foreground">
          Aún no has registrado gastos con esta meta.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border-subtle max-h-56 overflow-y-auto pr-1">
      {expenses.map((tx) => (
        <ExpenseRow key={tx.id} tx={tx} accounts={accounts} />
      ))}
    </div>
  );
}
