import { useNavigate } from "react-router-dom";
import { useFinanceData } from "@/hooks/useFinanceData";
import { Account, PAYMENT_METHOD_ICON, PAYMENT_METHOD_LABEL, fmt, fmtDate, fromCents, iconIdFor } from "@/lib/finance";
import { AppIcon } from "@/components/icons/AppIcon";
import { ReceiptPreview } from "@/components/app/ReceiptPreview";
import { Button } from "@/components/ui/button";
import { ExternalLink, Trash2 } from "lucide-react";
import { formatInstallmentBadge } from "./transaction-form-utils";
import { MovimientoRow } from "./types";

interface TransactionDetailViewProps {
  row: MovimientoRow;
  accounts: Account[];
  onDelete: () => void;
  onCloseDrawer?: () => void;
}

export function TransactionDetailView({
  row,
  accounts,
  onDelete,
  onCloseDrawer,
}: TransactionDetailViewProps) {
  const navigate = useNavigate();
  const { customCategories = [], goals = [] } = useFinanceData();
  const acct = accounts.find((a) => a.id === row.accountId);
  const linkedGoal = row.goalMeta?.goalId
    ? goals.find((g) => g.id === row.goalMeta?.goalId)
    : undefined;
  const isVirtual = row._virtual;
  const destAcct =
    !isVirtual && row.type === "transfer" && row.transferToAccountId
      ? accounts.find((a) => a.id === row.transferToAccountId)
      : undefined;
  const ext = row.externalPayee;
  const receipt = row.receipt;
  const installmentBadge = formatInstallmentBadge(row);

  return (
    <div className="space-y-4 text-xs">
      {installmentBadge && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-subtle px-3 py-2">
          <span className="text-[11px] font-medium text-muted-foreground">Plan MSI</span>
          <span className="rounded bg-card px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-foreground">
            {installmentBadge}
          </span>
        </div>
      )}
      {row.goalMeta?.goalId && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-success/25 bg-success/5 px-3 py-2">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-success block truncate">
              Meta: {linkedGoal?.name ?? "Meta cumplida"}
            </span>
            <span className="text-[10px] font-mono-tabular text-muted-foreground">
              Cubierto: {fmt(fromCents(row.goalMeta.fundedCents))}
              {row.goalMeta.countInBudget ? " · Cuenta en presupuesto" : " · Excluido de presupuesto"}
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              if (onCloseDrawer) onCloseDrawer();
              navigate(`/metas?id=${row.goalMeta?.goalId}`);
            }}
            className="h-7 text-[11px] rounded-md shrink-0 gap-1"
          >
            <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden="true" />
            <span>Ver meta</span>
          </Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 py-1">
        <div>
          <span className="text-muted-foreground block text-[11px]">Categoría</span>
          <span className="font-medium text-foreground flex items-center gap-1.5 mt-0.5">
            <AppIcon
              name={iconIdFor(row.category, customCategories)}
              className="w-3.5 h-3.5 shrink-0 text-primary"
            />
            <span>{row.category}</span>
          </span>
        </div>

        <div>
          <span className="text-muted-foreground block text-[11px]">Fecha</span>
          <span className="font-mono-tabular font-medium text-foreground mt-0.5 block">
            {fmtDate(row.date)}
          </span>
        </div>

        <div>
          <span className="text-muted-foreground block text-[11px]">Cuenta</span>
          <span className="font-medium text-foreground mt-0.5 block truncate">
            {acct?.name ?? "No asignada"}
          </span>
        </div>

        {row.type === "transfer" && destAcct && (
          <div>
            <span className="text-muted-foreground block text-[11px]">Cuenta destino</span>
            <span className="font-medium text-foreground mt-0.5 block truncate">
              {destAcct.name}
            </span>
          </div>
        )}

        {row.paymentMethod && (
          <div>
            <span className="text-muted-foreground block text-[11px]">Método</span>
            <span className="font-medium text-foreground mt-0.5 inline-flex items-center gap-1.5">
              <AppIcon
                name={PAYMENT_METHOD_ICON[row.paymentMethod]}
                className="w-3.5 h-3.5 shrink-0 text-muted-foreground"
              />
              <span>{PAYMENT_METHOD_LABEL[row.paymentMethod]}</span>
            </span>
          </div>
        )}
      </div>

      {ext && (ext.name || ext.bank || ext.clabe) && (
        <div className="p-3 rounded-xl bg-muted/40 space-y-1.5 border border-border-subtle">
          <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
            Beneficiario externo
          </span>
          {ext.name && (
            <p className="text-foreground">
              <span className="text-muted-foreground">Titular:</span> {ext.name}
            </p>
          )}
          {ext.bank && (
            <p className="text-foreground">
              <span className="text-muted-foreground">Banco:</span> {ext.bank}
            </p>
          )}
          {ext.clabe && (
            <p className="font-mono-tabular text-foreground">
              <span className="text-muted-foreground">CLABE:</span> {ext.clabe}
            </p>
          )}
        </div>
      )}

      {row.note && (
        <div className="p-3 rounded-xl bg-muted/30 border border-border-subtle space-y-1">
          <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
            Nota
          </span>
          <p className="text-foreground leading-relaxed whitespace-pre-wrap">{row.note}</p>
        </div>
      )}

      {receipt && (
        <div className="space-y-1">
          <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground block">
            Comprobante adjunto
          </span>
          <ReceiptPreview receipt={receipt} imgClassName="max-h-48 w-full" />
        </div>
      )}

      {isVirtual && (
        <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 space-y-2">
          <p className="text-foreground text-xs">
            Este movimiento está vinculado al módulo de Deudas. Puedes gestionarlo o abonar directamente desde allí.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (onCloseDrawer) onCloseDrawer();
              navigate(`/deudas?id=${row._debtId}`);
            }}
            className="w-full text-xs gap-1 border-primary/30 text-primary"
          >
            <ExternalLink className="size-3" />
            Ver en Deudas
          </Button>
        </div>
      )}

      <div className="pt-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="w-full text-xs text-destructive hover:bg-destructive/10 rounded-lg gap-1.5"
        >
          <Trash2 className="size-3.5" strokeWidth={1.5} />
          {row._virtual
            ? row.id.startsWith("pay-")
              ? "Eliminar abono de deuda"
              : row.type === "income" || (row.concept && row.concept.startsWith("Deuda"))
              ? "Eliminar deuda"
              : "Eliminar préstamo"
            : "Eliminar movimiento"}
        </Button>
      </div>
    </div>
  );
}
