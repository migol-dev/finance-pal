import React, { useState, useMemo, useCallback, memo } from "react";
import { useFinanceData } from "@/hooks/useFinanceData";
import { ChangeAction, ChangeEntity, ChangeLogEntry, formatChangeLogLabel } from "@/lib/finance";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import {
  Trash2,
  History,
  Search,
  PlusCircle,
  Pencil,
  Trash,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Layers,
  Receipt,
  CalendarClock,
  Target,
  HandCoins,
  PieChart,
} from "lucide-react";
import { toast } from "sonner";

const ENTITY_CONFIG: Record<
  ChangeEntity,
  { label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number | string }> }
> = {
  transaction: { label: "Movimiento", icon: Receipt },
  fixed: { label: "Fijo", icon: CalendarClock },
  goal: { label: "Meta", icon: Target },
  debt: { label: "Deuda", icon: HandCoins },
  budget: { label: "Presupuesto", icon: PieChart },
};

const ACTION_CONFIG: Record<
  ChangeAction,
  { label: string; tone: string; bgTone: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number | string }> }
> = {
  create: {
    label: "Creado",
    tone: "text-success",
    bgTone: "bg-success/10 text-success",
    icon: PlusCircle,
  },
  update: {
    label: "Editado",
    tone: "text-primary",
    bgTone: "bg-primary/10 text-primary",
    icon: Pencil,
  },
  delete: {
    label: "Eliminado",
    tone: "text-destructive",
    bgTone: "bg-destructive/10 text-destructive",
    icon: Trash,
  },
};

import { sanitizeStringForLog } from "@/lib/log-sanitizer";
const ENTITY_FILTERS = [
  { id: "all", label: "Todas" },
  { id: "transaction", label: "Movimientos" },
  { id: "fixed", label: "Fijos" },
  { id: "budget", label: "Presupuestos" },
  { id: "goal", label: "Metas" },
  { id: "debt", label: "Deudas" },
] as const;

const ACTION_FILTERS = [
  { id: "all", label: "Todas" },
  { id: "create", label: "Creados" },
  { id: "update", label: "Editados" },
  { id: "delete", label: "Eliminados" },
] as const;

function pillClass(active: boolean): string {
  return `px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary flex items-center justify-center ${
    active
      ? "bg-foreground text-background font-semibold"
      : "bg-surface-subtle border border-border-subtle text-muted-foreground hover:text-foreground"
  }`;
}

function fmtVal(v: unknown): string {
  if (v === undefined || v === null) return "—";
  if (typeof v === "object") {
    try {
      return sanitizeStringForLog(JSON.stringify(v)).slice(0, 40);
    } catch {
      return "[Objeto]";
    }
  }
  const str = sanitizeStringForLog(String(v));
  return str.length > 40 ? str.slice(0, 40) + "…" : str;
}

function getDayHeader(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const isToday =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday =
      d.getDate() === yesterday.getDate() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getFullYear() === yesterday.getFullYear();

    if (isToday) return "Hoy";
    if (isYesterday) return "Ayer";

    return d.toLocaleDateString("es-MX", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
  } catch {
    return dateStr;
  }
}

const PAGE_SIZE = 40;

