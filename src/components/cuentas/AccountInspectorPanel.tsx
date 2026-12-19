import { memo } from "react";
import { Link } from "react-router-dom";
import { Pencil, SlidersHorizontal, Trash2 } from "lucide-react";
import { AppIcon } from "@/components/icons/AppIcon";
import { Button } from "@/components/ui/button";
import {
  fmt,
  fmtDate,
  type Account,
  type Transaction,
} from "@/lib/finance";
import { cn } from "@/lib/utils";
import { BankMeta, CashBreakdown } from "./CashAccountInspector";
import { CreditCardInspectorSection } from "./CreditCardInspectorSection";
import { InvestmentInspectorSection } from "./InvestmentInspectorSection";
import type {
  AccountWithMetrics,
  CreditYieldInput,
  PayCreditCardInput,
} from "./useCuentasState";

interface AccountInspectorPanelProps {
  item: AccountWithMetrics | null;
  accounts: Account[];
  transactions: Transaction[];
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
  onPayCreditCard: (input: PayCreditCardInput) => Promise<boolean>;
  onSettleInstallmentEarly: (txId: string) => Promise<boolean>;
  onCreditYield: (input: CreditYieldInput) => Promise<boolean>;
  className?: string;
}

const TYPE_LABEL: Record<Account["type"], string> = {
  bank: "Cuenta bancaria",
  cash: "Efectivo",
  credit_card: "Tarjeta de crédito",
  investment: "Inversión",
  other: "Otra cuenta",
};

function iconForType(type: Account["type"]): string {
  if (type === "cash") return "cash";
  if (type === "bank") return "bank";
  if (type === "credit_card") return "card";
  if (type === "investment") return "piggy";
  return "wallet";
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
  return (
    <div className="flex items-start gap-2.5 min-w-0">
      <AppIcon
        name={iconForType(account.type)}
        className="size-5 mt-1 shrink-0 text-muted-foreground"
        strokeWidth={1.75}
        aria-hidden="true"
      />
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
  account,
  balance,
  sharePct,
}: {
  account: Account;
  balance: number;
  sharePct: number;
}) {
  const isCard = account.type === "credit_card";
  const isInvestment = account.type === "investment";
  const label = isCard
    ? "Deuda total usada"
    : isInvestment
      ? "Saldo invertido"
      : "Saldo disponible";
  const value = isCard ? Math.abs(balance) : balance;
  const helper = isCard
    ? "Incluye compras a meses sin intereses"
    : `${sharePct.toFixed(1)}% de la liquidez positiva`;
  return (
    <div className="mt-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-2xl sm:text-3xl font-semibold tracking-tight font-mono-tabular break-words",
          balance < 0 || (isCard && value > 0) ? "text-destructive" : "text-foreground",
        )}
      >
        {fmt(value)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground font-mono-tabular">{helper}</p>
    </div>
  );
}

function CreditCardIncomplete({
  account,
  onEdit,
}: {
  account: Account;
  onEdit: (account: Account) => void;
}) {
  return (
    <div className="py-4 border-t border-border-subtle space-y-2">
      <h3 className="text-sm font-semibold text-foreground">Completa los datos de tu tarjeta</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Agrega límite de crédito, día de corte y día límite de pago para ver tu pago para no
        generar intereses.
      </p>
      <Button
        type="button"
        variant="outline"
        onClick={() => onEdit(account)}
        className="min-h-[48px] sm:min-h-[40px] rounded-lg text-xs font-medium"
      >
        Editar tarjeta
      </Button>
    </div>
  );
}

function AccountTypeSection({
  item,
  accounts,
  transactions,
  onEdit,
  onPayCreditCard,
  onSettleInstallmentEarly,
  onCreditYield,
}: {
  item: AccountWithMetrics;
  accounts: Account[];
  transactions: Transaction[];
  onEdit: (account: Account) => void;
  onPayCreditCard: (input: PayCreditCardInput) => Promise<boolean>;
  onSettleInstallmentEarly: (txId: string) => Promise<boolean>;
  onCreditYield: (input: CreditYieldInput) => Promise<boolean>;
}) {
  const { account, balance, creditStatement, investmentProjection } = item;
  if (account.type === "cash") {
    return <CashBreakdown key={account.id} account={account} balance={balance} />;
  }
  if (account.type === "credit_card") {
    if (!creditStatement) {
      return <CreditCardIncomplete account={account} onEdit={onEdit} />;
    }
    return (
      <CreditCardInspectorSection
        key={account.id}
        account={account}
        statement={creditStatement}
        accounts={accounts}
        transactions={transactions}
        onPay={onPayCreditCard}
        onSettleEarly={onSettleInstallmentEarly}
      />
    );
  }
  if (account.type === "investment" && investmentProjection) {
    return (
      <InvestmentInspectorSection
        key={account.id}
        account={account}
        projection={investmentProjection}
        onCreditYield={onCreditYield}
      />
    );
  }
  return <BankMeta key={account.id} account={account} />;
}

export const AccountInspectorPanel = memo(function AccountInspectorPanel({
  item,
  accounts,
  transactions,
  onEdit,
  onDelete,
  onPayCreditCard,
  onSettleInstallmentEarly,
  onCreditYield,
  className,
}: AccountInspectorPanelProps) {
  if (!item) return <InspectorPlaceholder />;
  const { account, balance, sharePct, recentTransactions } = item;
  return (
    <section
      aria-label={`Detalle de la cuenta ${account.name}`}
      className={cn("pt-5 lg:pt-0", className)}
    >
      <div className="pb-4">
        <div className="flex items-start justify-between gap-3">
          <InspectorHeading account={account} />
          <InspectorActions account={account} onEdit={onEdit} onDelete={onDelete} />
        </div>
        <AccountBalanceSummary account={account} balance={balance} sharePct={sharePct} />
      </div>
      <AccountTypeSection
        item={item}
        accounts={accounts}
        transactions={transactions}
        onEdit={onEdit}
        onPayCreditCard={onPayCreditCard}
        onSettleInstallmentEarly={onSettleInstallmentEarly}
        onCreditYield={onCreditYield}
      />
      <RecentTransactions transactions={recentTransactions} accountId={account.id} />
    </section>
  );
});
