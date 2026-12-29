import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { WidgetInstanceConfig } from "@/lib/widgets";

export function SwitchRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </Label>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

function QuickAmountInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (raw: string) => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-[11px] text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 min-h-[40px] rounded-lg border-border-subtle bg-background font-mono-tabular"
      />
    </div>
  );
}

export function QuickAmountsFields({
  value,
  onChange,
}: {
  value: [number, number];
  onChange: (next: [number, number]) => void;
}) {
  const [firstValue, secondValue] = value;
  const [first, setFirst] = useState(String(firstValue));
  const [second, setSecond] = useState(String(secondValue));

  useEffect(() => {
    setFirst(String(firstValue));
  }, [firstValue]);

  useEffect(() => {
    setSecond(String(secondValue));
  }, [secondValue]);

  const commit = (a: string, b: string) => {
    if (a.trim() === "" || b.trim() === "") return;
    const n1 = Number(a);
    const n2 = Number(b);
    if (Number.isFinite(n1) && n1 > 0 && Number.isFinite(n2) && n2 > 0) {
      onChange([Math.round(n1), Math.round(n2)]);
    }
  };

  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-muted-foreground">Abonos rápidos (MXN)</Label>
      <div className="grid grid-cols-2 gap-2">
        <QuickAmountInput
          id="widget-quick-amount-1"
          label="Monto rápido 1"
          value={first}
          onChange={(raw) => {
            setFirst(raw);
            commit(raw, second);
          }}
        />
        <QuickAmountInput
          id="widget-quick-amount-2"
          label="Monto rápido 2"
          value={second}
          onChange={(raw) => {
            setSecond(raw);
            commit(first, raw);
          }}
        />
      </div>
      <p className="text-[11px] text-muted-foreground">
        Aparecen como botones de abono en los tamaños anchos del widget.
      </p>
    </div>
  );
}

export function WidgetSwitches({
  draft,
  supportsPrivacyToggle,
  onChange,
}: {
  draft: WidgetInstanceConfig;
  supportsPrivacyToggle: boolean;
  onChange: (patch: Partial<WidgetInstanceConfig>) => void;
}) {
  return (
    <div className="divide-y divide-border-subtle border-t border-border-subtle">
      <SwitchRow
        id="widget-quick-actions-switch"
        label="Mostrar acciones rápidas"
        description="Botones de registro, abono o pago directo dentro del widget."
        checked={draft.showQuickActions}
        onCheckedChange={(checked) => onChange({ showQuickActions: checked })}
      />
      <SwitchRow
        id="widget-trend-badges-switch"
        label="Mostrar insignias de tendencia"
        description="Píldoras de variación, rendimiento y estatus."
        checked={draft.showTrendBadges}
        onCheckedChange={(checked) => onChange({ showTrendBadges: checked })}
      />
      {supportsPrivacyToggle ? (
        <SwitchRow
          id="widget-privacy-switch"
          label="Ocultar montos $••••"
          description="Estado inicial del alternador permanente de visibilidad en este widget."
          checked={draft.isMasked}
          onCheckedChange={(checked) => onChange({ isMasked: checked })}
        />
      ) : null}
    </div>
  );
}
