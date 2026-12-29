import { useEffect, useState } from "react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import type {
  WidgetDomainSnapshot,
  WidgetInstanceConfig,
} from "@/lib/widgets";
import { findWidgetFamilySpec, type WidgetFamilySpec } from "./widget-catalog";
import { WidgetAccentSelector, ThemeSelector, OpacitySelector } from "./WidgetEditorSelectors";
import { PreviewCard, WidgetFamilyControls } from "./WidgetEditorFamilyControls";

export { WidgetAccentSelector };

export interface WidgetInstanceEditorSheetProps {
  config: WidgetInstanceConfig | null;
  snapshot: WidgetDomainSnapshot;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (next: WidgetInstanceConfig) => Promise<void>;
}

function isWidgetDarkTheme(draft: WidgetInstanceConfig, snapshot: WidgetDomainSnapshot): boolean {
  return (
    draft.themeStyle === "obsidian_dark" ||
    (draft.themeStyle === "follow_app" && snapshot.appTheme === "dark")
  );
}

function EditorBody({
  draft,
  spec,
  snapshot,
  onChange,
}: {
  draft: WidgetInstanceConfig;
  spec: WidgetFamilySpec;
  snapshot: WidgetDomainSnapshot;
  onChange: (patch: Partial<WidgetInstanceConfig>) => void;
}) {
  const isDarkWidgetTheme = isWidgetDarkTheme(draft, snapshot);
  return (
    <div className="space-y-4 overflow-y-auto flex-1 pr-1">
      <PreviewCard draft={draft} spec={spec} snapshot={snapshot} onChange={onChange} />
      <ThemeSelector value={draft.themeStyle} onChange={(themeStyle) => onChange({ themeStyle })} />
      <WidgetAccentSelector
        value={draft.accentColor}
        onChange={(accentColor) => onChange({ accentColor })}
        isDark={isDarkWidgetTheme}
      />
      <OpacitySelector
        value={draft.backgroundOpacityPct}
        onChange={(backgroundOpacityPct) => onChange({ backgroundOpacityPct })}
      />
      <WidgetFamilyControls draft={draft} spec={spec} snapshot={snapshot} onChange={onChange} />
    </div>
  );
}

export function WidgetInstanceEditorSheet({
  config,
  snapshot,
  open,
  onOpenChange,
  onSave,
}: WidgetInstanceEditorSheetProps) {
  const [draft, setDraft] = useState<WidgetInstanceConfig | null>(config);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config, open]);

  if (!draft) return null;
  const spec = findWidgetFamilySpec(draft.family);

  const patchDraft = (patch: Partial<WidgetInstanceConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({ ...draft, updatedAt: new Date().toISOString() });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-w-lg mx-auto bg-card border-t border-border px-4 pb-6 rounded-t-2xl max-h-[90dvh] flex flex-col">
        <DrawerHeader className="px-0 text-left shrink-0">
          <DrawerTitle className="font-display text-lg font-semibold">
            Personalizar · {spec.title}
          </DrawerTitle>
          <DrawerDescription className="text-xs text-muted-foreground">
            Instancia #{draft.appWidgetId} · Los cambios se reflejan en tu escritorio al guardar.
          </DrawerDescription>
        </DrawerHeader>
        <EditorBody draft={draft} spec={spec} snapshot={snapshot} onChange={patchDraft} />
        <DrawerFooter className="px-0 pt-3 shrink-0">
          <Button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="w-full min-h-[48px] rounded-xl font-semibold"
          >
            {saving ? "Aplicando…" : "Guardar y actualizar widget"}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
