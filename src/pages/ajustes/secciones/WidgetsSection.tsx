import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Eye, LayoutGrid, SlidersHorizontal, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFinanceData } from "@/hooks/useFinanceData";
import { useSystemTheme } from "@/hooks/useSystemTheme";
import { isAndroidWidgetBridgeActive } from "@/hooks/useAndroidWidgetSync";
import type { AccentColor } from "@/lib/finance/types";
import {
  buildWidgetDomainSnapshot,
  type QuickCapturePreset,
  type WidgetInstanceConfig,
  type WidgetThemeStyle,
} from "@/lib/widgets";
import { FinanceWidgets } from "@/plugins/finance-widgets";
import { cn } from "@/lib/utils";
import {
  DEFAULT_QUICK_CAPTURE_PRESETS,
  WIDGET_FAMILY_CATALOG,
  WIDGET_SIZE_DIMENSIONS,
  findWidgetFamilySpec,
  inferPreviewSize,
  type WidgetPreviewSize,
} from "@/components/widgets/widget-catalog";
import { WidgetLivePreview } from "@/components/widgets/WidgetLivePreview";
import { WidgetAccentSelector, WidgetInstanceEditorSheet } from "@/components/widgets/WidgetInstanceEditorSheet";
import { QuickCapturePresetsEditor } from "@/components/widgets/QuickCapturePresetsEditor";
import { PinToHomeButton } from "@/components/widgets/PinToHomeButton";
import type { SectionProps } from "../types";

