import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import type { QuickCapturePreset } from "@/lib/widgets";
import { cn } from "@/lib/utils";
import {
  ICON_ACTION_CLASS,
  presetSummary,
  type PresetAccount,
} from "./quick-capture-presets-model";
import { PresetFields } from "./PresetFields";

interface QuickCapturePresetRowProps {
  preset: QuickCapturePreset;
  index: number;
  total: number;
  expanded: boolean;
  disabled: boolean;
  accounts: PresetAccount[];
  expenseCategories: string[];
  incomeCategories: string[];
  onToggle: (id: string) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, updater: (preset: QuickCapturePreset) => QuickCapturePreset) => void;
  onTypeChange: (preset: QuickCapturePreset, type: QuickCapturePreset["type"]) => void;
}

function PresetToggleButton({
  preset,
  expanded,
  onToggle,
}: {
  preset: QuickCapturePreset;
  expanded: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(preset.id)}
      aria-expanded={expanded}
      className="flex min-h-[40px] flex-1 min-w-0 items-center justify-between gap-2 rounded-lg px-2 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-foreground truncate">
          {preset.label || "Sin nombre"}
        </span>
        <span className="block text-[11px] font-mono-tabular text-muted-foreground truncate">
          {presetSummary(preset)}
        </span>
      </span>
      <ChevronDown
        className={cn(
          "size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
          expanded && "rotate-180",
        )}
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </button>
  );
}

function PresetRowActions({
  preset,
  index,
  total,
  disabled,
  onMove,
  onDelete,
}: Pick<
  QuickCapturePresetRowProps,
  "preset" | "index" | "total" | "disabled" | "onMove" | "onDelete"
>) {
  const label = preset.label || "preset";
  return (
    <div className="flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        onClick={() => onMove(index, -1)}
        disabled={disabled || index === 0}
        aria-label={`Subir ${label}`}
        title="Subir"
        className={ICON_ACTION_CLASS}
      >
        <ChevronUp className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onMove(index, 1)}
        disabled={disabled || index === total - 1}
        aria-label={`Bajar ${label}`}
        title="Bajar"
        className={ICON_ACTION_CLASS}
      >
        <ChevronDown className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onDelete(preset.id)}
        disabled={disabled}
        aria-label={`Eliminar ${label}`}
        title="Eliminar"
        className={ICON_ACTION_CLASS}
      >
        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

export function QuickCapturePresetRow(props: QuickCapturePresetRowProps) {
  const { preset, expanded, accounts, expenseCategories, incomeCategories } = props;
  return (
    <div className="p-2">
      <div className="flex items-center gap-1">
        <PresetToggleButton preset={preset} expanded={expanded} onToggle={props.onToggle} />
        <PresetRowActions
          preset={preset}
          index={props.index}
          total={props.total}
          disabled={props.disabled}
          onMove={props.onMove}
          onDelete={props.onDelete}
        />
      </div>
      {expanded ? (
        <PresetFields
          preset={preset}
          disabled={props.disabled}
          accounts={accounts}
          expenseCategories={expenseCategories}
          incomeCategories={incomeCategories}
          onUpdate={props.onUpdate}
          onTypeChange={props.onTypeChange}
        />
      ) : null}
    </div>
  );
}
