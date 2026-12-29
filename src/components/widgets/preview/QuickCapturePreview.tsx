import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Plus,
  type LucideIcon,
} from "lucide-react";
import type { QuickCapturePreset } from "@/lib/widgets";
import { DEFAULT_QUICK_CAPTURE_PRESETS } from "../widget-catalog";
import type { PreviewBodyProps, PreviewPalette } from "./preview-core";
import { compactMoney } from "./preview-core";
import { HDivider, PreviewSurface, VDivider } from "./PreviewSurface";
import { IconActionTile } from "./PreviewControls";

function presetAmountCents(preset: QuickCapturePreset): number {
  return Math.max(1, Math.round((preset.amount ?? 0) * 100));
}

function effectivePresets(presets?: QuickCapturePreset[]): QuickCapturePreset[] {
  const configured = presets?.filter((preset) => preset.label.trim().length > 0);
  return configured && configured.length > 0 ? configured : DEFAULT_QUICK_CAPTURE_PRESETS;
}

interface PresetVisuals {
  icon: LucideIcon;
  fg: string;
  bg: string;
}

function presetVisuals(type: QuickCapturePreset["type"], palette: PreviewPalette): PresetVisuals {
  if (type === "income") {
    return { icon: ArrowUpRight, fg: palette.income, bg: palette.incomeContainer };
  }
  if (type === "transfer") {
    return { icon: ArrowLeftRight, fg: palette.transfer, bg: palette.transferContainer };
  }
  return { icon: ArrowDownLeft, fg: palette.expense, bg: palette.expenseContainer };
}

function QuickPresetTile({
  preset,
  palette,
  horizontal,
  className,
}: {
  preset: QuickCapturePreset;
  palette: PreviewPalette;
  horizontal: boolean;
  className?: string;
}) {
  const visuals = presetVisuals(preset.type || "expense", palette);
  return (
    <IconActionTile
      label={preset.label}
      subtitle={compactMoney(presetAmountCents(preset), false)}
      icon={visuals.icon}
      fg={visuals.fg}
      bg={visuals.bg}
      horizontal={horizontal}
      className={className}
    />
  );
}

function QuickBento2Plus1({ palette }: { palette: PreviewPalette }) {
  return (
    <div className="flex flex-col w-full min-w-0">
      <div className="flex w-full gap-1.5 min-w-0">
        <IconActionTile
          label="Gasto"
          icon={ArrowDownLeft}
          fg={palette.expense}
          bg={palette.expenseContainer}
          className="flex-1"
        />
        <IconActionTile
          label="Ingreso"
          icon={ArrowUpRight}
          fg={palette.income}
          bg={palette.incomeContainer}
          className="flex-1"
        />
      </div>
      <IconActionTile
        label="Traspaso"
        subtitle="Entre cuentas"
        icon={ArrowLeftRight}
        fg={palette.transfer}
        bg={palette.transferContainer}
        horizontal
        className="mt-1.5 w-full"
      />
    </div>
  );
}

function QuickPresetList({
  presets,
  palette,
  horizontal,
  className,
}: {
  presets: QuickCapturePreset[];
  palette: PreviewPalette;
  horizontal: boolean;
  className: string;
}) {
  return (
    <div className={className}>
      {presets.map((preset) => (
        <QuickPresetTile
          key={preset.id}
          preset={preset}
          palette={palette}
          horizontal={horizontal}
          className="w-full"
        />
      ))}
    </div>
  );
}

function QuickActionsRow({ palette, labels }: { palette: PreviewPalette; labels: [string, string, string] }) {
  return (
    <div className="flex items-center gap-1.5 w-full h-full min-w-0">
      <IconActionTile
        label={labels[0]}
        icon={ArrowDownLeft}
        fg={palette.expense}
        bg={palette.expenseContainer}
        horizontal
        className="flex-1"
      />
      <IconActionTile
        label={labels[1]}
        icon={ArrowUpRight}
        fg={palette.income}
        bg={palette.incomeContainer}
        horizontal
        className="flex-1"
      />
      <IconActionTile
        label={labels[2]}
        icon={ArrowLeftRight}
        fg={palette.transfer}
        bg={palette.transferContainer}
        horizontal
        className="flex-1"
      />
    </div>
  );
}

