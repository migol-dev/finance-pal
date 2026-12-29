import { Plus, Target } from "lucide-react";
import type { WidgetSnapshotGoal } from "@/lib/widgets";
import type { PreviewBodyProps, PreviewPalette } from "./preview-core";
import { compactMoney, pctInt } from "./preview-core";
import {
  HDivider,
  HeaderRow,
  Pill,
  PreviewSurface,
  PrivacyButton,
  ProgressBar,
  VDivider,
} from "./PreviewSurface";
import { ActionButton, CompactIconButton, EmptyState } from "./PreviewControls";

interface GoalSizeProps extends PreviewBodyProps {
  primary: WidgetSnapshotGoal;
  allGoals: WidgetSnapshotGoal[];
}

function paceLabel(status: WidgetSnapshotGoal["paceStatus"]): string {
  if (status === "ahead") return "Adelantado";
  if (status === "behind") return "Atrasado";
  if (status === "done") return "Completada";
  return "En ritmo";
}

function GoalPrimaryColumn({
  primary,
  palette,
  masked,
  showTrendBadges,
  onToggleMask,
}: {
  primary: WidgetSnapshotGoal;
  palette: PreviewPalette;
  masked: boolean;
  showTrendBadges: boolean;
  onToggleMask?: () => void;
}) {
  const pctLabel = `${pctInt(primary.pct)}%`;
  return (
    <div className="flex flex-col min-w-0 flex-1">
      <HeaderRow
        title={primary.name}
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-1 text-[23px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {compactMoney(primary.savedCents, masked)}
      </span>
      <div className="mt-1">
        <ProgressBar pct={primary.pct} palette={palette} tone={primary.paceStatus} height={7} />
      </div>
      <span
        className="mt-1 text-[9px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        Meta {compactMoney(primary.targetCents, masked)} · {pctLabel}
      </span>
      {showTrendBadges ? (
        <div className="mt-1.5">
          <Pill
            text={`${paceLabel(primary.paceStatus)} · ${pctLabel}`}
            palette={palette}
            tone={primary.paceStatus}
          />
        </div>
      ) : null}
    </div>
  );
}

function GoalQuickChips({
  palette,
  quickAmounts,
}: {
  palette: PreviewPalette;
  quickAmounts: [number, number];
}) {
  const q1 = quickAmounts[0] ?? 200;
  const q2 = quickAmounts[1] ?? 500;
  return (
    <div className="flex flex-col gap-1.5 w-[108px] shrink-0">
      <ActionButton text={`+ $${q1}`} palette={palette} filled={false} fullWidth />
      <ActionButton text={`+ $${q2}`} palette={palette} filled={false} fullWidth />
      <ActionButton text="Otro…" palette={palette} filled fullWidth />
    </div>
  );
}

function GoalSplitContent({ primary, ...props }: GoalSizeProps) {
  return (
    <div className="flex items-center w-full min-w-0">
      <GoalPrimaryColumn
        primary={primary}
        palette={props.palette}
        masked={props.masked}
        showTrendBadges={props.showTrendBadges}
        onToggleMask={props.onToggleMask}
      />
      {props.showQuickActions ? (
        <>
          <VDivider palette={props.palette} />
          <GoalQuickChips palette={props.palette} quickAmounts={props.quickAmounts} />
        </>
      ) : null}
    </div>
  );
}

function Goal1x1({ primary, palette }: GoalSizeProps) {
  return (
    <PreviewSurface size="1x1" palette={palette}>
      <div className="flex flex-col items-center justify-center h-full min-w-0">
        <Target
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
        <span className="text-[13px] font-bold leading-tight" style={{ color: palette.onSurface }}>
          {pctInt(primary.pct)}%
        </span>
      </div>
    </PreviewSurface>
  );
}

function Goal2x1({ primary, palette, masked }: GoalSizeProps) {
  return (
    <PreviewSurface size="2x1" palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[10px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {primary.name}
        </span>
        <span className="ml-1 text-[11px] font-bold shrink-0" style={{ color: palette.primary }}>
          {pctInt(primary.pct)}%
        </span>
      </div>
      <div className="mt-1">
        <ProgressBar pct={primary.pct} palette={palette} tone={primary.paceStatus} height={6} />
      </div>
      <span
        className="mt-1 block text-[9px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        {compactMoney(primary.savedCents, masked)} / {compactMoney(primary.targetCents, masked)}
      </span>
    </PreviewSurface>
  );
}

function Goal4x1({ primary, palette, masked, showQuickActions }: GoalSizeProps) {
  return (
    <PreviewSurface size="4x1" palette={palette}>
      <div className="flex items-center gap-2 w-full h-full min-w-0">
        <div className="flex flex-col flex-1 min-w-0">
          <div className="flex items-center w-full min-w-0">
            <span
              className="text-[11px] font-bold flex-1 min-w-0 truncate"
              style={{ color: palette.onSurface }}
            >
              {primary.name}
            </span>
            <span
              className="ml-1.5 text-[9px] shrink-0"
              style={{ color: palette.onSurfaceMuted }}
            >
              {compactMoney(primary.savedCents, masked)} / {compactMoney(primary.targetCents, masked)}
            </span>
          </div>
          <div className="mt-1">
            <ProgressBar pct={primary.pct} palette={palette} tone={primary.paceStatus} height={6} />
          </div>
        </div>
        <span className="text-[15px] font-bold shrink-0" style={{ color: palette.primary }}>
          {pctInt(primary.pct)}%
        </span>
        {showQuickActions ? (
          <CompactIconButton
            icon={Plus}
            fg={palette.primary}
            bg={palette.primaryContainer}
            size={28}
          />
        ) : null}
      </div>
    </PreviewSurface>
  );
}

function Goal2x2({ primary, palette, masked, showQuickActions, onToggleMask }: GoalSizeProps) {
  return (
    <PreviewSurface size="2x2" palette={palette}>
      <HeaderRow
        title={primary.name}
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span
        className="mt-1 text-[21px] font-bold leading-none truncate"
        style={{ color: palette.onSurface }}
      >
        {compactMoney(primary.savedCents, masked)}
      </span>
      <span
        className="mt-0.5 text-[10px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        Meta {compactMoney(primary.targetCents, masked)} · {pctInt(primary.pct)}%
      </span>
      <div className="mt-1.5">
        <ProgressBar pct={primary.pct} palette={palette} tone={primary.paceStatus} height={7} />
      </div>
      {showQuickActions ? (
        <div className="mt-auto pt-1.5">
          <ActionButton text="+ Abonar" palette={palette} filled={false} fullWidth />
        </div>
      ) : null}
    </PreviewSurface>
  );
}

function GoalListRow({
  goal,
  palette,
  masked,
}: {
  goal: WidgetSnapshotGoal;
  palette: PreviewPalette;
  masked: boolean;
}) {
  return (
    <div className="flex flex-col min-w-0 w-full">
      <div className="flex items-center w-full min-w-0">
        <span
          className="text-[11px] font-bold flex-1 min-w-0 truncate"
          style={{ color: palette.onSurface }}
        >
          {goal.name}
        </span>
        <span className="ml-1.5 text-[10px] font-bold shrink-0" style={{ color: palette.primary }}>
          {pctInt(goal.pct)}%
        </span>
      </div>
      <div className="mt-0.5">
        <ProgressBar pct={goal.pct} palette={palette} tone={goal.paceStatus} height={5} />
      </div>
      <span
        className="mt-0.5 block text-[8px] leading-none truncate"
        style={{ color: palette.onSurfaceMuted }}
      >
        {compactMoney(goal.savedCents, masked)} / {compactMoney(goal.targetCents, masked)}
      </span>
    </div>
  );
}

function Goal2x3({ allGoals, palette, masked, showQuickActions, onToggleMask }: GoalSizeProps) {
  return (
    <PreviewSurface size="2x3" palette={palette}>
      <HeaderRow
        title="Mis Metas"
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <div className="mt-1.5 flex flex-col gap-2 min-w-0">
        {allGoals.slice(0, 3).map((goal) => (
          <GoalListRow key={goal.id} goal={goal} palette={palette} masked={masked} />
        ))}
      </div>
      {showQuickActions ? (
        <div className="mt-auto pt-2">
          <ActionButton text="+ Abonar ahorro" palette={palette} fullWidth />
        </div>
      ) : null}
    </PreviewSurface>
  );
}

function GoalSecondaryRow({
  goal,
  palette,
}: {
  goal: WidgetSnapshotGoal;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center gap-1.5 w-full min-w-0">
      <Target
        className="size-3.5 shrink-0"
        style={{ color: palette.primary }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="flex flex-col flex-1 min-w-0">
        <div className="flex items-center w-full min-w-0">
          <span
            className="text-[10px] font-bold flex-1 min-w-0 truncate"
            style={{ color: palette.onSurface }}
          >
            {goal.name}
          </span>
          <span className="text-[9px] font-bold shrink-0" style={{ color: palette.primary }}>
            {pctInt(goal.pct)}%
          </span>
        </div>
        <div className="mt-0.5">
          <ProgressBar pct={goal.pct} palette={palette} tone={goal.paceStatus} height={5} />
        </div>
      </div>
    </div>
  );
}

function GoalWide(props: GoalSizeProps) {
  const { size, primary, allGoals, palette } = props;
  const secondary = allGoals.filter((goal) => goal.id !== primary.id).slice(0, 2);
  return (
    <PreviewSurface size={size} palette={palette}>
      <GoalSplitContent {...props} />
      {size === "4x3" && secondary.length > 0 ? (
        <>
          <div className="mt-2">
            <HDivider palette={palette} />
          </div>
          <div className="mt-2 flex flex-col gap-2">
            {secondary.map((goal) => (
              <GoalSecondaryRow key={goal.id} goal={goal} palette={palette} />
            ))}
          </div>
        </>
      ) : null}
    </PreviewSurface>
  );
}

export function GoalSpotlightPreview(props: PreviewBodyProps) {
  const { snapshot, size, palette } = props;
  const allGoals = snapshot.goals;
  if (allGoals.length === 0) {
    return (
      <EmptyState
        title="Metas de Ahorro"
        subtitle="Crea una meta en la app para seguir su avance"
        palette={palette}
        size={size}
      />
    );
  }
  const targetId = props.targetGoalIds?.[0];
  const primary = allGoals.find((goal) => goal.id === targetId) ?? allGoals[0];
  const sizeProps: GoalSizeProps = { ...props, primary, allGoals };
  switch (size) {
    case "1x1":
      return <Goal1x1 {...sizeProps} />;
    case "2x1":
      return <Goal2x1 {...sizeProps} />;
    case "4x1":
      return <Goal4x1 {...sizeProps} />;
    case "2x2":
      return <Goal2x2 {...sizeProps} />;
    case "2x3":
      return <Goal2x3 {...sizeProps} />;
    default:
      return <GoalWide {...sizeProps} />;
  }
}
