import { PieChart } from "lucide-react";
import type { WidgetSnapshotBudget } from "@/lib/widgets";
import type { PreviewBodyProps, PreviewPalette } from "./preview-core";
import { compactMoney, pctInt, statusColors } from "./preview-core";
import {
  HeaderRow,
  Pill,
  PreviewSurface,
  PrivacyButton,
  ProgressBar,
} from "./PreviewSurface";
import { EmptyState } from "./PreviewControls";

interface BudgetsSizeProps extends PreviewBodyProps {
  items: WidgetSnapshotBudget[];
}

function budgetStatusText(status: string, pct: number): string {
  if (status === "exceeded") return `Excedido ${pct}%`;
  if (status === "warning") return `Cerca ${pct}%`;
  return `En orden ${pct}%`;
}

function Budget1x1({ items, palette }: BudgetsSizeProps) {
  const top = items[0];
  return (
    <PreviewSurface size="1x1" palette={palette}>
      <div className="flex flex-col items-center justify-center h-full min-w-0">
        <PieChart
          className="size-4 shrink-0"
          style={{ color: palette.primary }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span
          className="mt-0.5 text-[8px] font-bold leading-none max-w-full truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {top.category}
        </span>
        <span className="text-[13px] font-bold leading-tight" style={{ color: palette.onSurface }}>
          {pctInt(top.pct)}%
        </span>
      </div>
    </PreviewSurface>
  );
}

function Budget2x1({ items, palette, masked }: BudgetsSizeProps) {
  const top = items[0];
  return (
    <PreviewSurface size="2x1" palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[11px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {top.category}
        </span>
        <span className="ml-1 text-[11px] font-bold shrink-0" style={{ color: palette.primary }}>
          {pctInt(top.pct)}%
        </span>
      </div>
      <div className="mt-1">
        <ProgressBar pct={top.pct} palette={palette} tone={top.status} height={6} />
      </div>
      <span
        className="mt-1 block text-[9px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        Restan {compactMoney(Math.max(0, top.remainingCents), masked)}
      </span>
    </PreviewSurface>
  );
}

function Budget4x1({ items, palette, masked }: BudgetsSizeProps) {
  const top = items[0];
  return (
    <PreviewSurface size="4x1" palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[12px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {top.category}
        </span>
        <Pill
          text={budgetStatusText(top.status, pctInt(top.pct))}
          palette={palette}
          tone={top.status}
          className="ml-1.5"
        />
      </div>
      <span
        className="mt-0.5 block text-[10px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        {compactMoney(top.spentCents, masked)} de {compactMoney(top.limitCents, masked)}
      </span>
      <div className="mt-1">
        <ProgressBar pct={top.pct} palette={palette} tone={top.status} height={6} />
      </div>
    </PreviewSurface>
  );
}

function Budget2x2({ items, palette, masked, onToggleMask }: BudgetsSizeProps) {
  const top = items[0];
  return (
    <PreviewSurface size="2x2" palette={palette}>
      <HeaderRow
        title="Presupuestos"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-0.5 flex items-center min-w-0">
        <PieChart
          className="size-[13px] shrink-0"
          style={{ color: palette.primary }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span
          className="ml-1 text-[14px] font-bold truncate"
          style={{ color: palette.onSurface }}
        >
          {top.category}
        </span>
      </div>
      <span
        className="mt-0.5 text-[21px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {compactMoney(Math.max(0, top.remainingCents), masked)}
      </span>
      <span className="text-[10px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
        disponibles este mes
      </span>
      <div className="mt-1">
        <Pill
          text={budgetStatusText(top.status, pctInt(top.pct))}
          palette={palette}
          tone={top.status}
        />
      </div>
      <div className="mt-1.5">
        <ProgressBar pct={top.pct} palette={palette} tone={top.status} height={7} />
      </div>
    </PreviewSurface>
  );
}

function BudgetCompactRow({
  item,
  palette,
  masked,
  compact,
}: {
  item: WidgetSnapshotBudget;
  palette: PreviewPalette;
  masked: boolean;
  compact: boolean;
}) {
  const statusColor = statusColors(palette, item.status).fg;
  return (
    <div className="flex flex-col w-full min-w-0">
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[11px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {item.category}
        </span>
        <span className="ml-1.5 text-[9px] font-bold shrink-0" style={{ color: statusColor }}>
          {budgetStatusText(item.status, pctInt(item.pct))}
        </span>
      </div>
      <div className={compact ? "mt-0.5" : "mt-1"}>
        <ProgressBar
          pct={item.pct}
          palette={palette}
          tone={item.status}
          height={compact ? 5 : 6}
        />
      </div>
      <span
        className={
          compact
            ? "mt-0.5 block text-[8px] leading-none truncate"
            : "mt-0.5 block text-[9px] leading-none truncate"
        }
        style={{ color: palette.onSurfaceMuted }}
      >
        {compactMoney(item.spentCents, masked)} de {compactMoney(item.limitCents, masked)}
      </span>
    </div>
  );
}

function Budget4x2({ items, palette, masked, onToggleMask }: BudgetsSizeProps) {
  return (
    <PreviewSurface size="4x2" palette={palette}>
      <HeaderRow
        title="Presupuestos del mes"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-1.5 flex flex-col gap-2 min-w-0">
        {items.slice(0, 2).map((item) => (
          <BudgetCompactRow key={item.id} item={item} palette={palette} masked={masked} compact={false} />
        ))}
      </div>
      {items.length > 2 ? (
        <span
          className="mt-auto block text-[9px] font-medium leading-none truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          +{items.length - 2} categorías más
        </span>
      ) : null}
    </PreviewSurface>
  );
}

function Budget2x3({ items, palette, masked, onToggleMask }: BudgetsSizeProps) {
  return (
    <PreviewSurface size="2x3" palette={palette}>
      <HeaderRow
        title="Presupuestos"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-1.5 flex flex-col gap-2 min-w-0">
        {items.slice(0, 3).map((item) => (
          <BudgetCompactRow key={item.id} item={item} palette={palette} masked={masked} compact />
        ))}
      </div>
    </PreviewSurface>
  );
}

function BudgetPillRow({
  item,
  palette,
  masked,
}: {
  item: WidgetSnapshotBudget;
  palette: PreviewPalette;
  masked: boolean;
}) {
  return (
    <div className="flex flex-col w-full min-w-0">
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[12px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {item.category}
        </span>
        <Pill
          text={budgetStatusText(item.status, pctInt(item.pct))}
          palette={palette}
          tone={item.status}
          className="ml-1.5"
        />
      </div>
      <div className="mt-1">
        <ProgressBar pct={item.pct} palette={palette} tone={item.status} height={6} />
      </div>
      <span
        className="mt-0.5 block text-[9px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        {compactMoney(item.spentCents, masked)} de {compactMoney(item.limitCents, masked)}
      </span>
    </div>
  );
}

function Budget4x3({ items, palette, masked, onToggleMask }: BudgetsSizeProps) {
  return (
    <PreviewSurface size="4x3" palette={palette}>
      <HeaderRow
        title="Radar de Presupuestos"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-2 flex flex-col gap-2.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
        {items.map((item) => (
          <BudgetPillRow key={item.id} item={item} palette={palette} masked={masked} />
        ))}
      </div>
    </PreviewSurface>
  );
}

export function BudgetsRadarPreview(props: PreviewBodyProps) {
  const { snapshot, size, palette } = props;
  const all = snapshot.budgets;
  if (all.length === 0) {
    return (
      <EmptyState
        title="Presupuestos"
        subtitle="Define topes mensuales en /presupuestos"
        palette={palette}
        size={size}
      />
    );
  }
  const configured = props.targetBudgetCategories;
  const filtered =
    configured && configured.length > 0
      ? all.filter((item) => configured.includes(item.category))
      : all;
  const items = filtered.length > 0 ? filtered : all;
  const sizeProps: BudgetsSizeProps = { ...props, items };
  switch (size) {
    case "1x1":
      return <Budget1x1 {...sizeProps} />;
    case "2x1":
      return <Budget2x1 {...sizeProps} />;
    case "4x1":
      return <Budget4x1 {...sizeProps} />;
    case "2x2":
      return <Budget2x2 {...sizeProps} />;
    case "4x2":
      return <Budget4x2 {...sizeProps} />;
    case "2x3":
      return <Budget2x3 {...sizeProps} />;
    default:
      return <Budget4x3 {...sizeProps} />;
  }
}
