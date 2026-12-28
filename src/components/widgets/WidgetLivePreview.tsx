import { Eye, EyeOff } from "lucide-react";
import type { WidgetDomainSnapshot, WidgetFamilyId, WidgetThemeStyle } from "@/lib/widgets";
import { fmt, fromCents } from "@/lib/finance";
import { cn } from "@/lib/utils";
import type { WidgetPreviewSize } from "./widget-catalog";

export interface WidgetLivePreviewProps {
  family: WidgetFamilyId;
  size: WidgetPreviewSize;
  themeStyle: WidgetThemeStyle;
  opacityPct: number;
  isMasked: boolean;
  snapshot: WidgetDomainSnapshot;
  onToggleMask?: () => void;
}

interface PreviewPalette {
  shell: string;
  muted: string;
  subtle: string;
  accent: string;
  divider: string;
}

function money(cents: number, masked: boolean): string {
  return masked ? "$••••" : fmt(fromCents(cents));
}

function resolveThemeClasses(themeStyle: WidgetThemeStyle): PreviewPalette {
  if (themeStyle === "obsidian_dark") {
    return {
      shell: "bg-[#171716] text-[#EDEDEB] border-[#2A2A27]",
      muted: "text-[#B0ADA7]",
      subtle: "bg-[#20201E]",
      accent: "text-[#35D49A]",
      divider: "border-[#2A2A27]",
    };
  }
  if (themeStyle === "material_you") {
    return {
      shell: "bg-[#EBF2EE] text-[#121D18] border-[#BFCFC6]",
      muted: "text-[#3F4E47]",
      subtle: "bg-[#DCE7E1]",
      accent: "text-[#146B50]",
      divider: "border-[#BFCFC6]",
    };
  }
  return {
    shell: "bg-card text-foreground border-border",
    muted: "text-muted-foreground",
    subtle: "bg-surface-subtle",
    accent: "text-primary",
    divider: "border-border-subtle",
  };
}

function PreviewBar({ pct, colorClass }: { pct: number; colorClass?: string }) {
  const safe = Math.max(4, Math.min(100, Math.round(pct)));
  return (
    <div className="h-1.5 w-full rounded-full bg-current/15 overflow-hidden">
      <div className={cn("h-full rounded-full bg-primary", colorClass)} style={{ width: `${safe}%` }} />
    </div>
  );
}

