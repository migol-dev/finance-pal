import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Account,
  Debt,
  DebtPayment,
  PAYMENT_METHOD_ICON,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
  fmt,
  fmtDate,
  isIOweDebt,
} from "@/lib/finance";
import { AppIcon } from "@/components/icons/AppIcon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileText, HandCoins, Pencil, Trash2, Upload, X } from "lucide-react";
import { getDebtAmortization, localDateNow } from "./debt-helpers";

interface DebtInspectorContentProps {
  debt: Debt;
  accounts: Account[];
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddPayment: (p: Omit<DebtPayment, "id">) => Promise<void>;
  onDeletePayment: (paymentId: string, amount: number) => void;
}

export function DebtInspectorContent({
  debt,
  accounts,
  onClose,
  onEdit,
  onDelete,
  onAddPayment,
  onDeletePayment,
}: DebtInspectorContentProps) {
  const { paid, pending, pct, settled } = getDebtAmortization(debt);
  const isOwe = isIOweDebt(debt);

  const [amount, setAmount] = useState(String(pending > 0 ? pending : ""));
  const [date, setDate] = useState(localDateNow());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("transfer");
  const [accountId, setAccountId] = useState<string | undefined>(debt.accountId ?? accounts[0]?.id);
  const [note, setNote] = useState("");
  const [receiptData, setReceiptData] = useState<string | undefined>(undefined);
  const [viewReceipt, setViewReceipt] = useState<string | null>(null);
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);

  useEffect(() => {
    setAmount(String(pending > 0 ? pending : ""));
    setAccountId(debt.accountId ?? accounts[0]?.id);
    setReceiptData(undefined);
  }, [debt.id, debt.accountId, pending, accounts]);

  const handlePaySubmit = async (e: FormEvent) => {
    e.preventDefault();
    const a = parseFloat(amount);
    if (!a || a <= 0) {
      toast.error("Ingresa un monto válido para el abono");
      return;
    }

    setIsSubmittingPay(true);
    try {
      await onAddPayment({
        amount: a,
        date: new Date(`${date}T12:00:00`).toISOString(),
        paymentMethod,
        accountId: accountId || undefined,
        note: note.trim() || undefined,
        receipt: receiptData,
      });
      toast.success("¡Abono registrado exitosamente!");
      setNote("");
      setReceiptData(undefined);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al registrar el abono");
    } finally {
      setIsSubmittingPay(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-card p-5 shadow-xs space-y-5">
      <div className="flex items-start justify-between pb-3 border-b border-[#E4E0D8] dark:border-white/10">
        <div className="min-w-0 pr-2">
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                isOwe
                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20"
                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
              }`}
            >
              {isOwe ? "Yo debo dinero" : "Me deben dinero"}
            </span>
            {settled && (
              <span className="text-[10px] font-bold uppercase bg-emerald-600 text-white px-2 py-0.2 rounded-full">
                Saldada
              </span>
            )}
          </div>
          <h3 className="font-display-v2 text-lg sm:text-xl font-bold tracking-tight text-foreground line-clamp-2 break-words leading-snug">
            {debt.person}
          </h3>
          <p className="text-xs text-muted-foreground truncate">{debt.concept}</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="sm" variant="outline" onClick={onEdit} className="h-8 text-xs rounded-lg gap-1">
            <Pencil className="size-3" strokeWidth={1.5} />
            <span>Editar</span>
          </Button>
          <button
            onClick={onClose}
            className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition"
            title="Cerrar panel"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-muted/40 border border-[#E4E0D8]/60 dark:border-white/5 space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-muted-foreground font-medium">Saldo pendiente</span>
          <span className="text-2xl font-bold font-mono-tabular tracking-tight text-foreground">
            {fmt(pending)}
          </span>
        </div>
        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <div
            style={{ width: `${pct}%` }}
            className={`h-full rounded-full transition-all duration-500 ${
              settled ? "bg-emerald-600" : isOwe ? "bg-rose-600" : "bg-emerald-600"
            }`}
          />
        </div>
        <div className="flex justify-between text-[11px] text-muted-foreground pt-1">
          <span>
            Abonado: <span className="font-mono-tabular font-medium text-foreground">{fmt(paid)}</span>
          </span>
          <span>
            Total: <span className="font-mono-tabular font-medium text-foreground">{fmt(debt.amount)}</span>
          </span>
        </div>
      </div>

      {!settled && (
        <form onSubmit={handlePaySubmit} className="space-y-3 pt-1">
          <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
            <HandCoins className="size-3.5 text-primary" />
            Registrar Abono
          </span>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-[11px]">Monto</Label>
              <Input
                type="number"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="h-9 font-mono-tabular text-sm font-semibold rounded-lg"
              />
            </div>
            <div>
              <Label className="text-[11px]">Fecha</Label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-9 text-xs rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
            <div>
              <Label className="text-[11px]">Método</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
                <SelectTrigger className="h-9 text-xs rounded-lg px-2.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((k) => (
                    <SelectItem key={k} value={k} className="text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <AppIcon name={PAYMENT_METHOD_ICON[k]} className="w-3.5 h-3.5 shrink-0" />
                        <span>{PAYMENT_METHOD_LABEL[k]}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Cuenta</Label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger className="h-9 text-xs rounded-lg px-2.5">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-[11px]">Nota o concepto del abono (opcional)</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. Transferencia quincenal..."
              className="h-9 text-xs rounded-lg"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <Label className="text-[11px]">Comprobante de abono (opcional)</Label>
              {receiptData && (
                <button
                  type="button"
                  onClick={() => setReceiptData(undefined)}
                  className="text-[10px] text-destructive hover:underline"
                >
                  Quitar archivo
                </button>
              )}
            </div>
            <label
              htmlFor="debt-receipt-upload"
              className="flex items-center justify-center gap-2 h-9 px-3 rounded-lg border border-dashed border-[#E4E0D8] dark:border-white/15 bg-muted/30 hover:bg-muted/60 text-xs text-muted-foreground hover:text-foreground cursor-pointer transition active:scale-[0.99]"
            >
              <Upload className="size-3.5 text-primary shrink-0" strokeWidth={1.75} />
              <span className="truncate">
                {receiptData ? "Comprobante adjuntado (toca para cambiar)" : "Adjuntar imagen o comprobante"}
              </span>
              <input
                id="debt-receipt-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setReceiptData(reader.result);
                      }
                    };
                    reader.readAsDataURL(file);
                  }
                }}
              />
            </label>
            {receiptData && (
              <img
                src={receiptData}
                alt="Vista previa del comprobante"
                className="mt-2 rounded-lg max-h-24 object-contain border border-[#E4E0D8] dark:border-white/10"
              />
            )}
          </div>

          <Button
            type="submit"
            disabled={isSubmittingPay}
            className="w-full h-9 rounded-lg gradient-primary text-primary-foreground font-medium text-xs border-0 shadow-glow"
          >
            {isSubmittingPay ? "Registrando..." : "Abonar ahora"}
          </Button>
        </form>
      )}

      <div className="space-y-2 pt-2 border-t border-[#E4E0D8] dark:border-white/10">
        <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center justify-between">
          <span>Historial de abonos</span>
          <span className="font-mono-tabular text-[10px]">
            {(debt.payments ?? []).length} {debt.payments?.length === 1 ? "abono" : "abonos"}
          </span>
        </span>

        {!debt.payments || debt.payments.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4 bg-muted/20 rounded-xl">
            Sin abonos registrados aún
          </p>
        ) : (
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {debt.payments.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-muted/30 border border-[#E4E0D8]/40 dark:border-white/5"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <AppIcon
                      name={PAYMENT_METHOD_ICON[p.paymentMethod ?? "other"]}
                      className="w-3.5 h-3.5 shrink-0 text-muted-foreground"
                    />
                    <span className="text-xs font-bold font-mono-tabular text-foreground">
                      {fmt(p.amount)}
                    </span>
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {fmtDate(p.date)} {p.note ? `• ${p.note}` : ""}
                  </p>
                  {p.receipt && (
                    <button
                      type="button"
                      onClick={() => setViewReceipt(p.receipt!)}
                      className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline font-medium mt-0.5"
                    >
                      <FileText className="size-3" strokeWidth={1.5} />
                      <span>Ver comprobante</span>
                    </button>
                  )}
                </div>

                <button
                  onClick={() => onDeletePayment(p.id, p.amount)}
                  className="size-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition shrink-0"
                  title="Eliminar abono"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!viewReceipt} onOpenChange={(v) => !v && setViewReceipt(null)}>
        <DialogContent className="max-w-md p-4 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Comprobante de abono</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Comprobante adjunto al pago
            </DialogDescription>
          </DialogHeader>
          {viewReceipt && (
            <img
              src={viewReceipt}
              alt="Comprobante completo"
              className="w-full max-h-[70vh] object-contain rounded-lg border border-[#E4E0D8] dark:border-white/10"
            />
          )}
        </DialogContent>
      </Dialog>

      <div className="pt-2 border-t border-[#E4E0D8] dark:border-white/10">
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="w-full h-8 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 rounded-lg justify-center"
        >
          <Trash2 className="size-3.5 mr-1.5" />
          <span>Eliminar registro de deuda</span>
        </Button>
      </div>
    </div>
  );
}
