import { Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { QuickCapturePreset, WidgetDomainSnapshot } from "@/lib/widgets";
import { QuickCapturePresetRow } from "./QuickCapturePresetRow";
import { useQuickCapturePresets } from "./useQuickCapturePresets";

export interface QuickCapturePresetsEditorProps {
  presets: QuickCapturePreset[];
  snapshot: WidgetDomainSnapshot;
  onChange: (next: QuickCapturePreset[]) => void;
  disabled?: boolean;
}

function PresetsHeader({ count }: { count: number }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Label className="text-xs font-semibold text-muted-foreground">
          Presets 1-Toque
        </Label>
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
          Hasta 4 botones que ejecutan un movimiento en un solo toque desde el widget.
        </p>
      </div>
      <span className="shrink-0 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-mono-tabular font-semibold text-muted-foreground">
        {count}/4
      </span>
    </div>
  );
}

function PresetsFooter({
  count,
  disabled,
  onAdd,
  onRestore,
}: {
  count: number;
  disabled: boolean;
  onAdd: () => void;
  onRestore: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onAdd}
        disabled={disabled || count >= 4}
        className="min-h-[40px] rounded-lg gap-1.5 text-xs"
      >
        <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        Añadir preset
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onRestore}
        disabled={disabled}
        className="min-h-[40px] rounded-lg gap-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        <RotateCcw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        Restaurar sugeridos
      </Button>
      {count >= 4 ? (
        <span className="text-[11px] text-muted-foreground">Máximo 4 presets 1-Toque.</span>
      ) : null}
    </div>
  );
}

export function QuickCapturePresetsEditor({
  presets,
  snapshot,
  onChange,
  disabled = false,
}: QuickCapturePresetsEditorProps) {
  const state = useQuickCapturePresets({ presets, snapshot, onChange, disabled });
  const toggleExpanded = (id: string) => {
    state.setExpandedId(state.expandedId === id ? null : id);
  };
  return (
    <div className="space-y-2.5">
      <PresetsHeader count={state.current.length} />
      <div className="rounded-xl border border-border-subtle bg-card divide-y divide-border-subtle overflow-hidden">
        {state.current.map((preset, index) => (
          <QuickCapturePresetRow
            key={preset.id}
            preset={preset}
            index={index}
            total={state.current.length}
            expanded={state.expandedId === preset.id}
            disabled={disabled}
            accounts={state.accounts}
            expenseCategories={state.expenseCategories}
            incomeCategories={state.incomeCategories}
            onToggle={toggleExpanded}
            onMove={state.handleMove}
            onDelete={state.handleDelete}
            onUpdate={state.updatePreset}
            onTypeChange={state.handleTypeChange}
          />
        ))}
      </div>
      <PresetsFooter
        count={state.current.length}
        disabled={disabled}
        onAdd={state.handleAdd}
        onRestore={state.handleRestore}
      />
    </div>
  );
}
