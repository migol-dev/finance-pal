import { Calendar, CreditCard } from "lucide-react";
import type { WidgetSnapshotCreditCard } from "@/lib/widgets";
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
import { ActionButton, EmptyState } from "./PreviewControls";
import { CreditMiniRow, CreditSecondaryRow } from "./CreditRadarRows";
import { cardTitle, dueText, dueTone, usageTone } from "./preview-helpers";

interface CreditSizeProps extends PreviewBodyProps {
  allCards: WidgetSnapshotCreditCard[];
  card: WidgetSnapshotCreditCard;
}

function Credit1x1({ card, palette, masked }: CreditSizeProps) {
  return (
    <PreviewSurface size="1x1" palette={palette}>
      <div className="flex flex-col items-center justify-center h-full min-w-0">
        <CreditCard
          className="size-4 shrink-0"
          style={{ color: palette.primary }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span
          className="mt-0.5 text-[8px] font-bold leading-none max-w-full truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {card.name}
        </span>
        <span
          className="text-[11px] font-bold leading-tight max-w-full truncate"
          style={{ color: palette.onSurface }}
        >
          {money(card.paymentToAvoidInterestCents, masked)}
        </span>
      </div>
    </PreviewSurface>
  );
}

function Credit2x1({ card, palette, masked }: CreditSizeProps) {
  return (
    <PreviewSurface size="2x1" palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[10px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {cardTitle(card)}
        </span>
        <Pill
          text={dueText(card.daysUntilDue)}
          palette={palette}
          tone={dueTone(card)}
          className="ml-1"
        />
      </div>
      <span
        className="mt-0.5 block text-[8px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        Pago sin intereses
      </span>
      <span
        className="mt-0.5 block text-[17px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {money(card.paymentToAvoidInterestCents, masked)}
      </span>
    </PreviewSurface>
  );
}

function Credit4x1({ card, palette, masked, onToggleMask }: CreditSizeProps) {
  return (
    <PreviewSurface size="4x1" palette={palette}>
      <div className="flex items-center gap-2 w-full h-full min-w-0">
        <div className="flex flex-col flex-1 min-w-0">
          <span
            className="text-[10px] font-bold leading-none truncate"
            style={{ color: palette.onSurfaceMuted }}
          >
            {cardTitle(card)}
          </span>
          <span
            className="mt-1 text-[19px] font-bold leading-none truncate"
            style={{ color: palette.onSurface }}
          >
            {money(card.paymentToAvoidInterestCents, masked)}
          </span>
        </div>
        <div className="flex flex-col flex-1 min-w-0">
          <span
            className="text-[9px] font-medium leading-none truncate"
            style={{ color: palette.onSurfaceMuted }}
          >
            Uso {pctInt(card.utilizationPct)}%
          </span>
          <div className="mt-1">
            <ProgressBar
              pct={card.utilizationPct}
              palette={palette}
              tone={usageTone(card.utilizationTone)}
              height={6}
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Pill text={dueText(card.daysUntilDue)} palette={palette} tone={dueTone(card)} />
          <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
        </div>
      </div>
    </PreviewSurface>
  );
}

function Credit2x2({ card, palette, masked, onToggleMask }: CreditSizeProps) {
  return (
    <PreviewSurface size="2x2" palette={palette}>
      <HeaderRow
        title={cardTitle(card)}
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-1 block text-[10px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        Pago sin intereses
      </span>
      <div className="mt-0.5 flex items-center w-full min-w-0">
        <span
          className="text-[21px] font-bold leading-none flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {money(card.paymentToAvoidInterestCents, masked)}
        </span>
        <Pill
          text={dueText(card.daysUntilDue)}
          palette={palette}
          tone={dueTone(card)}
          className="ml-1"
        />
      </div>
      <div className="mt-0.5 flex items-center w-full min-w-0">
        <span
          className="text-[10px] flex-1 min-w-0 truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {card.activePlansCount} MSI
        </span>
        <span className="text-[9px] shrink-0" style={{ color: palette.onSurfaceMuted }}>
          Uso {pctInt(card.utilizationPct)}%
        </span>
      </div>
      <div className="mt-1.5">
        <ProgressBar
          pct={card.utilizationPct}
          palette={palette}
          tone={usageTone(card.utilizationTone)}
          height={7}
        />
      </div>
    </PreviewSurface>
  );
}

function Credit2x3({ allCards, palette, masked, onToggleMask }: CreditSizeProps) {
  return (
    <PreviewSurface size="2x3" palette={palette}>
      <HeaderRow
        title="Mis Tarjetas"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-2 flex flex-col gap-2.5 min-w-0">
        {allCards.slice(0, 3).map((item) => (
          <CreditMiniRow key={item.accountId} item={item} palette={palette} masked={masked} />
        ))}
      </div>
    </PreviewSurface>
  );
}

function CreditWideLeft({ card, palette, masked, showQuickActions, onToggleMask }: CreditSizeProps) {
  return (
    <div className="flex flex-col flex-1 min-w-0">
      <HeaderRow
        title={cardTitle(card)}
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-1 text-[22px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {money(card.paymentToAvoidInterestCents, masked)}
      </span>
      <div className="mt-1">
        <Pill text={dueText(card.daysUntilDue)} palette={palette} tone={dueTone(card)} />
      </div>
      {showQuickActions ? (
        <div className="mt-2">
          <ActionButton
            text="Pagar tarjeta"
            icon={CreditCard}
            palette={palette}
            bgColor={palette.transferContainer}
            fgColor={palette.transfer}
            fullWidth
          />
        </div>
      ) : null}
    </div>
  );
}

function CreditWideRight({ card, palette, masked }: CreditSizeProps) {
  return (
    <div className="flex flex-col flex-1 min-w-0">
      <span
        className="text-[11px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        Uso {pctInt(card.utilizationPct)}%
      </span>
      <div className="mt-1">
        <ProgressBar
          pct={card.utilizationPct}
          palette={palette}
          tone={usageTone(card.utilizationTone)}
          height={6}
        />
      </div>
      <div className="mt-2.5 flex items-center gap-1 min-w-0">
        <Calendar
          className="size-[11px] shrink-0"
          style={{ color: palette.onSurfaceMuted }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span className="text-[9px] truncate" style={{ color: palette.onSurfaceMuted }}>
          Próximo corte
        </span>
      </div>
      <span
        className="mt-0.5 text-[13px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {compactMoney(card.nextStatementCents, masked)}
      </span>
      <span
        className="mt-1.5 block text-[9px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        MSI diferido: {compactMoney(card.deferredMsiCents, masked)}
      </span>
    </div>
  );
}

function CreditWide(props: CreditSizeProps) {
  const { size, card, allCards, palette, masked } = props;
  const secondary = allCards.filter((item) => item.accountId !== card.accountId).slice(0, 2);
  return (
    <PreviewSurface size={size} palette={palette} padding={size === "4x3" ? 10 : 12}>
      <div className="flex items-center w-full min-w-0">
        <CreditWideLeft {...props} />
        <VDivider palette={palette} />
        <CreditWideRight {...props} />
      </div>
      {size === "4x3" && secondary.length > 0 ? (
        <>
          <div className="mt-1.5">
            <HDivider palette={palette} />
          </div>
          <div className="mt-1.5 flex flex-col gap-1.5">
            {secondary.map((item) => (
              <CreditSecondaryRow
                key={item.accountId}
                item={item}
                palette={palette}
                masked={masked}
              />
            ))}
          </div>
        </>
      ) : null}
    </PreviewSurface>
  );
}

export function CreditRadarPreview(props: PreviewBodyProps) {
  const { snapshot, size, palette } = props;
  const allCards = snapshot.creditCards;
  if (allCards.length === 0) {
    return (
      <EmptyState
        title="Tarjetas de Crédito"
        subtitle="Agrega tu tarjeta en /cuentas para ver su corte"
        palette={palette}
        size={size}
      />
    );
  }
  const targetId = props.targetAccountIds?.[0];
  const card = allCards.find((item) => item.accountId === targetId) ?? allCards[0];
  const sizeProps: CreditSizeProps = { ...props, allCards, card };
  switch (size) {
    case "1x1":
      return <Credit1x1 {...sizeProps} />;
    case "2x1":
      return <Credit2x1 {...sizeProps} />;
    case "4x1":
      return <Credit4x1 {...sizeProps} />;
    case "2x2":
      return <Credit2x2 {...sizeProps} />;
    case "2x3":
      return <Credit2x3 {...sizeProps} />;
    default:
      return <CreditWide {...sizeProps} />;
  }
}