export function WidgetsSection({ onBack }: SectionProps) {
  const finance = useFinanceData();
  const { resolvedTheme } = useSystemTheme();
  const isAndroid = isAndroidWidgetBridgeActive();

  const [activeWidgets, setActiveWidgets] = useState<WidgetInstanceConfig[]>([]);
  const [editing, setEditing] = useState<WidgetInstanceConfig | null>(null);
  const [previewFamilyIdx, setPreviewFamilyIdx] = useState(0);
  const [previewSize, setPreviewSize] = useState<WidgetPreviewSize>("4x2");
  const [previewTheme, setPreviewTheme] = useState<WidgetThemeStyle>("editorial_light");
  const [previewAccent, setPreviewAccent] = useState<AccentColor>("emerald");
  const [previewMasked, setPreviewMasked] = useState(false);
  const [previewPresets, setPreviewPresets] = useState<QuickCapturePreset[]>(() =>
    DEFAULT_QUICK_CAPTURE_PRESETS.map((preset) => ({ ...preset })),
  );

  const selectedSpec = WIDGET_FAMILY_CATALOG[previewFamilyIdx] ?? WIDGET_FAMILY_CATALOG[0];

  const snapshot = useMemo(
    () =>
      buildWidgetDomainSnapshot({
        accounts: finance.accounts,
        transactions: finance.transactions,
        fixedItems: finance.fixedItems,
        goals: finance.goals,
        debts: finance.debts,
        budgets: finance.budgets,
        currency: finance.profile?.currency ?? "MXN",
        appTheme: resolvedTheme === "dark" ? "dark" : "light",
        appAccent: finance.appSettings?.accentColor ?? "emerald",
        customCategories: finance.customCategories,
      }),
    [
      finance.accounts,
      finance.transactions,
      finance.fixedItems,
      finance.goals,
      finance.debts,
      finance.budgets,
      finance.profile?.currency,
      finance.appSettings?.accentColor,
      finance.customCategories,
      resolvedTheme,
    ],
  );

  const loadWidgets = useCallback(async () => {
    if (!isAndroid) return;
    try {
      const res = await FinanceWidgets.listActiveWidgets();
      setActiveWidgets(res.widgets ?? []);
    } catch {
      setActiveWidgets([]);
    }
  }, [isAndroid]);

  useEffect(() => {
    void loadWidgets();
  }, [loadWidgets]);

  const handleSelectFamily = (idx: number) => {
    setPreviewFamilyIdx(idx);
    const nextSpec = WIDGET_FAMILY_CATALOG[idx];
    if (nextSpec && !nextSpec.sizes.includes(previewSize)) {
      setPreviewSize(nextSpec.defaultSize);
    }
  };

  const handleSaveInstance = async (next: WidgetInstanceConfig) => {
    await FinanceWidgets.updateWidgetConfig({ config: next });
    setActiveWidgets((prev) =>
      prev.map((w) => (w.appWidgetId === next.appWidgetId ? next : w)),
    );
    toast.success("Widget actualizado en tu pantalla principal.");
  };

  const presetConfig: Partial<WidgetInstanceConfig> = {
    themeStyle: previewTheme,
    isMasked: previewMasked,
    widthDp: WIDGET_SIZE_DIMENSIONS[previewSize].widthDp,
    heightDp: WIDGET_SIZE_DIMENSIONS[previewSize].heightDp,
    ...(selectedSpec.id === "quick_capture" ? { presets: previewPresets } : {}),
  };
  const previewPresetConfig: Partial<WidgetInstanceConfig> = {
    ...presetConfig,
    accentColor: previewAccent,
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver a Ajustes"
            className="lg:hidden size-10 rounded-lg border border-border-subtle inline-flex items-center justify-center hover:bg-surface-subtle"
          >
            <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-foreground truncate">
              Widgets de Inicio (Android)
            </h2>
            <p className="text-xs text-muted-foreground">
              8 familias adaptativas con botón de privacidad permanente y edición en vivo.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-1 text-[11px] font-mono-tabular font-semibold shrink-0">
          <Smartphone className="size-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
          {isAndroid ? `${activeWidgets.length} activos` : "Solo Android"}
        </span>
      </div>

      {/* Widgets activos en el escritorio */}
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground font-mono-tabular">
          Widgets colocados actualmente
        </h3>
        {activeWidgets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-subtle p-4 text-xs text-muted-foreground flex items-center gap-3">
            <LayoutGrid className="size-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {isAndroid
                ? "Aún no tienes widgets de Finance Pal colocados. Fija cualquiera del catálogo inferior en 1 toque."
                : "Aquí aparecerán tus widgets activos cuando uses la app instalada en Android. Mientras tanto puedes explorar la vista previa interactiva."}
            </span>
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-card">
            {activeWidgets.map((w) => {
              const spec = findWidgetFamilySpec(w.family);
              const sizeTag = inferPreviewSize(w.widthDp, w.heightDp);
              return (
                <li key={w.appWidgetId} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {spec.title} <span className="text-xs font-mono-tabular text-muted-foreground">#{w.appWidgetId}</span>
                    </p>
                    <p className="text-xs font-mono-tabular text-muted-foreground">
                      {sizeTag} · {w.isMasked ? "Cifras ocultas (••••)" : "Cifras visibles"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEditing(w)}
                    className="min-h-[44px] sm:min-h-[36px] rounded-lg gap-1.5 text-xs shrink-0"
                  >
                    <SlidersHorizontal className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Editar
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Vista previa morfológica interactiva */}
      <section className="space-y-3 border-t border-border-subtle pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground font-mono-tabular">
            Vista previa interactiva · {selectedSpec.code} {selectedSpec.title}
          </h3>
          <div className="flex items-center gap-1.5">
            {(["editorial_light", "obsidian_dark", "material_you"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPreviewTheme(t)}
                aria-pressed={previewTheme === t}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium border",
                  previewTheme === t
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border-subtle text-muted-foreground",
                )}
              >
                {t === "editorial_light" ? "Claro" : t === "obsidian_dark" ? "Oscuro" : "Material You"}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-5 space-y-4">
          <WidgetLivePreview
            family={selectedSpec.id}
            size={previewSize}
            themeStyle={previewTheme}
            opacityPct={100}
            isMasked={previewMasked}
            snapshot={snapshot}
            accentColor={previewAccent}
            presets={selectedSpec.id === "quick_capture" ? previewPresets : undefined}
            onToggleMask={
              selectedSpec.supportsPrivacyToggle
                ? () => setPreviewMasked((prev) => !prev)
                : undefined
            }
          />
          <div className="border-t border-border-subtle pt-3">
            <WidgetAccentSelector
              value={previewAccent}
              onChange={setPreviewAccent}
              isDark={previewTheme === "obsidian_dark"}
              label="Acento del widget"
            />
          </div>
          {selectedSpec.id === "quick_capture" && (
            <div className="border-t border-border-subtle pt-3">
              <QuickCapturePresetsEditor
                presets={previewPresets}
                snapshot={snapshot}
                onChange={setPreviewPresets}
              />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
            <div className="flex flex-wrap gap-1.5">
              {selectedSpec.sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPreviewSize(s)}
                  aria-pressed={previewSize === s}
                  className={cn(
                    "min-h-[36px] px-2.5 rounded-lg border text-xs font-mono-tabular font-semibold",
                    previewSize === s
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border-subtle bg-card text-foreground",
                  )}
                >
                  {WIDGET_SIZE_DIMENSIONS[s].label}
                </button>
              ))}
            </div>
            <PinToHomeButton
              family={selectedSpec.id}
              presetConfig={previewPresetConfig}
              label="Fijar esta vista"
            />
          </div>
        </div>
      </section>

      {/* Catálogo completo de 8 familias */}
      <section className="space-y-3 border-t border-border-subtle pt-5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground font-mono-tabular">
            Catálogo completo (8 familias)
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Eye className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            Visibles por defecto
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {WIDGET_FAMILY_CATALOG.map((spec, idx) => (
            <div
              key={spec.id}
              className={cn(
                "rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors",
                idx === previewFamilyIdx
                  ? "border-primary bg-primary/5"
                  : "border-border-subtle bg-card",
              )}
            >
              <button
                type="button"
                onClick={() => handleSelectFamily(idx)}
                className="text-left space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">{spec.title}</span>
                  <span className="text-[11px] font-mono-tabular font-semibold text-primary">
                    {spec.code}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{spec.description}</p>
              </button>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                <span className="text-[11px] font-mono-tabular text-muted-foreground">
                  {spec.sizes.map((s) => WIDGET_SIZE_DIMENSIONS[s].label).join(" · ")}
                </span>
                <PinToHomeButton family={spec.id} label="Fijar" />
              </div>
            </div>
          ))}
        </div>
      </section>

      <WidgetInstanceEditorSheet
        config={editing}
        snapshot={snapshot}
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(null)}
        onSave={handleSaveInstance}
      />
    </div>
  );
}
