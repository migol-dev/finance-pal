import { Calendar, Check } from "lucide-react";
import type { WidgetSnapshotUpcomingBill } from "@/lib/widgets";
import type { PreviewBodyProps } from "./preview-core";
import { compactMoney } from "./preview-core";
import {
  HeaderRow,
  Pill,
  PreviewSurface,
  PrivacyButton,
} from "./PreviewSurface";
import { ActionButton, CompactIconButton, EmptyState } from "./PreviewControls";

interface BillsSizeProps extends PreviewBodyProps {
  bills: WidgetSnapshotUpcomingBill[];
  first: WidgetSnapshotUpcomingBill;
  firstCanMark: boolean;
}

function billDaysLabel(days: number): string {
  if (days < 0) return "Vencido";
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  return `En ${days}d`;
}

function billDaysTone(days: number): string {
  if (days < 0) return "danger";
  if (days <= 2) return "warning";
  return "ok";
}

function fixedParts(bill: WidgetSnapshotUpcomingBill): { fixedId: string; dueISO: string } | null {
  if (bill.kind !== "fixed_item") return null;
  const parts = bill.id.split(":");
  if (parts.length < 3) return null;
  return { fixedId: parts[1], dueISO: parts[2] };
}

function BillLooseRow({
  bill,
  masked,
  palette,
  showCheck,
}: {
  bill: WidgetSnapshotUpcomingBill;
  masked: boolean;
  palette: PreviewBodyProps["palette"];
  showCheck: boolean;
}) {
  const canMarkPaid = Boolean(fixedParts(bill));
  return (
    <div
      className="flex items-center w-full min-w-0 rounded-[12px] px-2 py-1.5"
      style={{ backgroundColor: palette.surfaceSubtle }}
    >
      <div className="flex flex-col flex-1 min-w-0">
        <span
          className="text-[11px] font-bold leading-tight truncate"
          style={{ color: palette.onSurface }}
        >
          {bill.title}
        </span>
        <span
          className="text-[9px] leading-tight truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {billDaysLabel(bill.daysUntil)} · {bill.subtitle}
        </span>
      </div>
      <span className="ml-1.5 text-[12px] font-bold shrink-0" style={{ color: palette.onSurface }}>
        {compactMoney(bill.amountCents, masked)}
      </span>
      {canMarkPaid && showCheck ? (
        <span className="ml-1.5">
          <CompactIconButton
            icon={Check}
            fg={palette.primary}
            bg={palette.primaryContainer}
            size={28}
          />
        </span>
      ) : null}
    </div>
  );
}

