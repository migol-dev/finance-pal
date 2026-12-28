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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  WidgetDomainSnapshot,
  WidgetInstanceConfig,
  WidgetThemeStyle,
} from "@/lib/widgets";
import { cn } from "@/lib/utils";
import { findWidgetFamilySpec, inferPreviewSize, type WidgetFamilySpec } from "./widget-catalog";
import { WidgetLivePreview } from "./WidgetLivePreview";

export interface WidgetInstanceEditorSheetProps {
  config: WidgetInstanceConfig | null;
  snapshot: WidgetDomainSnapshot;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (next: WidgetInstanceConfig) => Promise<void>;
}

const THEME_CHOICES: readonly { id: WidgetThemeStyle; label: string }[] = [
  { id: "follow_app", label: "Seguir app" },
  { id: "editorial_light", label: "Editorial Claro" },
  { id: "obsidian_dark", label: "Obsidian Dark" },
  { id: "material_you", label: "Material You" },
];

const OPACITY_CHOICES: readonly number[] = [100, 90, 75, 65];

function ThemeSelector({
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

function OpacitySelector({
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

function GoalLinkSelector({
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
  const previewSize = inferPreviewSize(draft.widthDp, draft.heightDp);
  return (
    <div className="space-y-4 overflow-y-auto flex-1 pr-1">
      <div className="rounded-2xl bg-surface-subtle p-4 border border-border-subtle">
        <WidgetLivePreview
          family={draft.family}
          size={previewSize}
          themeStyle={draft.themeStyle}
          opacityPct={draft.backgroundOpacityPct}
          isMasked={draft.isMasked}
          snapshot={snapshot}
          onToggleMask={
            spec.supportsPrivacyToggle ? () => onChange({ isMasked: !draft.isMasked }) : undefined
          }
        />
      </div>

      <ThemeSelector value={draft.themeStyle} onChange={(themeStyle) => onChange({ themeStyle })} />
      <OpacitySelector
        value={draft.backgroundOpacityPct}
        onChange={(backgroundOpacityPct) => onChange({ backgroundOpacityPct })}
      />

      {draft.family === "goal_spotlight" && (
        <GoalLinkSelector
          snapshot={snapshot}
          selectedId={draft.targetGoalIds?.[0]}
          onChange={(goalId) => onChange({ targetGoalIds: [goalId] })}
        />
      )}

      {spec.supportsPrivacyToggle && (
        <div className="flex items-center justify-between gap-3 py-2 border-t border-border-subtle">
          <div>
            <Label htmlFor="widget-privacy-switch" className="text-sm font-medium text-foreground">
              Ocultar montos (••••)
            </Label>
            <p className="text-xs text-muted-foreground">
              Estado inicial del alternador permanente de visibilidad en este widget.
            </p>
          </div>
          <Switch
            id="widget-privacy-switch"
            checked={draft.isMasked}
            onCheckedChange={(checked) => onChange({ isMasked: checked })}
          />
        </div>
      )}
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