function QuickCompactActions({ palette }: { palette: PreviewPalette }) {
  return (
    <div className="flex items-center gap-1 w-full h-full min-w-0">
      <IconActionTile
        label="Gasto"
        icon={ArrowDownLeft}
        fg={palette.expense}
        bg={palette.expenseContainer}
        compact
        className="flex-1 h-full"
      />
      <IconActionTile
        label="Ingreso"
        icon={ArrowUpRight}
        fg={palette.income}
        bg={palette.incomeContainer}
        compact
        className="flex-1 h-full"
      />
      <IconActionTile
        label="Trasp."
        icon={ArrowLeftRight}
        fg={palette.transfer}
        bg={palette.transferContainer}
        compact
        className="flex-1 h-full"
      />
    </div>
  );
}

function QuickCapture2x2({ palette }: PreviewBodyProps) {
  return (
    <PreviewSurface size="2x2" palette={palette}>
      <span className="text-[11px] font-bold leading-none" style={{ color: palette.onSurfaceMuted }}>
        Registro rápido
      </span>
      <div className="mt-1.5 flex-1 min-h-0">
        <QuickBento2Plus1 palette={palette} />
      </div>
    </PreviewSurface>
  );
}

function QuickCapture4x2({ palette, presets }: PreviewBodyProps) {
  const list = effectivePresets(presets).slice(0, 2);
  return (
    <PreviewSurface size="4x2" palette={palette}>
      <div className="flex items-center w-full h-full min-w-0">
        <div className="flex flex-col min-w-0 flex-1">
          <QuickBento2Plus1 palette={palette} />
        </div>
        <VDivider palette={palette} />
        <div className="flex flex-col min-w-0 flex-1">
          <span className="text-[11px] font-bold leading-none" style={{ color: palette.onSurfaceMuted }}>
            1-Toque
          </span>
          <QuickPresetList
            presets={list}
            palette={palette}
            horizontal
            className="mt-1.5 flex flex-col gap-1.5"
          />
        </div>
      </div>
    </PreviewSurface>
  );
}

function QuickCapture2x3({ palette, presets }: PreviewBodyProps) {
  const list = effectivePresets(presets).slice(0, 2);
  return (
    <PreviewSurface size="2x3" palette={palette}>
      <QuickBento2Plus1 palette={palette} />
      <div className="mt-2">
        <HDivider palette={palette} />
      </div>
      <QuickPresetList
        presets={list}
        palette={palette}
        horizontal
        className="mt-2 flex flex-col gap-1.5"
      />
    </PreviewSurface>
  );
}

function QuickCapture4x3({ palette, presets }: PreviewBodyProps) {
  const list = effectivePresets(presets).slice(0, 4);
  return (
    <PreviewSurface size="4x3" palette={palette}>
      <QuickActionsRow palette={palette} labels={["Gasto", "Ingreso", "Traspaso"]} />
      <div className="mt-2">
        <HDivider palette={palette} />
      </div>
      <QuickPresetList
        presets={list}
        palette={palette}
        horizontal={false}
        className="mt-2 grid grid-cols-2 gap-1.5"
      />
    </PreviewSurface>
  );
}

export function QuickCapturePreview(props: PreviewBodyProps) {
  const { size, palette } = props;
  if (size === "1x1") {
    return (
      <PreviewSurface size="1x1" palette={palette} backgroundColor={palette.primary} applyOpacity={false}>
        <div
          className="flex flex-col items-center justify-center h-full min-w-0"
          style={{ color: palette.onPrimary }}
        >
          <Plus className="size-[22px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="mt-0.5 text-[11px] font-bold leading-none">+ Nuevo</span>
        </div>
      </PreviewSurface>
    );
  }
  if (size === "2x1") {
    return (
      <PreviewSurface size="2x1" palette={palette}>
        <QuickCompactActions palette={palette} />
      </PreviewSurface>
    );
  }
  if (size === "4x1") {
    return (
      <PreviewSurface size="4x1" palette={palette}>
        <QuickActionsRow palette={palette} labels={["Gasto", "Ingreso", "Traspaso"]} />
      </PreviewSurface>
    );
  }
  if (size === "2x2") return <QuickCapture2x2 {...props} />;
  if (size === "4x2") return <QuickCapture4x2 {...props} />;
  if (size === "2x3") return <QuickCapture2x3 {...props} />;
  return <QuickCapture4x3 {...props} />;
}
