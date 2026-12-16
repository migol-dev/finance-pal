import { memo } from "react";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  FREQ_LABEL,
  TYPE_LABEL,
  fmt,
  iconFor,
  monthlyAmount,
  type FixedItem,
} from "@/lib/finance";
import { cn } from "@/lib/utils";

interface FijosListSectionProps {
  items: FixedItem[];
  totalCount: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onResetFilters: () => void;
  onEdit: (item: FixedItem) => void;
  onDelete: (item: FixedItem) => void;
  onToggle: (item: FixedItem) => void;
}

const WEEKDAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function scheduleHint(item: FixedItem): string {
  if (item.frequency === "weekly" && typeof item.payWeekDay === "number") {
    return WEEKDAY_NAMES[item.payWeekDay] ?? "";
  }
  if (typeof item.payDay === "number") return `Día ${item.payDay}`;
  return FREQ_LABEL[item.frequency] ?? item.frequency;
}

function FijoRowActions({
  item,
  onToggle,
  onEdit,
  onDelete,
}: {
  item: FixedItem;
  onToggle: (item: FixedItem) => void;
  onEdit: (item: FixedItem) => void;
  onDelete: (item: FixedItem) => void;
}) {
  return (
    <div className="flex items-center justify-end gap-1 px-3 pb-2.5 sm:pb-0 sm:pr-2 shrink-0">
      <Switch
        checked={item.active}
        onCheckedChange={() => onToggle(item)}
        aria-label={`Alternar estado activo de ${item.concept}`}
      />
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => onEdit(item)}
        aria-label={`Editar ${item.concept}`}
        className="min-h-[48px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg p-0"
      >
        <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => onDelete(item)}
        aria-label={`Eliminar ${item.concept}`}
        className="min-h-[48px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
      >
        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </Button>
    </div>
  );
}

function FijoRow({
  item,
  selected,
  onSelect,
  onEdit,
  onDelete,
  onToggle,
}: {
  item: FixedItem;
  selected: boolean;
  onSelect: (id: string) => void;
  onEdit: (item: FixedItem) => void;
  onDelete: (item: FixedItem) => void;
  onToggle: (item: FixedItem) => void;
}) {
  return (
    <li className={cn("flex flex-col sm:flex-row sm:items-center gap-1", selected && "bg-primary/5")}>
      <button
        type="button"
        onClick={() => onSelect(item.id)}
        aria-pressed={selected}
        aria-label={`Seleccionar concepto ${item.concept}`}
        className="flex-1 min-w-0 min-h-[64px] px-3 py-3 flex items-center justify-between gap-3 text-left rounded-lg transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
      >
        <span className="flex items-center gap-3 min-w-0">
          <IconDisplay icon={iconFor(item)} size="sm" />
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground truncate">
                {item.concept}
              </span>
              {!item.active && (
                <span className="text-[10px] font-medium text-muted-foreground border border-border-subtle rounded-md px-1.5 py-0.5 shrink-0">
                  Pausado
                </span>
              )}
            </span>
            <span className="block text-xs text-muted-foreground truncate mt-0.5">
              {TYPE_LABEL[item.type]} · {FREQ_LABEL[item.frequency] ?? item.frequency} ·{" "}
              {scheduleHint(item)}
            </span>
          </span>
        </span>
        <span className="text-right shrink-0">
          <span className="block text-sm font-semibold font-mono-tabular text-foreground">
            {fmt(item.amount)}
          </span>
          <span className="block text-xs text-muted-foreground font-mono-tabular mt-0.5">
            {fmt(monthlyAmount(item))}/mes
          </span>
        </span>
      </button>
      <FijoRowActions item={item} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} />
    </li>
  );
}

function FijosEmptyState({
  totalCount,
  onNew,
  onResetFilters,
}: {
  totalCount: number;
  onNew: () => void;
  onResetFilters: () => void;
}) {
  const isFilteredEmpty = totalCount > 0;
  return (
    <div className="border-y border-border-subtle py-12 text-center space-y-4">
      <CalendarClock
        className="size-6 mx-auto text-muted-foreground"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <div className="space-y-1 max-w-sm mx-auto">
        <h3 className="text-base font-semibold text-foreground">
          {isFilteredEmpty ? "Sin coincidencias" : "Sin conceptos fijos aún"}
        </h3>
        <p className="text-sm text-muted-foreground">
          {isFilteredEmpty
            ? "Ajusta los filtros de tipo, frecuencia o búsqueda para ver tus conceptos recurrentes."
            : "Registra ingresos periódicos, suscripciones y ahorros programados para proyectar tu mes."}
        </p>
      </div>
      {isFilteredEmpty ? (
        <Button
          type="button"
          variant="outline"
          onClick={onResetFilters}
          className="min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium"
        >
          Limpiar filtros
        </Button>
      ) : (
        <Button
          type="button"
          onClick={onNew}
          className="min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium gap-2"
        >
          <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Nuevo concepto
        </Button>
      )}
    </div>
  );
}

export const FijosListSection = memo(function FijosListSection({
  items,
  totalCount,
  selectedId,
  onSelect,
  onNew,
  onResetFilters,
  onEdit,
  onDelete,
  onToggle,
}: FijosListSectionProps) {
  return (
    <section aria-label="Lista de conceptos fijos" className="pt-5">
      <div className="flex items-end justify-between gap-3 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Listado recurrente</h2>
          <p className="text-xs text-muted-foreground mt-0.5 font-mono-tabular">
            {items.length} de {totalCount} {totalCount === 1 ? "concepto" : "conceptos"}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <FijosEmptyState totalCount={totalCount} onNew={onNew} onResetFilters={onResetFilters} />
      ) : (
        <ul className="hairline-list divide-y divide-border-subtle border-y border-border-subtle">
          {items.map((item) => (
            <FijoRow
              key={item.id}
              item={item}
              selected={selectedId === item.id}
              onSelect={onSelect}
              onEdit={onEdit}
              onDelete={onDelete}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </section>
  );
});