function Bill1x1({ first, palette, masked }: BillsSizeProps) {
  return (
    <PreviewSurface size="1x1" palette={palette}>
      <div className="flex flex-col items-center justify-center h-full min-w-0">
        <Calendar
          className="size-4 shrink-0"
          style={{ color: palette.primary }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span
          className="mt-0.5 text-[9px] font-bold leading-none"
          style={{ color: palette.onSurfaceMuted }}
        >
          {billDaysLabel(first.daysUntil)}
        </span>
        <span
          className="text-[12px] font-bold leading-tight max-w-full truncate"
          style={{ color: palette.onSurface }}
        >
          {compactMoney(first.amountCents, masked)}
        </span>
      </div>
    </PreviewSurface>
  );
}

function Bill2x1({ first, palette, masked }: BillsSizeProps) {
  return (
    <PreviewSurface size="2x1" palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[9px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          Próximo
        </span>
        <Pill
          text={billDaysLabel(first.daysUntil)}
          palette={palette}
          tone={billDaysTone(first.daysUntil)}
        />
      </div>
      <div className="mt-1 flex items-center w-full min-w-0">
        <span
          className="text-[11px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {first.title}
        </span>
        <span className="ml-1 text-[14px] font-bold shrink-0" style={{ color: palette.primary }}>
          {compactMoney(first.amountCents, masked)}
        </span>
      </div>
    </PreviewSurface>
  );
}

function Bill4x1({ first, firstCanMark, palette, masked, showQuickActions }: BillsSizeProps) {
  return (
    <PreviewSurface size="4x1" palette={palette}>
      <div className="flex items-center gap-2 w-full h-full min-w-0">
        <div className="flex flex-col flex-1 min-w-0">
          <span
            className="text-[12px] font-bold leading-none truncate"
            style={{ color: palette.onSurface }}
          >
            {first.title}
          </span>
          <span
            className="mt-1 text-[9px] leading-none truncate"
            style={{ color: palette.onSurfaceMuted }}
          >
            {billDaysLabel(first.daysUntil)} · {first.subtitle}
          </span>
        </div>
        <span className="text-[15px] font-bold shrink-0" style={{ color: palette.onSurface }}>
          {compactMoney(first.amountCents, masked)}
        </span>
        {firstCanMark && showQuickActions ? (
          <CompactIconButton
            icon={Check}
            fg={palette.primary}
            bg={palette.primaryContainer}
            size={28}
          />
        ) : null}
      </div>
    </PreviewSurface>
  );
}

function Bill2x2({ bills, first, firstCanMark, palette, masked, showQuickActions }: BillsSizeProps) {
  return (
    <PreviewSurface size="2x2" palette={palette}>
      <HeaderRow
        title="Próximo pago"
        palette={palette}
        trailing={
          <Pill
            text={billDaysLabel(first.daysUntil)}
            palette={palette}
            tone={billDaysTone(first.daysUntil)}
          />
        }
      />
      <span
        className="mt-1.5 block text-[14px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {first.title}
      </span>
      <span
        className="mt-0.5 block text-[21px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {compactMoney(first.amountCents, masked)}
      </span>
      {bills.length > 1 ? (
        <span
          className="mt-0.5 block text-[10px] leading-none truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          +{bills.length - 1} en 14d
        </span>
      ) : null}
      {firstCanMark && showQuickActions ? (
        <div className="mt-auto pt-1.5">
          <ActionButton
            text="Marcar pagado"
            icon={Check}
            palette={palette}
            filled={false}
            bgColor={palette.primaryContainer}
            fgColor={palette.primary}
            fullWidth
          />
        </div>
      ) : null}
    </PreviewSurface>
  );
}

function Bill4x2({ bills, palette, masked, showQuickActions, onToggleMask }: BillsSizeProps) {
  return (
    <PreviewSurface size="4x2" palette={palette}>
      <HeaderRow
        title={`Próximos 14 días (${bills.length})`}
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-1.5 flex flex-col gap-1.5 min-w-0">
        {bills.slice(0, 2).map((bill) => (
          <BillLooseRow
            key={bill.id}
            bill={bill}
            masked={masked}
            palette={palette}
            showCheck={showQuickActions}
          />
        ))}
      </div>
    </PreviewSurface>
  );
}

function BillAgendaRow({
  bill,
  palette,
  masked,
}: {
  bill: WidgetSnapshotUpcomingBill;
  palette: PreviewBodyProps["palette"];
  masked: boolean;
}) {
  return (
    <div className="flex flex-col w-full min-w-0">
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[11px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {bill.title}
        </span>
        <Pill
          text={billDaysLabel(bill.daysUntil)}
          palette={palette}
          tone={billDaysTone(bill.daysUntil)}
          className="ml-1.5"
        />
      </div>
      <div className="mt-0.5 flex items-center w-full min-w-0">
        <span
          className="text-[9px] flex-1 min-w-0 truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {bill.subtitle}
        </span>
        <span className="ml-1.5 text-[12px] font-bold shrink-0" style={{ color: palette.onSurface }}>
          {compactMoney(bill.amountCents, masked)}
        </span>
      </div>
    </div>
  );
}

function Bill2x3({ bills, palette, masked, onToggleMask }: BillsSizeProps) {
  return (
    <PreviewSurface size="2x3" palette={palette}>
      <HeaderRow
        title="Agenda 14d"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-2 flex flex-col gap-2 min-w-0">
        {bills.slice(0, 3).map((bill) => (
          <BillAgendaRow key={bill.id} bill={bill} palette={palette} masked={masked} />
        ))}
      </div>
    </PreviewSurface>
  );
}

function Bill4x3({ bills, palette, masked, showQuickActions, onToggleMask }: BillsSizeProps) {
  return (
    <PreviewSurface size="4x3" palette={palette}>
      <HeaderRow
        title={`Agenda 14 días (${bills.length})`}
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-2 flex flex-col gap-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
        {bills.map((bill) => (
          <BillLooseRow
            key={bill.id}
            bill={bill}
            masked={masked}
            palette={palette}
            showCheck={showQuickActions}
          />
        ))}
      </div>
    </PreviewSurface>
  );
}

export function UpcomingBillsPreview(props: PreviewBodyProps) {
  const { snapshot, size, palette } = props;
  const bills = snapshot.upcomingBills;
  if (bills.length === 0) {
    return (
      <EmptyState
        title="Próximos Pagos"
        subtitle="Todo al corriente en los próximos 14 días"
        palette={palette}
        size={size}
      />
    );
  }
  const first = bills[0];
  const sizeProps: BillsSizeProps = {
    ...props,
    bills,
    first,
    firstCanMark: Boolean(fixedParts(first)),
  };
  switch (size) {
    case "1x1":
      return <Bill1x1 {...sizeProps} />;
    case "2x1":
      return <Bill2x1 {...sizeProps} />;
    case "4x1":
      return <Bill4x1 {...sizeProps} />;
    case "2x2":
      return <Bill2x2 {...sizeProps} />;
    case "4x2":
      return <Bill4x2 {...sizeProps} />;
    case "2x3":
      return <Bill2x3 {...sizeProps} />;
    default:
      return <Bill4x3 {...sizeProps} />;
  }
}
