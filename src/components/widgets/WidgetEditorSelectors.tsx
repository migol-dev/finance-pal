import { Label } from "@/components/ui/label";
import type { AccentColor } from "@/lib/finance/types";
import type { WidgetDomainSnapshot, WidgetThemeStyle } from "@/lib/widgets";
import { cn } from "@/lib/utils";
import { WIDGET_ACCENT_SWATCHES } from "./widget-catalog";

const THEME_CHOICES: readonly { id: WidgetThemeStyle; label: string }[] = [
  { id: "follow_app", label: "Seguir app" },
  { id: "editorial_light", label: "Editorial Claro" },
  { id: "obsidian_dark", label: "Obsidian Dark" },
  { id: "material_you", label: "Material You" },
];

const OPACITY_CHOICES: readonly number[] = [100, 90, 75, 65];

export const EDITOR_SELECT_CLASS =
  "h-10 min-h-[40px] w-full rounded-lg border border-border-subtle bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

export function WidgetAccentSelector({
  value,
  onChange,
  isDark = false,
  label = "Color de acento",
}: {
  value: AccentColor;
  onChange: (next: AccentColor) => void;
  isDark?: boolean;
  label?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-muted-foreground">{label}</Label>
      <div className="grid grid-cols-5 gap-1.5">
        {WIDGET_ACCENT_SWATCHES.map((swatch) => {
          const active = value === swatch.id;
          return (
            <button
              key={swatch.id}
              type="button"
              onClick={() => onChange(swatch.id)}
              aria-pressed={active}
              aria-label={`Acento ${swatch.label}`}
              title={swatch.label}
              className={cn(
                "min-h-[44px] rounded-lg border px-1 py-1.5 flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border-subtle bg-surface-subtle text-muted-foreground hover:border-border",
              )}
            >
              <span
                className="size-4 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: isDark ? swatch.dark : swatch.light }}
                aria-hidden="true"
              />
              <span className="max-w-full truncate">{swatch.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ThemeSelector({
  value,
  onChange,
}: {
  value: WidgetThemeStyle;
  onChange: (next: WidgetThemeStyle) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-muted-foreground">Tema del widget</Label>
      <div className="grid grid-cols-2 gap-2">
        {THEME_CHOICES.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={value === opt.id}
            className={cn(
              "min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors motion-reduce:transition-none",
              value === opt.id
                ? "border-primary bg-primary/10 text-primary"
                : "border-border-subtle bg-surface-subtle text-foreground hover:border-border",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function OpacitySelector({
  value,
  onChange,
}: {
  value: number;
  onChange: (opacity: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-muted-foreground">
        Opacidad de fondo ({value}%)
      </Label>
      <div className="grid grid-cols-4 gap-2">
        {OPACITY_CHOICES.map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => onChange(op)}
            aria-pressed={value === op}
            className={cn(
              "min-h-[40px] rounded-lg border text-xs font-mono-tabular font-semibold",
              value === op
                ? "border-primary bg-primary/10 text-primary"
                : "border-border-subtle bg-surface-subtle text-foreground",
            )}
          >
            {op}%
          </button>
        ))}
      </div>
    </div>
  );
}

export function GoalLinkSelector({
  snapshot,
  selectedId,
  onChange,
}: {
  snapshot: WidgetDomainSnapshot;
  selectedId?: string;
  onChange: (goalId: string) => void;
}) {
  if (snapshot.goals.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-muted-foreground">Meta vinculada</Label>
      <div className="flex flex-wrap gap-2">
        {snapshot.goals.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => onChange(g.id)}
            aria-pressed={selectedId === g.id}
            className={cn(
              "min-h-[40px] rounded-lg border px-3 text-xs font-medium",
              selectedId === g.id
                ? "border-primary bg-primary/10 text-primary"
                : "border-border-subtle bg-background text-foreground",
            )}
          >
            {g.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AccountLinkSelector({
  id,
  label,
  placeholder,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  options: readonly { id: string; label: string }[];
  value?: string;
  onChange: (id: string | undefined) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
        {label}
      </Label>
      <select
        id={id}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || undefined)}
        className={EDITOR_SELECT_CLASS}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function BudgetsCategorySelector({
  snapshot,
  selected,
  onChange,
}: {
  snapshot: WidgetDomainSnapshot;
  selected?: string[];
  onChange: (next: string[] | undefined) => void;
}) {
  const categories = Array.from(
    new Set(snapshot.budgets.map((budget) => budget.category).filter(Boolean)),
  );
  if (categories.length === 0) return null;
  const active = selected ?? [];

  const toggle = (category: string) => {
    const next = active.includes(category)
      ? active.filter((item) => item !== category)
      : [...active, category];
    onChange(next.length > 0 ? next : undefined);
  };

  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-muted-foreground">Categorías vinculadas</Label>
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => {
          const isActive = active.includes(category);
          return (
            <button
              key={category}
              type="button"
              onClick={() => toggle(category)}
              aria-pressed={isActive}
              className={cn(
                "min-h-[40px] rounded-lg border px-3 text-xs font-medium transition-colors motion-reduce:transition-none",
                isActive
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border-subtle bg-background text-foreground hover:border-border",
              )}
            >
              {category}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Sin selección se muestran todos los presupuestos.
      </p>
    </div>
  );
}
