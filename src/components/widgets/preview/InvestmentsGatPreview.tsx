import { TrendingUp } from "lucide-react";
import type { WidgetSnapshotInvestment } from "@/lib/widgets";
import type { PreviewBodyProps } from "./preview-core";
import { compactMoney } from "./preview-core";
import {
  HDivider,
  HeaderRow,
  Pill,
  PreviewSurface,
  PrivacyButton,
  VDivider,
} from "./PreviewSurface";
import { ActionButton, EmptyState } from "./PreviewControls";
import { InvestmentCompactRow, InvestmentRow } from "./InvestmentsGatRows";
import { investmentLiquidityLabel } from "./preview-helpers";

interface InvestmentsSizeProps extends PreviewBodyProps {
  items: WidgetSnapshotInvestment[];
  primary: WidgetSnapshotInvestment;
  totalCents: number;
  monthlyTotalCents: number;
  suggestedItem?: WidgetSnapshotInvestment;
}

function Investment1x1({ primary, palette, masked }: InvestmentsSizeProps) {
  return (
    <PreviewSurface size="1x1" palette={palette}>
      <div className="flex flex-col items-center justify-center h-full min-w-0">
        <TrendingUp
          className="size-4 shrink-0"
          style={{ color: palette.primary }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span
          className="mt-0.5 text-[8px] font-bold leading-none max-w-full truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {primary.name}
        </span>
        <span
          className="text-[11px] font-bold leading-tight max-w-full truncate"
          style={{ color: palette.onSurface }}
        >
          {compactMoney(primary.balanceCents, masked)}
        </span>
      </div>
    </PreviewSurface>
  );
}

function Investment2x1({ primary, palette, masked, showTrendBadges }: InvestmentsSizeProps) {
  return (
    <PreviewSurface size="2x1" palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[10px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {primary.name}
        </span>
        <Pill text={`${primary.annualRatePct}%`} palette={palette} tone="ok" className="ml-1" />
      </div>
      <div className="mt-1 flex items-center w-full min-w-0">
        <span
          className="text-[16px] font-bold leading-none flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {compactMoney(primary.balanceCents, masked)}
        </span>
        {showTrendBadges ? (
          <span className="ml-1 text-[9px] font-bold shrink-0" style={{ color: palette.primary }}>
            +{compactMoney(primary.dailyYieldCents, masked)}/d
          </span>
        ) : null}
      </div>
    </PreviewSurface>
  );
}

function Investment4x1({
  palette,
  masked,
  totalCents,
  monthlyTotalCents,
  showTrendBadges,
  onToggleMask,
}: InvestmentsSizeProps) {
  return (
    <PreviewSurface size="4x1" palette={palette}>
      <div className="flex items-center gap-2 w-full h-full min-w-0">
        <div className="flex flex-col flex-1 min-w-0">
          <span
            className="text-[10px] font-medium leading-none truncate"
            style={{ color: palette.onSurfaceMuted }}
          >
            En inversiones
          </span>
          <span
            className="mt-1 text-[19px] font-bold leading-none truncate"
            style={{ color: palette.onSurface }}
          >
            {compactMoney(totalCents, masked)}
          </span>
        </div>
        {showTrendBadges ? (
          <Pill
            text={`+${compactMoney(monthlyTotalCents, masked)}/mes`}
            palette={palette}
            tone="ok"
          />
        ) : null}
        <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
      </div>
    </PreviewSurface>
  );
}

function Investment2x2({
  primary,
  palette,
  masked,
  showTrendBadges,
  onToggleMask,
}: InvestmentsSizeProps) {
  return (
    <PreviewSurface size="2x2" palette={palette}>
      <HeaderRow
        title={primary.name}
        palette={palette}
        trailing={<Pill text={`${primary.annualRatePct}% GAT`} palette={palette} tone="ok" />}
      />
      <span
        className="mt-1 text-[21px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {compactMoney(primary.balanceCents, masked)}
      </span>
      {showTrendBadges ? (
        <span
          className="mt-0.5 text-[10px] font-medium leading-none truncate"
          style={{ color: palette.primary }}
        >
          +{compactMoney(primary.dailyYieldCents, masked)}/día · +
          {compactMoney(primary.monthlyYieldCents, masked)}/mes
        </span>
      ) : null}
      <div className="mt-auto flex items-center w-full min-w-0">
        <span
          className="text-[10px] flex-1 min-w-0 truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {investmentLiquidityLabel(primary)}
        </span>
        <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
      </div>
    </PreviewSurface>
  );
}

function Investment2x3({
  items,
  palette,
  masked,
  totalCents,
  monthlyTotalCents,
  showTrendBadges,
  onToggleMask,
}: InvestmentsSizeProps) {
  return (
    <PreviewSurface size="2x3" palette={palette}>
      <HeaderRow
        title="Inversiones"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-1 flex items-center w-full min-w-0">
        <span
          className="text-[22px] font-bold leading-none flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {compactMoney(totalCents, masked)}
        </span>
        {showTrendBadges ? (
          <Pill
            text={`+${compactMoney(monthlyTotalCents, masked)}/mes`}
            palette={palette}
            tone="ok"
            className="ml-1"
          />
        ) : null}
      </div>
      <div className="mt-1.5">
        <HDivider palette={palette} />
      </div>
      <div className="mt-2 flex flex-col gap-2.5 min-w-0">
        {items.slice(0, 3).map((inv) => (
          <InvestmentRow
            key={inv.accountId}
            inv={inv}
            masked={masked}
            palette={palette}
            showDailyYield={false}
          />
        ))}
      </div>
    </PreviewSurface>
  );
}

function InvestmentWideLeft(props: InvestmentsSizeProps) {
  const {
    items,
    palette,
    masked,
    totalCents,
    monthlyTotalCents,
    suggestedItem,
    showQuickActions,
    showTrendBadges,
    onToggleMask,
  } = props;
  return (
    <div className="flex flex-col flex-1 min-w-0">
      <HeaderRow
        title={`En inversiones (${items.length})`}
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-1 text-[22px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {compactMoney(totalCents, masked)}
      </span>
      {showTrendBadges ? (
        <div className="mt-1">
          <Pill
            text={`+${compactMoney(monthlyTotalCents, masked)}/mes est.`}
            palette={palette}
            tone="ok"
          />
        </div>
      ) : null}
      {showQuickActions && suggestedItem ? (
        <div className="mt-1.5">
          <ActionButton
            text={`+ Abonar ${compactMoney(suggestedItem.suggestedYieldCents, masked)}`}
            palette={palette}
            fullWidth
          />
        </div>
      ) : null}
    </div>
  );
}

function InvestmentWide(props: InvestmentsSizeProps) {
  const { size, items, palette, masked } = props;
  return (
    <PreviewSurface size={size} palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <InvestmentWideLeft {...props} />
        <VDivider palette={palette} />
        <div className="flex flex-col gap-2 flex-1 min-w-0">
          {items.slice(0, 3).map((inv) => (
            <InvestmentCompactRow
              key={inv.accountId}
              inv={inv}
              masked={masked}
              palette={palette}
            />
          ))}
        </div>
      </div>
      {size === "4x3" ? (
        <>
          <div className="mt-2">
            <HDivider palette={palette} />
          </div>
          <div className="mt-2 flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto pr-0.5">
            {items.map((inv) => (
              <InvestmentRow
                key={inv.accountId}
                inv={inv}
                masked={masked}
                palette={palette}
                showDailyYield
              />
            ))}
          </div>
        </>
      ) : null}
    </PreviewSurface>
  );
}

export function InvestmentsGatPreview(props: PreviewBodyProps) {
  const { snapshot, size, palette } = props;
  const items = snapshot.investments;
  if (items.length === 0) {
    return (
      <EmptyState
        title="Inversiones & Cajitas"
        subtitle="Registra una inversión o CETES en /cuentas"
        palette={palette}
        size={size}
      />
    );
  }
  const targetId = props.targetAccountIds?.[0];
  const primary = items.find((item) => item.accountId === targetId) ?? items[0];
  const sizeProps: InvestmentsSizeProps = {
    ...props,
    items,
    primary,
    totalCents: snapshot.hero.investmentsTotalCents,
    monthlyTotalCents: items.reduce((sum, item) => sum + item.monthlyYieldCents, 0),
    suggestedItem: items.find((item) => item.suggestedYieldCents > 0),
  };
  switch (size) {
    case "1x1":
      return <Investment1x1 {...sizeProps} />;
    case "2x1":
      return <Investment2x1 {...sizeProps} />;
    case "4x1":
      return <Investment4x1 {...sizeProps} />;
    case "2x2":
      return <Investment2x2 {...sizeProps} />;
    case "2x3":
      return <Investment2x3 {...sizeProps} />;
    default:
      return <InvestmentWide {...sizeProps} />;
  }
}
