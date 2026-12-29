import { Plus, Receipt } from "lucide-react";
import type { WidgetSnapshotRecentTx } from "@/lib/widgets";
import type { PreviewBodyProps } from "./preview-core";
import { compactMoney, money, pctInt } from "./preview-core";
import {
  HDivider,
  HeaderRow,
  Pill,
  PreviewSurface,
  PrivacyButton,
  ProgressBar,
  VDivider,
} from "./PreviewSurface";
import { ActionButton, CompactIconButton } from "./PreviewControls";
import { TxCompactRow, TxListRow } from "./DailyLedgerRows";

interface DailySizeProps extends PreviewBodyProps {
  recent: WidgetSnapshotRecentTx[];
  allowance: number;
  pct: number;
  tone: string;
}

function Daily1x1({ snapshot, palette, masked }: DailySizeProps) {
  return (
    <PreviewSurface size="1x1" palette={palette}>
      <div className="flex flex-col items-center justify-center h-full min-w-0">
        <Receipt
          className="size-4 shrink-0"
          style={{ color: palette.primary }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span
          className="mt-0.5 text-[8px] font-bold leading-none"
          style={{ color: palette.onSurfaceMuted }}
        >
          Hoy
        </span>
        <span
          className="text-[11px] font-bold leading-tight max-w-full truncate"
          style={{ color: palette.onSurface }}
        >
          {compactMoney(snapshot.dailyPulse.spentTodayCents, masked)}
        </span>
      </div>
    </PreviewSurface>
  );
}

function Daily2x1({ snapshot, palette, masked, allowance, pct, tone }: DailySizeProps) {
  return (
    <PreviewSurface size="2x1" palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[9px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          Gastado hoy
        </span>
        {allowance > 0 ? (
          <span className="text-[9px] font-bold shrink-0" style={{ color: palette.onSurfaceMuted }}>
            {pctInt(pct)}%
          </span>
        ) : null}
      </div>
      <span
        className="mt-0.5 text-[18px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {money(snapshot.dailyPulse.spentTodayCents, masked)}
      </span>
      <div className="mt-1">
        <ProgressBar pct={pct} palette={palette} tone={tone} height={5} />
      </div>
    </PreviewSurface>
  );
}

function Daily4x1({
  snapshot,
  palette,
  masked,
  pct,
  tone,
  showQuickActions,
  onToggleMask,
}: DailySizeProps) {
  return (
    <PreviewSurface size="4x1" palette={palette}>
      <div className="flex items-center gap-2 w-full h-full min-w-0">
        <div className="flex flex-col flex-1 min-w-0">
          <span
            className="text-[10px] font-medium leading-none truncate"
            style={{ color: palette.onSurfaceMuted }}
          >
            Gastado hoy
          </span>
          <span
            className="mt-1 text-[19px] font-bold leading-none truncate"
            style={{ color: palette.onSurface }}
          >
            {money(snapshot.dailyPulse.spentTodayCents, masked)}
          </span>
          <div className="mt-1">
            <ProgressBar pct={pct} palette={palette} tone={tone} height={5} />
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
          {showQuickActions ? (
            <CompactIconButton icon={Plus} fg={palette.onPrimary} bg={palette.primary} size={30} />
          ) : null}
        </div>
      </div>
    </PreviewSurface>
  );
}

function Daily2x2({
  snapshot,
  palette,
  masked,
  allowance,
  pct,
  tone,
  showTrendBadges,
  onToggleMask,
}: DailySizeProps) {
  return (
    <PreviewSurface size="2x2" palette={palette}>
      <HeaderRow
        title="Gastado hoy"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-1 text-[22px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {money(snapshot.dailyPulse.spentTodayCents, masked)}
      </span>
      {allowance > 0 ? (
        <>
          <span
            className="mt-0.5 text-[10px] leading-none truncate"
            style={{ color: palette.onSurfaceMuted }}
          >
            Margen diario: {compactMoney(allowance, masked)}
          </span>
          {showTrendBadges ? (
            <div className="mt-1">
              <Pill text={`${pctInt(pct)}%`} palette={palette} tone={tone} />
            </div>
          ) : null}
        </>
      ) : null}
      <div className="mt-1.5">
        <ProgressBar pct={pct} palette={palette} tone={tone} height={7} />
      </div>
    </PreviewSurface>
  );
}

function Daily2x3({ snapshot, recent, palette, masked, onToggleMask }: DailySizeProps) {
  return (
    <PreviewSurface size="2x3" palette={palette}>
      <HeaderRow
        title="Actividad"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-0.5 text-[18px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        Hoy {compactMoney(snapshot.dailyPulse.spentTodayCents, masked)}
      </span>
      <div className="mt-1">
        <HDivider palette={palette} />
      </div>
      <div className="mt-1.5 flex flex-col gap-1.5 min-w-0">
        {recent.slice(0, 4).map((tx) => (
          <TxCompactRow key={tx.id} tx={tx} masked={masked} palette={palette} />
        ))}
      </div>
    </PreviewSurface>
  );
}

function Daily4x2Left({
  snapshot,
  palette,
  masked,
  allowance,
  pct,
  tone,
  showQuickActions,
}: DailySizeProps) {
  return (
    <div className="flex flex-col flex-1 min-w-0">
      <span
        className="text-[10px] font-medium leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        Gastado hoy
      </span>
      <span
        className="mt-0.5 text-[20px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {money(snapshot.dailyPulse.spentTodayCents, masked)}
      </span>
      <div className="mt-1">
        <ProgressBar pct={pct} palette={palette} tone={tone} height={6} />
      </div>
      <span
        className="mt-0.5 text-[9px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        Margen {compactMoney(allowance, masked)}
      </span>
      {showQuickActions ? (
        <div className="mt-1.5">
          <ActionButton text="+ Nuevo" palette={palette} fullWidth />
        </div>
      ) : null}
    </div>
  );
}

function Daily4x2(props: DailySizeProps) {
  const { recent, palette, masked, onToggleMask } = props;
  const list = recent.slice(0, 3);
  return (
    <PreviewSurface size="4x2" palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <Daily4x2Left {...props} />
        <VDivider palette={palette} />
        <div className="flex flex-col flex-1 min-w-0">
          <HeaderRow
            title="Recientes"
            palette={palette}
            trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
          />
          <div className="mt-1 flex flex-col gap-1.5 min-w-0">
            {list.length === 0 ? (
              <span className="text-[9px] leading-none" style={{ color: palette.onSurfaceMuted }}>
                Sin movimientos
              </span>
            ) : (
              list.map((tx) => (
                <TxCompactRow key={tx.id} tx={tx} masked={masked} palette={palette} />
              ))
            )}
          </div>
        </div>
      </div>
    </PreviewSurface>
  );
}

function Daily4x3({
  snapshot,
  recent,
  palette,
  masked,
  allowance,
  pct,
  tone,
  showQuickActions,
  showTrendBadges,
  onToggleMask,
}: DailySizeProps) {
  const spentCompact = compactMoney(snapshot.dailyPulse.spentTodayCents, masked);
  const marginCompact = compactMoney(allowance, masked);
  return (
    <PreviewSurface size="4x3" palette={palette}>
      <HeaderRow
        title="Pulso Diario"
        palette={palette}
        trailing={
          <div className="flex items-center gap-1.5">
            <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
            {showQuickActions ? (
              <CompactIconButton
                icon={Plus}
                fg={palette.onPrimary}
                bg={palette.primary}
                size={28}
              />
            ) : null}
          </div>
        }
      />
      <div className="mt-1.5 flex items-center w-full min-w-0">
        <span
          className="text-[12px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          Hoy {spentCompact} / {marginCompact}
        </span>
        {showTrendBadges && allowance > 0 ? (
          <Pill text={`${pctInt(pct)}%`} palette={palette} tone={tone} className="ml-1" />
        ) : null}
      </div>
      <div className="mt-1">
        <ProgressBar pct={pct} palette={palette} tone={tone} height={7} />
      </div>
      <div className="mt-2">
        <HDivider palette={palette} />
      </div>
      <div className="mt-2 flex flex-col gap-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
        {recent.slice(0, 10).map((tx) => (
          <TxListRow key={tx.id} tx={tx} masked={masked} palette={palette} />
        ))}
      </div>
    </PreviewSurface>
  );
}

export function DailyLedgerPreview(props: PreviewBodyProps) {
  const pulse = props.snapshot.dailyPulse;
  const allowance = pulse.safeDailyAllowanceCents;
  const pct = allowance > 0 ? (pulse.spentTodayCents / allowance) * 100 : 0;
  const tone =
    allowance > 0 && pct >= 100 ? "danger" : allowance > 0 && pct >= 80 ? "warning" : "ok";
  const sizeProps: DailySizeProps = {
    ...props,
    recent: pulse.recentTransactions,
    allowance,
    pct,
    tone,
  };
  switch (props.size) {
    case "1x1":
      return <Daily1x1 {...sizeProps} />;
    case "2x1":
      return <Daily2x1 {...sizeProps} />;
    case "4x1":
      return <Daily4x1 {...sizeProps} />;
    case "2x2":
      return <Daily2x2 {...sizeProps} />;
    case "2x3":
      return <Daily2x3 {...sizeProps} />;
    case "4x2":
      return <Daily4x2 {...sizeProps} />;
    default:
      return <Daily4x3 {...sizeProps} />;
  }
}