export const HistorialV2 = memo(function HistorialV2() {
  const { changeLog, clearChangeLog } = useFinanceData();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedEntity, setSelectedEntity] = useState<string>("all");
  const [selectedAction, setSelectedAction] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [expandedEntries, setExpandedEntries] = useState<Record<string, boolean>>({});

  const handleClear = useCallback(() => {
    clearChangeLog();
    toast.success("Historial de cambios borrado");
  }, [clearChangeLog]);

  const toggleExpand = useCallback((id: string) => {
    setExpandedEntries((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return changeLog.filter((entry) => {
      if (selectedEntity !== "all" && entry.entity !== selectedEntity) return false;
      if (selectedAction !== "all" && entry.action !== selectedAction) return false;
      if (!q) return true;

      const displayLabel = formatChangeLogLabel(entry.label);
      if (displayLabel.toLowerCase().includes(q)) return true;
      if (ENTITY_CONFIG[entry.entity]?.label.toLowerCase().includes(q)) return true;
      if (ACTION_CONFIG[entry.action]?.label.toLowerCase().includes(q)) return true;

      if (entry.changes && entry.changes.length > 0) {
        return entry.changes.some(
          (c) =>
            c.field.toLowerCase().includes(q) ||
            String(c.from ?? "").toLowerCase().includes(q) ||
            String(c.to ?? "").toLowerCase().includes(q)
        );
      }
      return false;
    });
  }, [changeLog, selectedEntity, selectedAction, search]);

  const pagedEntries = useMemo(() => filteredEntries.slice(0, visibleCount), [filteredEntries, visibleCount]);

  const groupedByDay = useMemo(() => {
    const groups: { day: string; entries: ChangeLogEntry[] }[] = [];
    let currentDay = "";
    let currentList: ChangeLogEntry[] = [];

    for (const entry of pagedEntries) {
      const day = getDayHeader(entry.at);
      if (day !== currentDay) {
        if (currentList.length > 0) groups.push({ day: currentDay, entries: currentList });
        currentDay = day;
        currentList = [entry];
      } else {
        currentList.push(entry);
      }
    }
    if (currentList.length > 0) groups.push({ day: currentDay, entries: currentList });
    return groups;
  }, [pagedEntries]);

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) => prev + PAGE_SIZE);
  }, []);

  return (
    <div className="min-h-screen pb-32">
      <div className="max-w-4xl mx-auto">
        <PageHeader
          title="Historial"
          subtitle="Registro cronológico de movimientos, adiciones y actividades"
          actions={
            changeLog.length > 0 ? (
              <Button
                onClick={() => setConfirmOpen(true)}
                variant="ghost"
                className="min-h-[48px] sm:min-h-[40px] px-3.5 rounded-lg border border-border-subtle text-xs font-semibold text-destructive hover:bg-destructive/10 active:scale-[0.98] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                aria-label="Limpiar historial"
              >
                <Trash2 className="size-3.5 mr-1.5" strokeWidth={1.5} aria-hidden="true" />
                Limpiar
              </Button>
            ) : undefined
          }
        />

        <ElegantConfirm
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={
            <span>
              ¿Borrar historial de actividades?
              <span className="sr-only">¿Borrar historial de auditoría?</span>
            </span>
          }
          description="Se eliminarán todas las entradas registradas de actividades y cambios. Esta acción no afecta tus saldos ni tus registros financieros."
          onConfirm={handleClear}
          icon={Trash2}
          iconColor="bg-destructive"
        />

        <div className="px-4 sm:px-6 lg:px-0 pt-5 space-y-5">
          <div className="rounded-xl border border-border-subtle bg-card p-4 space-y-3">
            <div className="relative">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                type="text"
                placeholder="Buscar por concepto, campo o valor modificado..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                className="w-full pl-10 pr-10 py-2.5 min-h-[48px] sm:min-h-[44px] rounded-lg bg-surface-subtle border border-border-subtle text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 size-8 rounded-lg text-xs text-muted-foreground hover:text-foreground flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border-subtle text-xs font-mono-tabular">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground mr-1">
                Entidad:
              </span>
              {ENTITY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={selectedEntity === f.id}
                  onClick={() => {
                    setSelectedEntity(f.id);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={pillClass(selectedEntity === f.id)}
                >
                  {f.label}
                </button>
              ))}

              <div className="h-4 w-px bg-border-subtle mx-1 hidden sm:block" />

              <span className="text-[11px] uppercase tracking-wider text-muted-foreground mr-1">
                Acción:
              </span>
              {ACTION_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={selectedAction === f.id}
                  onClick={() => {
                    setSelectedAction(f.id);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={pillClass(selectedAction === f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {changeLog.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-subtle p-12 text-center space-y-2">
              <History className="size-10 mx-auto text-muted-foreground" strokeWidth={1.25} aria-hidden="true" />
              <p className="text-base font-semibold text-foreground">
                Aún no hay cambios registrados
              </p>
              <p className="text-xs text-muted-foreground">
                Los cambios que realices en movimientos, metas, fijos o deudas se registrarán aquí con detalle cronológico.
              </p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-subtle p-8 text-center space-y-1">
              <p className="text-sm font-semibold text-foreground">Sin resultados para esta búsqueda</p>
              <p className="text-xs text-muted-foreground">
                Prueba cambiando los filtros de entidad o limpiando el texto del buscador.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedByDay.map(({ day, entries }) => (
                <div key={day} className="space-y-2">
                  <div className="flex items-center gap-3 px-1">
                    <span className="text-[11px] font-mono-tabular uppercase tracking-wider font-bold text-muted-foreground">
                      {day}
                    </span>
                    <div className="flex-1 h-px bg-border-subtle" />
                  </div>

                  <div className="rounded-xl border border-border-subtle bg-card divide-y divide-border-subtle overflow-hidden">
                    {entries.map((entry) => {
                      const actionConfig = ACTION_CONFIG[entry.action] ?? ACTION_CONFIG.update;
                      const entityConfig = ENTITY_CONFIG[entry.entity] ?? { label: entry.entity, icon: Layers };
                      const ActionIcon = actionConfig.icon;
                      const EntityIcon = entityConfig.icon;
                      const isExpanded = !!expandedEntries[entry.id];
                      const changesCount = entry.changes?.length ?? 0;

                      return (
                        <div key={entry.id} className="p-4 space-y-2.5">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className={`size-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${actionConfig.bgTone}`}>
                              <ActionIcon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-foreground truncate">
                                {formatChangeLogLabel(entry.label)}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs text-muted-foreground font-mono-tabular">
                                <span className={`font-bold ${actionConfig.tone}`}>{actionConfig.label}</span>
                                <span>·</span>
                                <span className="flex items-center gap-1 font-medium text-foreground">
                                  <EntityIcon className="size-3" strokeWidth={1.5} aria-hidden="true" />
                                  {entityConfig.label}
                                </span>
                                <span>·</span>
                                <span>
                                  {new Date(entry.at).toLocaleTimeString("es-MX", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                            </div>
                          </div>

                          {changesCount > 0 && (
                            <div className="mt-2 pl-11 space-y-1">
                              {(isExpanded ? entry.changes! : entry.changes!.slice(0, 2)).map((c, idx) => (
                                <div
                                  key={idx}
                                  className="text-xs font-mono-tabular bg-surface-subtle border border-border-subtle rounded-lg p-2 flex items-center gap-2 flex-wrap"
                                >
                                  <span className="font-sans font-semibold text-foreground/80 min-w-[70px]">
                                    {c.field}:
                                  </span>
                                  <span className="line-through text-muted-foreground opacity-70">
                                    {fmtVal(c.from)}
                                  </span>
                                  <ArrowRight className="size-3 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                                  <span className="font-semibold text-foreground">{fmtVal(c.to)}</span>
                                </div>
                              ))}

                              {changesCount > 2 && (
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  onClick={() => toggleExpand(entry.id)}
                                  className="text-[11px] font-semibold text-primary flex items-center gap-1 py-1 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                                >
                                  {isExpanded ? (
                                    <>
                                      <ChevronUp className="size-3" aria-hidden="true" />
                                      Mostrar menos
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className="size-3" aria-hidden="true" />
                                      Ver todos los {changesCount} cambios
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {visibleCount < filteredEntries.length && (
                <div className="pt-2 text-center">
                  <Button
                    onClick={handleLoadMore}
                    variant="outline"
                    className="rounded-lg border-border-subtle text-xs font-mono-tabular px-6 py-2.5 min-h-[48px] sm:min-h-[44px] h-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    Cargar más registros ({visibleCount} de {filteredEntries.length})
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default HistorialV2;
