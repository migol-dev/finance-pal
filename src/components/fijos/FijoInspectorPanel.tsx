import { memo } from "react";
import { CalendarClock, Pencil, Trash2 } from "lucide-react";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Button } from "@/components/ui/button";
import {
  FREQ_LABEL,
  PAYMENT_METHOD_LABEL,
  TYPE_LABEL,
  fmt,
  fmtDate,
  iconFor,
  monthlyAmount,
  type Account,
  type FixedItem,
  type PaymentMethod,
  type Priority,
} from "@/lib/finance";
import { cn } from "@/lib/utils";

interface FijoInspectorPanelProps {
  item: FixedItem | null;
  accounts: Account[];
  onEdit: (item: FixedItem) => void;
  onDelete: (item: FixedItem) => void;
}

const PRIORITY_LABEL: Record<Priority, string> = {
  high: "Alta",
  medium: "Media",
  low: "Baja",
};

const WEEKDAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function scheduleLabel(item: FixedItem): string {
  if (item.frequency === "weekly" && typeof item.payWeekDay === "number") {
    return `${WEEKDAY_NAMES[item.payWeekDay] ?? "Día"} de cada semana`;
  }
  if (typeof item.payDay === "number") return `Día ${item.payDay} de cada periodo`;
  return "Fecha de inicio";
}

function accountNameFor(item: FixedItem, accounts: Account[]): string {
  if (!item.accountId) return "Automática";
  const found = accounts.find((account) => account.id === item.accountId);
  return found?.name ?? "Automática";
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="py-2.5 flex items-start justify-between gap-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground text-right break-words min-w-0">{value}</dd>
    </div>
  );
}

function InspectorActions({
  item,
  onEdit,
  onDelete,
}: {
  item: FixedItem;
  onEdit: (item: FixedItem) => void;
  onDelete: (item: FixedItem) => void;
}) {
  const actionClass = "min-h-[48px] min-w-[48px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg p-0";
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onEdit(item)}
        aria-label={`Editar ${item.concept}`}
        className={actionClass}
      >
        <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onDelete(item)}
        aria-label={`Eliminar ${item.concept}`}
        className={`${actionClass} text-destructive hover:text-destructive hover:bg-destructive/10`}
      >
        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </Button>
    </div>
  );
}

function AmountSummary({ item }: { item: FixedItem }) {
  const monthly = monthlyAmount({ ...item, active: true });
  const annualized = monthly * 12;
  const freq = FREQ_LABEL[item.frequency] ?? item.frequency;
  return (
    <div className="pb-4">
      <div className="mt-4">
        <p className="text-xs font-medium text-muted-foreground">Monto del concepto</p>
        <p className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight font-mono-tabular text-foreground break-words">
          {fmt(item.amount)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {freq} · {TYPE_LABEL[item.type]}
        </p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 border-t border-border-subtle pt-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Equivalente mensual</p>
          <p className="mt-1 text-base font-semibold font-mono-tabular text-foreground">
            {fmt(monthly)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Proyección anual</p>
          <p className="mt-1 text-base font-semibold font-mono-tabular text-foreground">
            {fmt(annualized)}
          </p>
        </div>
      </div>
    </div>
  );
}

function InspectorDetails({ item, accounts }: { item: FixedItem; accounts: Account[] }) {
  const paymentMethod: PaymentMethod = item.paymentMethod ?? "transfer";
  return (
    <dl className="divide-y divide-border-subtle border-y border-border-subtle">
      <DetailRow label="Categoría" value={item.category} />
      <DetailRow label="Prioridad" value={PRIORITY_LABEL[item.priority] ?? item.priority} />
      <DetailRow label="Programación" value={scheduleLabel(item)} />
      <DetailRow
        label="Vigencia"
        value={`${fmtDate(item.startDate)} – ${fmtDate(item.endDate)}`}
      />
      <DetailRow label="Método de pago" value={PAYMENT_METHOD_LABEL[paymentMethod] ?? "Otro"} />
      <DetailRow label="Cuenta asociada" value={accountNameFor(item, accounts)} />
      {item.note && <DetailRow label="Nota" value={item.note} />}
    </dl>
  );
}

function InspectorPlaceholder() {
  return (
    <div className="rounded-xl border border-dashed border-border-subtle p-8 text-center">
      <CalendarClock
        className="size-6 mx-auto text-muted-foreground"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <h3 className="mt-3 text-base font-semibold text-foreground">Detalle del concepto fijo</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Selecciona un concepto de la lista para consultar su equivalencia mensual, proyección
        anual, programación y cuenta asociada.
      </p>
    </div>
  );
}

export const FijoInspectorPanel = memo(function FijoInspectorPanel({
  item,
  accounts,
  onEdit,
  onDelete,
}: FijoInspectorPanelProps) {
  if (!item) return <InspectorPlaceholder />;

  return (
    <section
      aria-label={`Detalle del concepto ${item.concept}`}
      className="pt-5 lg:pt-0"
    >
      <div className="pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="mt-1 shrink-0">
              <IconDisplay icon={iconFor(item)} size="md" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-tight text-foreground break-words">
                {item.concept}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {item.active ? "Activo" : "Pausado"} · {FREQ_LABEL[item.frequency] ?? item.frequency}
              </p>
            </div>
          </div>
          <InspectorActions item={item} onEdit={onEdit} onDelete={onDelete} />
        </div>
        {!item.active && (
          <p
            className={cn(
              "mt-3 text-xs text-muted-foreground rounded-lg border border-border-subtle",
              "bg-surface-subtle px-3 py-2",
            )}
          >
            Este concepto está pausado y no se incluye en tus proyecciones ni próximos
            vencimientos.
          </p>
        )}
        <AmountSummary item={item} />
      </div>
      <InspectorDetails item={item} accounts={accounts} />
    </section>
  );
});
