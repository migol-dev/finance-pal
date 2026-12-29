import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WidgetPreviewSize } from "../widget-catalog";
import type { PreviewPalette } from "./preview-core";
import { PreviewSurface } from "./PreviewSurface";

export function ActionButton({
  text,
  icon: Icon,
  palette,
  filled = true,
  bgColor,
  fgColor,
  fullWidth = false,
}: {
  text: string;
  icon?: LucideIcon;
  palette: PreviewPalette;
  filled?: boolean;
  bgColor?: string;
  fgColor?: string;
  fullWidth?: boolean;
}) {
  const bg = bgColor ?? (filled ? palette.primary : palette.surfaceSubtle);
  const fg = fgColor ?? (filled ? palette.onPrimary : palette.onSurface);
  return (
    <div
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-[12px] px-2.5 py-2 text-[11px] font-bold leading-none select-none",
        fullWidth && "w-full",
      )}
      style={{ backgroundColor: bg, color: fg }}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" /> : null}
      <span className="truncate">{text}</span>
    </div>
  );
}

export function CompactIconButton({
  icon: Icon,
  fg,
  bg,
  size = 28,
}: {
  icon: LucideIcon;
  fg: string;
  bg: string;
  size?: number;
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[10px]"
      style={{ width: size, height: size, color: fg, backgroundColor: bg }}
    >
      <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

function HorizontalIconActionTile({
  label,
  subtitle,
  icon: Icon,
  fg,
  bg,
  compact,
  className,
}: {
  label: string;
  subtitle?: string;
  icon: LucideIcon;
  fg: string;
  bg: string;
  compact: boolean;
  className?: string;
}) {
  const iconSize = (compact ? 14 : 16) - 1;
  return (
    <div
      className={cn(
        "flex flex-row items-center justify-center min-w-0 max-w-full overflow-hidden",
        className,
      )}
      style={{
        backgroundColor: bg,
        color: fg,
        padding: `${compact ? 5 : 8}px ${compact ? 4 : 10}px`,
        borderRadius: compact ? 11 : 14,
      }}
    >
      <Icon
        className="shrink-0"
        style={{ width: iconSize, height: iconSize }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="ml-1.5 min-w-0 flex flex-col">
        <span
          className={cn(
            "font-bold leading-tight truncate",
            compact ? "text-[9px]" : "text-[11px]",
          )}
        >
          {label}
        </span>
        {subtitle ? (
          <span
            className={cn(
              "font-medium leading-tight truncate",
              compact ? "text-[8px]" : "text-[9px]",
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function VerticalIconActionTile({
  label,
  subtitle,
  icon: Icon,
  fg,
  bg,
  compact,
  className,
}: {
  label: string;
  subtitle?: string;
  icon: LucideIcon;
  fg: string;
  bg: string;
  compact: boolean;
  className?: string;
}) {
  const iconSize = compact ? 14 : 16;
  const labelSize = compact ? "text-[9px]" : "text-[11px]";
  const subtitleSize = compact ? "text-[8px]" : "text-[9px]";
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center min-w-0 max-w-full overflow-hidden",
        className,
      )}
      style={{
        backgroundColor: bg,
        color: fg,
        padding: `${compact ? 5 : 8}px ${compact ? 4 : 10}px`,
        borderRadius: compact ? 11 : 14,
      }}
    >
      <Icon
        className="shrink-0"
        style={{ width: iconSize, height: iconSize }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span
        className={cn(
          "font-bold leading-tight truncate max-w-full",
          compact ? "mt-0.5" : "mt-[3px]",
          labelSize,
        )}
      >
        {label}
      </span>
      {subtitle ? (
        <span className={cn("font-medium leading-tight truncate max-w-full mt-0.5", subtitleSize)}>
          {subtitle}
        </span>
      ) : null}
    </div>
  );
}

export function IconActionTile({
  label,
  subtitle,
  icon,
  fg,
  bg,
  horizontal = false,
  compact = false,
  className,
}: {
  label: string;
  subtitle?: string;
  icon: LucideIcon;
  fg: string;
  bg: string;
  horizontal?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const shared = { label, subtitle, icon, fg, bg, compact, className };
  return horizontal ? (
    <HorizontalIconActionTile {...shared} />
  ) : (
    <VerticalIconActionTile {...shared} />
  );
}

export function EmptyState({
  title,
  subtitle,
  palette,
  size,
}: {
  title: string;
  subtitle: string;
  palette: PreviewPalette;
  size: WidgetPreviewSize;
}) {
  return (
    <PreviewSurface size={size} palette={palette} padding={14}>
      <div className="flex flex-col justify-center h-full min-w-0">
        <span className="text-[13px] font-bold truncate" style={{ color: palette.onSurface }}>
          {title}
        </span>
        <span
          className="mt-1 text-[11px] leading-snug line-clamp-2"
          style={{ color: palette.onSurfaceMuted }}
        >
          {subtitle}
        </span>
      </div>
    </PreviewSurface>
  );
}

export function PillarRow({
  label,
  value,
  icon: Icon,
  palette,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center gap-1.5 w-full min-w-0">
      <Icon
        className="size-[13px] shrink-0"
        style={{ color: palette.onSurfaceMuted }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-[9px] leading-tight truncate" style={{ color: palette.onSurfaceMuted }}>
          {label}
        </span>
        <span className="text-[12px] font-bold leading-tight truncate" style={{ color: palette.onSurface }}>
          {value}
        </span>
      </div>
    </div>
  );
}

export function PillarInlineRow({
  label,
  value,
  icon: Icon,
  palette,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center gap-1.5 w-full min-w-0">
      <Icon
        className="size-[13px] shrink-0"
        style={{ color: palette.onSurfaceMuted }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span
        className="text-[10px] flex-1 min-w-0 truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        {label}
      </span>
      <span className="ml-1 text-[12px] font-bold shrink-0" style={{ color: palette.onSurface }}>
        {value}
      </span>
    </div>
  );
}
