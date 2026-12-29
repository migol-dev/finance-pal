import { CreditCard, Plus, Target, TrendingUp, Wallet } from "lucide-react";
import type { PreviewBodyProps, PreviewPalette } from "./preview-core";
import { compactMoney, money } from "./preview-core";
import {
  HDivider,
  HeaderRow,
  Pill,
  PreviewSurface,
  PrivacyButton,
  ProgressBar,
  VDivider,
} from "./PreviewSurface";
import { ActionButton, CompactIconButton, PillarInlineRow, PillarRow } from "./PreviewControls";

function Liquidity1x1({ snapshot, masked, palette }: PreviewBodyProps) {
  const heroText = money(snapshot.hero.availableMoneyCents, masked);
  return (
    <PreviewSurface size="1x1" palette={palette}>
      <div className="flex flex-col items-center justify-center h-full gap-0.5 min-w-0">
        <Wallet
          className="size-[18px] shrink-0"
          style={{ color: palette.primary }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span
          className="text-[13px] font-bold leading-none max-w-full truncate"
          style={{ color: palette.onSurface }}
        >
          {heroText}
        </span>
      </div>
    </PreviewSurface>
  );
}

function Liquidity2x1({ snapshot, masked, palette, showTrendBadges, onToggleMask }: PreviewBodyProps) {
  const hero = snapshot.hero;
  const heroText = money(hero.availableMoneyCents, masked);
  return (
    <PreviewSurface size="2x1" palette={palette}>
      <HeaderRow
        title="Disponible"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-0.5 flex items-center w-full min-w-0">
        <span
          className="text-[18px] font-bold leading-none flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {heroText}
        </span>
        {showTrendBadges ? (
          <Pill
            text={`${hero.trendPct}%`}
            palette={palette}
            tone={hero.trendDirection === "down" ? "danger" : "ok"}
            className="ml-1"
          />
        ) : null}
      </div>
    </PreviewSurface>
  );
}

function Liquidity4x1({
  snapshot,
  masked,
  palette,
  showQuickActions,
  showTrendBadges,
  onToggleMask,
}: PreviewBodyProps) {
  const hero = snapshot.hero;
  const heroText = money(hero.availableMoneyCents, masked);
  return (
    <PreviewSurface size="4x1" palette={palette}>
      <div className="flex items-center gap-2 w-full h-full min-w-0">
        <div className="flex flex-col min-w-0 flex-1">
          <span
            className="text-[10px] font-medium leading-none truncate"
            style={{ color: palette.onSurfaceMuted }}
          >
            Disponible para usar
          </span>
          <div className="mt-1 flex items-center w-full min-w-0">
            <span
              className="text-[20px] font-bold leading-none flex-1 min-w-0 truncate"
              style={{ color: palette.onSurface }}
            >
              {heroText}
            </span>
            {showTrendBadges ? (
              <Pill
                text={`${hero.trendPct}%`}
                palette={palette}
                tone={hero.trendDirection === "down" ? "danger" : "ok"}
                className="ml-1"
              />
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
          {showQuickActions ? (
            <CompactIconButton icon={Plus} fg={palette.onPrimary} bg={palette.primary} size={28} />
          ) : null}
        </div>
      </div>
    </PreviewSurface>
  );
}

function Liquidity2x2({
  snapshot,
  masked,
  palette,
  showTrendBadges,
  onToggleMask,
}: PreviewBodyProps) {
  const hero = snapshot.hero;
  return (
    <PreviewSurface size="2x2" palette={palette}>
      <HeaderRow
        title="Disponible"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-0.5 text-[22px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {money(hero.availableMoneyCents, masked)}
      </span>
      <div className="mt-1">
        {showTrendBadges ? (
          <Pill
            text={`${hero.trendPct}% este mes`}
            palette={palette}
            tone={hero.trendDirection === "down" ? "danger" : "ok"}
          />
        ) : null}
      </div>
      <div className="mt-auto">
        <HDivider palette={palette} />
        <span
          className="mt-1.5 block text-[10px] leading-none truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          Efec. {compactMoney(hero.cashCents, masked)} · Déb.{" "}
          {compactMoney(hero.debitBankCents, masked)}
        </span>
      </div>
    </PreviewSurface>
  );
}

type LiquidityRowsProps = Pick<PreviewBodyProps, "snapshot" | "masked" | "palette">;

function LiquidityPillarInlineRows({ snapshot, masked, palette }: LiquidityRowsProps) {
  const hero = snapshot.hero;
  return (
    <div className="mt-2 flex flex-col gap-[7px]">
      <PillarInlineRow
        label="Inversiones"
        value={compactMoney(hero.investmentsTotalCents, masked)}
        icon={TrendingUp}
        palette={palette}
      />
      <PillarInlineRow
        label="En metas"
        value={compactMoney(hero.goalsSavedCents, masked)}
        icon={Target}
        palette={palette}
      />
      <PillarInlineRow
        label="Corte TDC"
        value={compactMoney(hero.creditDueThisCycleCents, masked)}
        icon={CreditCard}
        palette={palette}
      />
    </div>
  );
}

function Liquidity2x3({
  snapshot,
  masked,
  palette,
  showQuickActions,
  onToggleMask,
}: PreviewBodyProps) {
  return (
    <PreviewSurface size="2x3" palette={palette}>
      <HeaderRow
        title="Disponible"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-1 text-[24px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {money(snapshot.hero.availableMoneyCents, masked)}
      </span>
      <div className="mt-1.5">
        <HDivider palette={palette} />
      </div>
      <LiquidityPillarInlineRows snapshot={snapshot} masked={masked} palette={palette} />
      {showQuickActions ? (
        <div className="mt-auto pt-2">
          <ActionButton text="+ Registrar" palette={palette} fullWidth />
        </div>
      ) : null}
    </PreviewSurface>
  );
}

function LiquidityPillarRows({ snapshot, masked, palette }: LiquidityRowsProps) {
  const hero = snapshot.hero;
  return (
    <div className="flex flex-col gap-2.5 min-w-0 flex-1">
      <PillarRow
        label="Inversiones"
        value={compactMoney(hero.investmentsTotalCents, masked)}
        icon={TrendingUp}
        palette={palette}
      />
      <PillarRow
        label="En metas"
        value={compactMoney(hero.goalsSavedCents, masked)}
        icon={Target}
        palette={palette}
      />
      <PillarRow
        label="Corte TDC"
        value={compactMoney(hero.creditDueThisCycleCents, masked)}
        icon={CreditCard}
        palette={palette}
      />
    </div>
  );
}

function NetDetailLabel({
  icon: Icon,
  label,
  palette,
}: {
  icon: typeof Wallet;
  label: string;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center gap-1 min-w-0">
      <Icon
        className="size-3 shrink-0"
        style={{ color: palette.onSurfaceMuted }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="text-[9px] font-medium truncate" style={{ color: palette.onSurfaceMuted }}>
        {label}
      </span>
    </div>
  );
}

function LiquidityNetDetails({
  hero,
  masked,
  palette,
}: {
  hero: PreviewBodyProps["snapshot"]["hero"];
  masked: boolean;
  palette: PreviewPalette;
}) {
  const net = hero.monthlyNetFlowCents;
  const netPct =
    hero.availableMoneyCents > 0 ? (Math.abs(net) / hero.availableMoneyCents) * 100 : 0;
  const netText = `${net >= 0 ? "+" : "-"}${compactMoney(Math.abs(net), masked)}`;
  return (
    <>
      <div className="mt-2">
        <HDivider palette={palette} />
      </div>
      <div className="mt-2 flex items-start gap-3 w-full min-w-0">
        <div className="flex-1 min-w-0">
          <NetDetailLabel icon={Wallet} label="Efectivo / Débito" palette={palette} />
          <span
            className="mt-0.5 block text-[12px] font-bold leading-none truncate"
            style={{ color: palette.onSurface }}
          >
            {compactMoney(hero.cashCents, masked)} · {compactMoney(hero.debitBankCents, masked)}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <NetDetailLabel icon={TrendingUp} label="Flujo neto mensual" palette={palette} />
          <span
            className="mt-0.5 block text-[12px] font-bold leading-none truncate"
            style={{ color: palette.onSurface }}
          >
            {netText}
          </span>
          <div className="mt-1">
            <ProgressBar pct={netPct} palette={palette} tone={net < 0 ? "danger" : "ok"} height={5} />
          </div>
        </div>
      </div>
    </>
  );
}

function LiquidityWide({
  snapshot,
  size,
  masked,
  palette,
  showQuickActions,
  showTrendBadges,
  onToggleMask,
}: PreviewBodyProps) {
  const hero = snapshot.hero;
  return (
    <PreviewSurface size={size} palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <div className="flex flex-col min-w-0 flex-1">
          <HeaderRow
            title="Disponible para usar"
            palette={palette}
            trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
          />
          <span
            className="mt-1 text-[24px] font-bold leading-none truncate"
            style={{ color: palette.onSurface }}
          >
            {money(hero.availableMoneyCents, masked)}
          </span>
          <div className="mt-1">
            {showTrendBadges ? (
              <Pill
                text={`${hero.trendPct}% este mes`}
                palette={palette}
                tone={hero.trendDirection === "down" ? "danger" : "ok"}
              />
            ) : null}
          </div>
          {showQuickActions ? (
            <div className="mt-2">
              <ActionButton text="+ Registrar" palette={palette} />
            </div>
          ) : null}
        </div>
        <VDivider palette={palette} />
        <LiquidityPillarRows snapshot={snapshot} masked={masked} palette={palette} />
      </div>
      {size === "4x3" ? (
        <LiquidityNetDetails hero={hero} masked={masked} palette={palette} />
      ) : null}
    </PreviewSurface>
  );
}

export function LiquidityPulsePreview(props: PreviewBodyProps) {
  switch (props.size) {
    case "1x1":
      return <Liquidity1x1 {...props} />;
    case "2x1":
      return <Liquidity2x1 {...props} />;
    case "4x1":
      return <Liquidity4x1 {...props} />;
    case "2x2":
      return <Liquidity2x2 {...props} />;
    case "2x3":
      return <Liquidity2x3 {...props} />;
    default:
      return <LiquidityWide {...props} />;
  }
}
