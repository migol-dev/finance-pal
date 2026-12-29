import { useState } from "react";
import type { QuickCapturePreset, WidgetDomainSnapshot } from "@/lib/widgets";
import {
  cloneDefaultPresets,
  createNewPreset,
  movePreset,
  patchTypeChange,
  resolveExpenseCategories,
  resolveIncomeCategories,
  resolvePresets,
} from "./quick-capture-presets-model";

interface UseQuickCapturePresetsArgs {
  presets: QuickCapturePreset[];
  snapshot: WidgetDomainSnapshot;
  onChange: (next: QuickCapturePreset[]) => void;
  disabled: boolean;
}

export function useQuickCapturePresets({
  presets,
  snapshot,
  onChange,
  disabled,
}: UseQuickCapturePresetsArgs) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const current = resolvePresets(presets);
  const expenseCategories = resolveExpenseCategories(snapshot);
  const incomeCategories = resolveIncomeCategories(snapshot);
  const accounts = snapshot.accounts;

  const updatePreset = (
    id: string,
    updater: (preset: QuickCapturePreset) => QuickCapturePreset,
  ) => {
    onChange(current.map((preset) => (preset.id === id ? updater(preset) : preset)));
  };

  const handleAdd = () => {
    if (disabled || current.length >= 4) return;
    const next = createNewPreset(current.length, expenseCategories);
    onChange([...current, next]);
    setExpandedId(next.id);
  };

  const handleRestore = () => {
    if (disabled) return;
    onChange(cloneDefaultPresets());
    setExpandedId(null);
  };

  const handleDelete = (id: string) => {
    if (disabled) return;
    onChange(current.filter((preset) => preset.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    if (disabled) return;
    const next = movePreset(current, index, direction);
    if (next) onChange(next);
  };

  const handleTypeChange = (preset: QuickCapturePreset, nextType: QuickCapturePreset["type"]) => {
    updatePreset(preset.id, (prev) =>
      patchTypeChange(prev, nextType, accounts, expenseCategories, incomeCategories),
    );
  };
  return {
    expandedId, current, accounts, expenseCategories, incomeCategories,
    setExpandedId, updatePreset, handleAdd, handleRestore, handleDelete, handleMove, handleTypeChange,
  };
}