function LiquidityPreview({ snapshot, size, masked, palette }: BodyProps) {
  const hero = money(snapshot.hero.availableMoneyCents, masked);
  if (size === "2x1" || size === "4x1") {
    return (
      <div className="flex items-center justify-between gap-3 h-full">
        <div className="min-w-0">
          <p className={cn("text-[11px] font-medium", palette.muted)}>Disponible para usar</p>
          <p className="font-display font-mono-tabular text-xl font-semibold truncate">{hero}</p>
        </div>
        {size === "4x1" && (
          <span className={cn("text-[11px] font-mono-tabular font-semibold shrink-0", palette.accent)}>
            {snapshot.hero.trendPct}% mes
          </span>
        )}
      </div>
    );
  }
  return (
    <div className={cn("h-full gap-3", size === "4x2" ? "grid grid-cols-12 items-center" : "flex flex-col justify-between")}>
      <div className={cn("min-w-0 space-y-1", size === "4x2" ? "col-span-7" : "")}>
        <p className={cn("text-[11px] font-medium", palette.muted)}>Disponible para usar</p>
        <p className="font-display font-mono-tabular text-2xl font-semibold leading-tight truncate">{hero}</p>
        <p className={cn("text-[10px] font-mono-tabular font-semibold", palette.accent)}>
          {snapshot.hero.trendPct}% flujo mensual
        </p>
      </div>
      {size === "4x2" && (
        <div className={cn("col-span-5 border-l pl-3 space-y-1.5 text-[11px]", palette.divider)}>
          <div className="flex justify-between gap-2">
            <span className={palette.muted}>Inversiones</span>
            <span className="font-mono-tabular font-semibold">{money(snapshot.hero.investmentsTotalCents, masked)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className={palette.muted}>Metas</span>
            <span className="font-mono-tabular font-semibold">{money(snapshot.hero.goalsSavedCents, masked)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className={palette.muted}>Corte TDC</span>
            <span className="font-mono-tabular font-semibold">{money(snapshot.hero.creditDueThisCycleCents, masked)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

interface BodyProps {
  snapshot: WidgetDomainSnapshot;
  size: WidgetPreviewSize;
  masked: boolean;
  palette: PreviewPalette;
}

function QuickCapturePreview({ size, palette }: BodyProps) {
  const actions =
    size === "1x1"
      ? ["− Gasto"]
      : size === "2x1"
        ? ["− Gasto", "+ Ingreso"]
        : ["− Gasto", "+ Ingreso", "⇄ Traspaso", "Recibo"];
  return (
    <div className={cn("grid gap-2 h-full content-center", size === "1x1" ? "grid-cols-1" : "grid-cols-2")}>
      {actions.map((lbl) => (
        <div key={lbl} className={cn("rounded-xl px-2.5 py-2 text-center text-[11px] font-semibold", palette.subtle)}>
          {lbl}
        </div>
      ))}
    </div>
  );
}

function GoalPreview({ snapshot, masked, palette }: BodyProps) {
  const goal = snapshot.goals[0];
  return (
    <div className="flex flex-col justify-between h-full gap-2">
      <div>
        <p className="text-xs font-semibold truncate">{goal?.name ?? "Sin metas activas"}</p>
        <p className="font-display font-mono-tabular text-xl font-semibold">
          {goal ? money(goal.savedCents, masked) : "$0.00"}
        </p>
      </div>
      <div className="space-y-1">
        <PreviewBar pct={goal?.pct ?? 0} />
        <p className={cn("text-[10px] font-mono-tabular", palette.muted)}>
          {goal ? `${Math.round(goal.pct)}% · Meta ${money(goal.targetCents, masked)}` : "Crea una meta para seguirla"}
        </p>
      </div>
    </div>
  );
}

function BudgetsPreview({ snapshot, size, palette }: BodyProps) {
  const list = snapshot.budgets.slice(0, size === "4x3" ? 4 : size === "4x2" ? 3 : 1);
  if (list.length === 0) return <p className={cn("text-xs", palette.muted)}>Sin presupuestos activos</p>;
  return (
    <div className="space-y-2">
      {list.map((b) => (
        <div key={b.id} className="space-y-1">
          <div className="flex justify-between gap-2 text-[11px]">
            <span className="font-medium truncate">{b.category}</span>
            <span className="font-mono-tabular shrink-0">{Math.round(b.pct)}%</span>
          </div>
          <PreviewBar
            pct={b.pct}
            colorClass={b.status === "exceeded" ? "bg-destructive" : b.status === "warning" ? "bg-warning" : "bg-primary"}
          />
        </div>
      ))}
    </div>
  );
}

function CreditPreview({ snapshot, masked, palette }: BodyProps) {
  const card = snapshot.creditCards[0];
  const label = card ? `${card.name}${card.last4 ? ` ••${card.last4}` : ""}` : "Sin tarjetas";
  return (
    <div className="flex flex-col justify-between h-full gap-2">
      <div>
        <p className={cn("text-[11px] font-medium truncate", palette.muted)}>{label}</p>
        <p className="font-display font-mono-tabular text-xl font-semibold">
          {card ? money(card.paymentToAvoidInterestCents, masked) : "$0.00"}
        </p>
      </div>
      <div className="space-y-1">
        <PreviewBar pct={card?.utilizationPct ?? 0} />
        <p className={cn("text-[10px] font-mono-tabular", palette.muted)}>
          {card ? `Vence en ${card.daysUntilDue}d · Uso ${card.utilizationPct.toFixed(0)}%` : "Agrega una tarjeta de crédito"}
        </p>
      </div>
    </div>
  );
}

function UpcomingPreview({ snapshot, size, masked, palette }: BodyProps) {
  const bills = snapshot.upcomingBills.slice(0, size === "4x3" ? 4 : size === "4x2" ? 3 : 1);
  if (bills.length === 0) return <p className={cn("text-xs", palette.muted)}>Sin pagos próximos en 14 días</p>;
  return (
    <div className="space-y-1.5">
      {bills.map((bill) => (
        <div key={bill.id} className="flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate font-medium">{bill.title}</span>
          <span className="font-mono-tabular shrink-0">{money(bill.amountCents, masked)}</span>
        </div>
      ))}
    </div>
  );
}

function InvestmentsPreview({ snapshot, masked, palette }: BodyProps) {
  const inv = snapshot.investments[0];
  return (
    <div className="flex flex-col justify-between h-full gap-2">
      <div>
        <p className={cn("text-[11px] font-medium truncate", palette.muted)}>{inv?.name ?? "En inversiones"}</p>
        <p className="font-display font-mono-tabular text-xl font-semibold">
          {money(snapshot.hero.investmentsTotalCents, masked)}
        </p>
      </div>
      <p className={cn("text-[10px] font-mono-tabular font-semibold", palette.accent)}>
        {inv ? `${inv.annualRatePct}% GAT · +${money(inv.dailyYieldCents, masked)}/día` : "Agrega una cajita o CETES"}
      </p>
    </div>
  );
}

function DailyLedgerPreview({ snapshot, size, masked, palette }: BodyProps) {
  const recent = snapshot.dailyPulse.recentTransactions.slice(0, size === "4x3" ? 3 : 0);
  return (
    <div className="flex flex-col justify-between h-full gap-2">
      <div>
        <p className={cn("text-[11px] font-medium", palette.muted)}>Gastado hoy</p>
        <p className="font-display font-mono-tabular text-xl font-semibold">
          {money(snapshot.dailyPulse.spentTodayCents, masked)}
        </p>
      </div>
      {recent.length > 0 ? (
        <div className="space-y-1">
          {recent.map((tx) => (
            <div key={tx.id} className="flex justify-between gap-2 text-[10px]">
              <span className="truncate">{tx.concept}</span>
              <span className="font-mono-tabular shrink-0">{money(tx.amountCents, masked)}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className={cn("text-[10px] font-mono-tabular", palette.muted)}>
          Margen diario: {money(snapshot.dailyPulse.safeDailyAllowanceCents, masked)}
        </p>
      )}
    </div>
  );
}

const PREVIEW_MAP: Record<WidgetFamilyId, (props: BodyProps) => JSX.Element> = {
  liquidity_pulse: LiquidityPreview,
  quick_capture: QuickCapturePreview,
  goal_spotlight: GoalPreview,
  budgets_radar: BudgetsPreview,
  credit_radar: CreditPreview,
  upcoming_bills: UpcomingPreview,
  investments_gat: InvestmentsPreview,
  daily_ledger: DailyLedgerPreview,
};

export function WidgetLivePreview({
  family,
  size,
  themeStyle,
  opacityPct,
  isMasked,
  snapshot,
  onToggleMask,
}: WidgetLivePreviewProps) {
  const palette = resolveThemeClasses(themeStyle);
  const Body = PREVIEW_MAP[family];
  const widthClass =
    size === "1x1"
      ? "w-28"
      : size === "2x1" || size === "2x2" || size === "2x3"
        ? "w-52"
        : "w-full max-w-[360px]";
  const heightClass =
    size === "1x1" || size === "2x1" || size === "4x1"
      ? "min-h-[84px]"
      : size === "2x3" || size === "4x3"
        ? "min-h-[210px]"
        : "min-h-[144px]";

  return (
    <div className="relative flex justify-center">
      <div
        className={cn(
          "rounded-[24px] border p-3.5 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none flex flex-col justify-between gap-2",
          palette.shell,
          widthClass,
          heightClass,
        )}
        style={{ opacity: Math.max(0.65, Math.min(1, opacityPct / 100)) }}
      >
        {onToggleMask && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onToggleMask}
              aria-label={isMasked ? "Mostrar cifras en vista previa" : "Ocultar cifras en vista previa"}
              className="size-7 rounded-full inline-flex items-center justify-center hover:bg-current/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {isMasked ? (
                <EyeOff className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        )}
        <div className="flex-1 min-h-0">
          <Body snapshot={snapshot} size={size} masked={isMasked} palette={palette} />
        </div>
      </div>
    </div>
  );
}
