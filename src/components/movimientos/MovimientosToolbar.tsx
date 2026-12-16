import { Account, CustomCategory, getCategoriesMap, iconIdFor } from "@/lib/finance";
import { cn } from "@/lib/utils";
import { AppIcon } from "@/components/icons/AppIcon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ChevronDown,
  ChevronUp,
  Receipt,
  Search,
  SlidersHorizontal,
  Wallet,
  X,
} from "lucide-react";
import { DATE_PRESETS, DatePresetKey, FILTER_TABS, TxType } from "./types";

interface MovimientosToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  filter: "all" | TxType;
  onFilterChange: (value: "all" | TxType) => void;
  accountFilter: string;
  onAccountFilterChange: (value: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  datePreset: DatePresetKey;
  onDatePresetChange: (value: DatePresetKey) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  isMoreFiltersOpen: boolean;
  onToggleMoreFilters: () => void;
  onOpenMoreFilters: () => void;
  secondaryActiveCount: number;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  accounts: Account[];
  categoriesMap: ReturnType<typeof getCategoriesMap>;
  customCategories: CustomCategory[];
}

export function MovimientosToolbar({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  accountFilter,
  onAccountFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  datePreset,
  onDatePresetChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  isMoreFiltersOpen,
  onToggleMoreFilters,
  onOpenMoreFilters,
  secondaryActiveCount,
  hasActiveFilters,
  onResetFilters,
  accounts,
  categoriesMap,
  customCategories,
}: MovimientosToolbarProps) {
  return (
    <section className="px-4 sm:px-6 mb-6 space-y-3" aria-label="Filtros de movimientos">
      {/* Nivel 1: Fila Principal (Buscador + Tipos Basicos + Boton Mas filtros + Limpiar) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" strokeWidth={1.5} />
          <Input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Buscar por concepto, categoría o método..."
            className="pl-9 pr-9 h-10 text-xs rounded-xl bg-card/60 border-border-subtle focus-visible:ring-1 focus-visible:ring-primary/40"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 size-6 rounded-lg text-xs text-muted-foreground hover:text-foreground flex items-center justify-center"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-muted/40 border border-border-subtle">
            {FILTER_TABS.slice(0, 3).map((tab) => {
              const isActive = filter === tab.k;
              return (
                <button
                  key={tab.k}
                  type="button"
                  onClick={() => onFilterChange(tab.k as "all" | TxType)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.98] ${
                    isActive
                      ? "bg-foreground text-background shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            {(filter === "saving" || filter === "transfer") && (
              <button
                type="button"
                onClick={() => onFilterChange("all")}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-foreground text-background shadow-xs flex items-center gap-1"
              >
                <span>{filter === "saving" ? "Ahorros" : "Traspasos"}</span>
                <X className="size-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMoreFilters}
            aria-expanded={isMoreFiltersOpen}
            className={`h-10 px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.98] ${
              secondaryActiveCount > 0 || isMoreFiltersOpen
                ? "bg-primary/10 border-primary/30 text-primary font-semibold"
                : "bg-card border-border-subtle text-muted-foreground hover:text-foreground hover:bg-muted/30"
            }`}
          >
            <SlidersHorizontal className="size-3.5" strokeWidth={1.75} />
            <span>Más filtros</span>
            {secondaryActiveCount > 0 && (
              <span className="size-4 rounded-full bg-primary text-primary-foreground text-[11px] font-bold flex items-center justify-center font-mono-tabular">
                {secondaryActiveCount}
              </span>
            )}
            {isMoreFiltersOpen ? (
              <ChevronUp className="size-3.5 opacity-70" />
            ) : (
              <ChevronDown className="size-3.5 opacity-70" />
            )}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              aria-label="Limpiar filtros"
              className="h-10 px-3 rounded-xl border border-border-subtle bg-card/60 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 active:scale-[0.98] transition"
              title="Restablecer todos los filtros"
            >
              <X className="size-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Limpiar filtros</span>
              <span className="sm:hidden">Limpiar</span>
            </button>
          )}
        </div>
      </div>

      {/* Nivel 2: Bandeja Desplegable (Cuentas, Categorias, Rango de Fechas, Tipos secundarios) */}
      <div
        className={cn(
          "overflow-hidden transition-[width,max-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          isMoreFiltersOpen
            ? "max-h-[1200px] opacity-100"
            : "max-h-0 opacity-0 pointer-events-none -mt-3"
        )}
      >
        <div className="p-4 rounded-xl bg-card/70 backdrop-blur-md border border-border-subtle space-y-4 shadow-soft">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Wallet className="size-3 text-primary" strokeWidth={1.75} /> Cuenta
              </Label>
              <Select value={accountFilter} onValueChange={onAccountFilterChange}>
                <SelectTrigger className="w-full h-9 text-xs rounded-xl border-border-subtle bg-background/80">
                  <SelectValue placeholder="Todas las cuentas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las cuentas</SelectItem>
                  {accounts.map((a: Account) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name} ({a.type === "cash" ? "Efectivo" : "Banco"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Receipt className="size-3 text-primary" strokeWidth={1.75} /> Categoría
              </Label>
              <Select value={categoryFilter} onValueChange={onCategoryFilterChange}>
                <SelectTrigger className="w-full h-9 text-xs rounded-xl border-border-subtle bg-background/80">
                  <SelectValue placeholder="Todas las categorías" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las categorías</SelectItem>
                  {Object.keys(categoriesMap).map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      <span className="inline-flex items-center gap-1.5">
                        <AppIcon
                          name={iconIdFor(cat, customCategories)}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                        <span>{cat}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Otros tipos
              </Label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onFilterChange(filter === "saving" ? "all" : "saving")}
                  className={`flex-1 h-9 px-3 rounded-xl text-xs font-medium border transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    filter === "saving"
                      ? "bg-primary text-primary-foreground border-primary font-bold shadow-xs"
                      : "bg-background/80 border-border-subtle text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Ahorros
                </button>
                <button
                  type="button"
                  onClick={() => onFilterChange(filter === "transfer" ? "all" : "transfer")}
                  className={`flex-1 h-9 px-3 rounded-xl text-xs font-medium border transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    filter === "transfer"
                      ? "bg-primary text-primary-foreground border-primary font-bold shadow-xs"
                      : "bg-background/80 border-border-subtle text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Traspasos
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-border-subtle space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Periodo de búsqueda
              </Label>
              {datePreset !== "all" && (
                <button
                  type="button"
                  onClick={() => {
                    onDatePresetChange("all");
                    onDateFromChange("");
                    onDateToChange("");
                  }}
                  className="text-[11px] text-primary hover:underline"
                >
                  Restablecer a mes activo
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {DATE_PRESETS.map((preset) => {
                const isActive = datePreset === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => {
                      onDatePresetChange(preset.key);
                      if (!isMoreFiltersOpen) onOpenMoreFilters();
                    }}
                    className={`px-3 py-1 rounded-xl text-xs font-medium transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.98] ${
                      isActive
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : "bg-muted/40 border border-border-subtle text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {datePreset === "custom" && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 pt-2">
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <span className="text-xs text-muted-foreground w-12 sm:w-auto">Desde:</span>
                  <Input
                    type="date"
                    aria-label="Fecha desde"
                    value={dateFrom}
                    onChange={(e) => onDateFromChange(e.target.value)}
                    className="h-9 w-full sm:w-40 text-xs rounded-xl bg-background"
                  />
                </div>
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <span className="text-xs text-muted-foreground w-12 sm:w-auto">Hasta:</span>
                  <Input
                    type="date"
                    aria-label="Fecha hasta"
                    value={dateTo}
                    onChange={(e) => onDateToChange(e.target.value)}
                    className="h-9 w-full sm:w-40 text-xs rounded-xl bg-background"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
