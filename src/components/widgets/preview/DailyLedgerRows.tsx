import { createElement } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import type { WidgetSnapshotRecentTx } from "@/lib/widgets";
import { compactMoney } from "./preview-core";
import type { PreviewPalette } from "./preview-core";

interface TxRowProps {
  tx: WidgetSnapshotRecentTx;
  masked: boolean;
  palette: PreviewPalette;
}

const TX_ICONS: Partial<Record<WidgetSnapshotRecentTx["type"], LucideIcon>> = {
  income: ArrowUpRight,
  transfer: ArrowLeftRight,
  expense: ArrowDownLeft,
  saving: ArrowDownLeft,
};

function txColors(
  type: WidgetSnapshotRecentTx["type"],
  palette: PreviewPalette,
): { fg: string; bg: string } {
  if (type === "income") return { fg: palette.income, bg: palette.incomeContainer };
  if (type === "transfer") return { fg: palette.transfer, bg: palette.transferContainer };
  return { fg: palette.expense, bg: palette.expenseContainer };
}

function txAmountText(tx: WidgetSnapshotRecentTx, masked: boolean): string {
  const magnitude = compactMoney(tx.amountCents, masked);
  if (tx.type === "income") return `+${magnitude}`;
  if (tx.type === "transfer") return magnitude;
  return `-${magnitude}`;
}

function txSubtitle(tx: WidgetSnapshotRecentTx): string {
  return tx.msiLabel
    ? `${tx.accountName} · ${tx.msiLabel}`
    : `${tx.accountName} · ${tx.category}`;
}

function msiBadgeLabel(label: string): string {
  return label.toLowerCase().includes("msi") ? label : `MSI ${label}`;
}

function TxIconBadge({
  tx,
  palette,
  sizeDp,
}: {
  tx: WidgetSnapshotRecentTx;
  palette: PreviewPalette;
  sizeDp: number;
}) {
  const { fg, bg } = txColors(tx.type, palette);
  const Icon = TX_ICONS[tx.type] ?? ArrowDownLeft;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[7px]"
      style={{ width: sizeDp, height: sizeDp, backgroundColor: bg, color: fg }}
    >
      {createElement(Icon, {
        style: { width: sizeDp - 8, height: sizeDp - 8 },
        strokeWidth: 1.75,
        "aria-hidden": true,
      })}
    </span>
  );
}

export function TxCompactRow({ tx, masked, palette }: TxRowProps) {
  return (
    <div className="flex items-center w-full min-w-0">
      <TxIconBadge tx={tx} palette={palette} sizeDp={20} />
      <div className="ml-1.5 flex flex-col flex-1 min-w-0">
        <span
          className="text-[10px] font-bold leading-tight truncate"
          style={{ color: palette.onSurface }}
        >
          {tx.concept}
        </span>
        <span
          className="text-[8px] leading-tight truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {txSubtitle(tx)}
        </span>
      </div>
      <span className="ml-1 text-[10px] font-bold shrink-0" style={{ color: palette.onSurface }}>
        {txAmountText(tx, masked)}
      </span>
    </div>
  );
}

export function TxListRow({ tx, masked, palette }: TxRowProps) {
  return (
    <div className="flex items-center w-full min-w-0">
      <TxIconBadge tx={tx} palette={palette} sizeDp={24} />
      <div className="ml-1.5 flex flex-col flex-1 min-w-0">
        <span
          className="text-[11px] font-bold leading-tight truncate"
          style={{ color: palette.onSurface }}
        >
          {tx.concept}
        </span>
        <span
          className="text-[9px] leading-tight truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {txSubtitle(tx)}
        </span>
      </div>
      <div className="ml-1.5 flex flex-col items-end shrink-0">
        <span className="text-[11px] font-bold leading-tight" style={{ color: palette.onSurface }}>
          {txAmountText(tx, masked)}
        </span>
        {tx.msiLabel ? (
          <span
            className="mt-0.5 rounded-[6px] px-[5px] py-[1px] text-[8px] font-bold leading-tight"
            style={{ color: palette.primary, backgroundColor: palette.primaryContainer }}
          >
            {msiBadgeLabel(tx.msiLabel)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
