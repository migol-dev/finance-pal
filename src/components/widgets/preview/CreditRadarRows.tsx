import { CreditCard } from "lucide-react";
import type { WidgetSnapshotCreditCard } from "@/lib/widgets";
import { compactMoney, pctInt } from "./preview-core";
import type { PreviewPalette } from "./preview-core";
import { cardTitle, dueText, usageTone } from "./preview-helpers";
import { ProgressBar } from "./PreviewSurface";

export function CreditMiniRow({
  item,
  palette,
  masked,
}: {
  item: WidgetSnapshotCreditCard;
  palette: PreviewPalette;
  masked: boolean;
}) {
  return (
    <div className="flex flex-col w-full min-w-0">
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[11px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {cardTitle(item)}
        </span>
        <span className="ml-1.5 text-[12px] font-bold shrink-0" style={{ color: palette.onSurface }}>
          {compactMoney(item.paymentToAvoidInterestCents, masked)}
        </span>
      </div>
      <div className="mt-0.5 flex items-center w-full min-w-0">
        <span
          className="text-[9px] flex-1 min-w-0 truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          Uso {pctInt(item.utilizationPct)}% · {item.activePlansCount} MSI
        </span>
        <span className="ml-1.5 text-[9px] shrink-0" style={{ color: palette.onSurfaceMuted }}>
          {dueText(item.daysUntilDue)}
        </span>
      </div>
      <div className="mt-1">
        <ProgressBar
          pct={item.utilizationPct}
          palette={palette}
          tone={usageTone(item.utilizationTone)}
          height={5}
        />
      </div>
    </div>
  );
}

export function CreditSecondaryRow({
  item,
  palette,
  masked,
}: {
  item: WidgetSnapshotCreditCard;
  palette: PreviewPalette;
  masked: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5 w-full min-w-0">
      <CreditCard
        className="size-3.5 shrink-0"
        style={{ color: palette.primary }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="flex flex-col flex-1 min-w-0">
        <div className="flex items-center w-full min-w-0">
          <span
            className="text-[11px] font-bold flex-1 min-w-0 truncate"
            style={{ color: palette.onSurface }}
          >
            {cardTitle(item)}
          </span>
          <span className="ml-1.5 text-[11px] font-bold shrink-0" style={{ color: palette.onSurface }}>
            {compactMoney(item.paymentToAvoidInterestCents, masked)}
          </span>
        </div>
        <div className="mt-0.5 flex items-center w-full min-w-0">
          <span
            className="text-[9px] flex-1 min-w-0 truncate"
            style={{ color: palette.onSurfaceMuted }}
          >
            Uso {pctInt(item.utilizationPct)}% · {item.activePlansCount} MSI
          </span>
          <span className="ml-1.5 text-[9px] shrink-0" style={{ color: palette.onSurfaceMuted }}>
            {dueText(item.daysUntilDue)}
          </span>
        </div>
      </div>
    </div>
  );
}
