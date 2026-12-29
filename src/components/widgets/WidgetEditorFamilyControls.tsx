import type {
  WidgetDomainSnapshot,
  WidgetInstanceConfig,
} from "@/lib/widgets";
import { inferPreviewSize, type WidgetFamilySpec } from "./widget-catalog";
import { WidgetLivePreview } from "./WidgetLivePreview";
import { QuickCapturePresetsEditor } from "./QuickCapturePresetsEditor";
import {
  AccountLinkSelector,
  BudgetsCategorySelector,
  GoalLinkSelector,
} from "./WidgetEditorSelectors";
import { QuickAmountsFields, WidgetSwitches } from "./WidgetEditorSwitches";

interface ControlsProps {
  draft: WidgetInstanceConfig;
  snapshot: WidgetDomainSnapshot;
  onChange: (patch: Partial<WidgetInstanceConfig>) => void;
}

export function PreviewCard({
  draft,
  spec,
  snapshot,
  onChange,
}: ControlsProps & { spec: WidgetFamilySpec }) {
  const previewSize = inferPreviewSize(draft.widthDp, draft.heightDp);
  return (
    <div className="rounded-2xl bg-surface-subtle p-4 border border-border-subtle">
      <WidgetLivePreview
        family={draft.family}
        size={previewSize}
        themeStyle={draft.themeStyle}
        opacityPct={draft.backgroundOpacityPct}
        isMasked={draft.isMasked}
        snapshot={snapshot}
        accentColor={draft.accentColor}
        showQuickActions={draft.showQuickActions}
        showTrendBadges={draft.showTrendBadges}
        presets={draft.presets}
        quickAmounts={draft.quickAmounts}
        targetGoalIds={draft.targetGoalIds}
        targetAccountIds={draft.targetAccountIds}
        targetBudgetCategories={draft.targetBudgetCategories}
        onToggleMask={
          spec.supportsPrivacyToggle ? () => onChange({ isMasked: !draft.isMasked }) : undefined
        }
      />
    </div>
  );
}

function GoalControls({ draft, snapshot, onChange }: ControlsProps) {
  return (
    <>
      <GoalLinkSelector
        snapshot={snapshot}
        selectedId={draft.targetGoalIds?.[0]}
        onChange={(goalId) => onChange({ targetGoalIds: [goalId] })}
      />
      <QuickAmountsFields
        value={draft.quickAmounts ?? [200, 500]}
        onChange={(quickAmounts) => onChange({ quickAmounts })}
      />
    </>
  );
}

function CreditControls({ draft, snapshot, onChange }: ControlsProps) {
  return (
    <AccountLinkSelector
      id="widget-target-card"
      label="Tarjeta vinculada"
      placeholder="Automática (próximo vencimiento)"
      options={snapshot.creditCards.map((card) => ({
        id: card.accountId,
        label: card.last4 ? `${card.name} ••${card.last4}` : card.name,
      }))}
      value={draft.targetAccountIds?.[0]}
      onChange={(accountId) =>
        onChange({ targetAccountIds: accountId ? [accountId] : undefined })
      }
    />
  );
}

function InvestmentControls({ draft, snapshot, onChange }: ControlsProps) {
  return (
    <AccountLinkSelector
      id="widget-target-investment"
      label="Inversión vinculada"
      placeholder="Automática (primera inversión)"
      options={snapshot.investments.map((investment) => ({
        id: investment.accountId,
        label: `${investment.name} · ${investment.annualRatePct}% GAT`,
      }))}
      value={draft.targetAccountIds?.[0]}
      onChange={(accountId) =>
        onChange({ targetAccountIds: accountId ? [accountId] : undefined })
      }
    />
  );
}

function FamilyFields(props: ControlsProps) {
  const { draft, snapshot, onChange } = props;
  switch (draft.family) {
    case "quick_capture":
      return (
        <QuickCapturePresetsEditor
          presets={draft.presets ?? []}
          snapshot={snapshot}
          onChange={(presets) => onChange({ presets })}
        />
      );
    case "goal_spotlight":
      return <GoalControls {...props} />;
    case "credit_radar":
      return <CreditControls {...props} />;
    case "budgets_radar":
      return (
        <BudgetsCategorySelector
          snapshot={snapshot}
          selected={draft.targetBudgetCategories}
          onChange={(targetBudgetCategories) => onChange({ targetBudgetCategories })}
        />
      );
    case "investments_gat":
      return <InvestmentControls {...props} />;
    default:
      return null;
  }
}

export function WidgetFamilyControls({
  draft,
  spec,
  snapshot,
  onChange,
}: ControlsProps & { spec: WidgetFamilySpec }) {
  return (
    <>
      <FamilyFields draft={draft} snapshot={snapshot} onChange={onChange} />
      <WidgetSwitches
        draft={draft}
        supportsPrivacyToggle={spec.supportsPrivacyToggle}
        onChange={onChange}
      />
    </>
  );
}
