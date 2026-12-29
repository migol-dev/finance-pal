import type { ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WidgetPreviewSize } from "../widget-catalog";
import { statusColors, withAlpha, type PreviewPalette } from "./preview-core";

const SIZE_BOX: Record<WidgetPreviewSize, string> = {
  "1x1": "w-[104px] h-[104px]",
  "2x1": "w-[220px] h-[88px]",
  "4x1": "w-full max-w-[380px] h-[88px]",
  "2x2": "w-[220px] h-[176px]",
  "4x2": "w-full max-w-[380px] h-[176px]",
  "2x3": "w-[220px] h-[256px]",
  "4x3": "w-full max-w-[380px] h-[256px]",
};

function surfacePadding(size: WidgetPreviewSize): number {
  if (size === "1x1" || size === "2x1") return 8;
  if (size === "4x1") return 10;
  return 12;
}

export function PreviewSurface({
  size,
  palette,
  padding,
  backgroundColor,
  applyOpacity = true,
  children,
}: {
  size: WidgetPreviewSize;
  palette: PreviewPalette;
  padding?: number;
  backgroundColor?: string;
  applyOpacity?: boolean;
  children: ReactNode;
}) {
  const bg = backgroundColor ?? palette.surface;
  return (
    <div
      className={cn(
        "rounded-[24px] border flex flex-col overflow-hidden transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        SIZE_BOX[size],
      )}
      style={{
        backgroundColor: applyOpacity ? withAlpha(bg, palette.surfaceOpacity) : bg,
        borderColor: palette.hairline,
      }}
    >
      <div
        className="flex flex-col flex-1 min-h-0 min-w-0"
        style={{ padding: padding ?? surfacePadding(size) }}
      >
        {children}
      </div>
    </div>
  );
}

export function PrivacyButton({
  masked,
  palette,
  onToggleMask,
}: {
  masked: boolean;
  palette: PreviewPalette;
  onToggleMask?: () => void;
}) {
  if (!onToggleMask) return null;
  const label = masked ? "Mostrar cifras en vista previa" : "Ocultar cifras en vista previa";
  return (
    <button
      type="button"
      onClick={onToggleMask}
      aria-label={label}
      title={label}
      className="size-7 shrink-0 rounded-lg border border-border-subtle bg-surface-subtle inline-flex items-center justify-center transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      style={{
        backgroundColor: palette.surfaceSubtle,
        borderColor: palette.hairline,
        color: palette.onSurfaceMuted,
      }}
    >
      {masked ? (
        <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}

export function Pill({
  text,
  palette,
  tone = "ok",
  className,
}: {
  text: string;
  palette: PreviewPalette;
  tone?: string;
  className?: string;
}) {
  const { fg, bg } = statusColors(palette, tone);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-[3px] text-[10px] font-bold leading-none whitespace-nowrap",
        className,
      )}
      style={{ color: fg, backgroundColor: bg }}
    >
      {text}
    </span>
  );
}

export function ProgressBar({
  pct,
  palette,
  tone = "ok",
  height = 6,
}: {
  pct: number;
  palette: PreviewPalette;
  tone?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const { fg } = statusColors(palette, tone);
  return (
    <div
      className="w-full rounded-full overflow-hidden shrink-0"
      style={{ height, backgroundColor: palette.surfaceSubtle }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
        style={{ width: `${clamped}%`, backgroundColor: fg }}
      />
    </div>
  );
}

export function HDivider({ palette, className }: { palette: PreviewPalette; className?: string }) {
  return (
    <div
      className={cn("w-full h-px shrink-0", className)}
      style={{ backgroundColor: palette.hairline }}
    />
  );
}

export function VDivider({ palette }: { palette: PreviewPalette }) {
  return (
    <div
      className="w-px shrink-0 self-stretch my-1 mx-2.5"
      style={{ backgroundColor: palette.hairline }}
    />
  );
}

export function HeaderRow({
  title,
  palette,
  trailing,
  className,
}: {
  title: string;
  palette: PreviewPalette;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1.5 w-full min-w-0 shrink-0", className)}>
      <span
        className="text-[11px] font-bold leading-none truncate flex-1 min-w-0"
        style={{ color: palette.onSurfaceMuted }}
      >
        {title}
      </span>
      {trailing}
    </div>
  );
}
