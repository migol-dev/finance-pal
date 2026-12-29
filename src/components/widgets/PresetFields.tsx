import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { QuickCapturePreset } from "@/lib/widgets";
import { cn } from "@/lib/utils";
import {
  categoryOptionsFor,
  destinationAccountsFor,
  isPresetAmountValid,
  originAccountsFor,
  parseAmountInput,
  patchOriginChange,
  SELECT_CLASS,
  type PresetAccount,
} from "./quick-capture-presets-model";

interface FieldBaseProps {
  id: string;
  disabled: boolean;
}

interface PresetFieldsProps {
  preset: QuickCapturePreset;
  disabled: boolean;
  accounts: PresetAccount[];
  expenseCategories: string[];
  incomeCategories: string[];
  onUpdate: (id: string, updater: (preset: QuickCapturePreset) => QuickCapturePreset) => void;
  onTypeChange: (preset: QuickCapturePreset, type: QuickCapturePreset["type"]) => void;
}

function fieldLabelClass(): string {
  return "text-xs font-semibold text-muted-foreground";
}

function NameField({
  id,
  disabled,
  preset,
  onUpdate,
}: FieldBaseProps & { preset: QuickCapturePreset; onUpdate: PresetFieldsProps["onUpdate"] }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={fieldLabelClass()}>
        Nombre
      </Label>
      <Input
        id={id}
        value={preset.label}
        maxLength={24}
        disabled={disabled}
        onChange={(event) =>
          onUpdate(preset.id, (prev) => ({ ...prev, label: event.target.value }))
        }
        placeholder="Ej. Café"
        className="h-10 min-h-[40px] rounded-lg border-border-subtle bg-background"
      />
    </div>
  );
}

function TypeField({
  id,
  disabled,
  preset,
  onTypeChange,
}: FieldBaseProps & {
  preset: QuickCapturePreset;
  onTypeChange: PresetFieldsProps["onTypeChange"];
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={fieldLabelClass()}>
        Tipo
      </Label>
      <select
        id={id}
        value={preset.type}
        disabled={disabled}
        onChange={(event) =>
          onTypeChange(preset, event.target.value as QuickCapturePreset["type"])
        }
        className={SELECT_CLASS}
      >
        <option value="expense">Gasto</option>
        <option value="income">Ingreso</option>
        <option value="transfer">Traspaso</option>
      </select>
    </div>
  );
}

function AmountField({
  id,
  disabled,
  preset,
  onUpdate,
}: FieldBaseProps & { preset: QuickCapturePreset; onUpdate: PresetFieldsProps["onUpdate"] }) {
  const valid = isPresetAmountValid(preset);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={fieldLabelClass()}>
        Monto (MXN)
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={0.01}
        step="0.01"
        value={preset.amount ?? ""}
        disabled={disabled}
        aria-invalid={!valid}
        aria-describedby={!valid ? `${id}-error` : undefined}
        onChange={(event) => {
          const amount = parseAmountInput(event.target.value);
          onUpdate(preset.id, (prev) => ({ ...prev, amount }));
        }}
        placeholder="0.00"
        className={cn(
          "h-10 min-h-[40px] rounded-lg border-border-subtle bg-background font-mono-tabular",
          !valid && "border-destructive focus-visible:ring-destructive",
        )}
      />
      {!valid ? (
        <p id={`${id}-error`} className="text-[11px] text-destructive">
          Ingresa un monto mayor a 0.
        </p>
      ) : null}
    </div>
  );
}

function CategoryField({
  id,
  disabled,
  preset,
  expenseCategories,
  incomeCategories,
  onUpdate,
}: FieldBaseProps & {
  preset: QuickCapturePreset;
  expenseCategories: string[];
  incomeCategories: string[];
  onUpdate: PresetFieldsProps["onUpdate"];
}) {
  const options = categoryOptionsFor(preset, expenseCategories, incomeCategories);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={fieldLabelClass()}>
        Categoría
      </Label>
      {preset.type === "transfer" ? (
        <Input
          id={id}
          value="Traspaso"
          readOnly
          aria-readonly="true"
          className="h-10 min-h-[40px] rounded-lg border-border-subtle bg-surface-subtle text-muted-foreground"
        />
      ) : (
        <select
          id={id}
          value={preset.category}
          disabled={disabled}
          onChange={(event) =>
            onUpdate(preset.id, (prev) => ({ ...prev, category: event.target.value }))
          }
          className={SELECT_CLASS}
        >
          {options.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

function OriginField({
  id,
  disabled,
  preset,
  accounts,
  onUpdate,
}: FieldBaseProps & {
  preset: QuickCapturePreset;
  accounts: PresetAccount[];
  onUpdate: PresetFieldsProps["onUpdate"];
}) {
  const originAccounts = originAccountsFor(preset, accounts);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={fieldLabelClass()}>
        Cuenta origen
      </Label>
      <select
        id={id}
        value={preset.accountId ?? ""}
        disabled={disabled}
        onChange={(event) => {
          const value = event.target.value;
          onUpdate(preset.id, (prev) => patchOriginChange(prev, value));
        }}
        className={SELECT_CLASS}
      >
        <option value="">Cuenta predeterminada</option>
        {originAccounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function DestinationField({
  id,
  disabled,
  preset,
  accounts,
  onUpdate,
}: FieldBaseProps & {
  preset: QuickCapturePreset;
  accounts: PresetAccount[];
  onUpdate: PresetFieldsProps["onUpdate"];
}) {
  const destinationAccounts = destinationAccountsFor(preset, accounts);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={fieldLabelClass()}>
        Cuenta destino
      </Label>
      <select
        id={id}
        value={preset.transferToAccountId ?? ""}
        disabled={disabled}
        onChange={(event) =>
          onUpdate(preset.id, (prev) => ({
            ...prev,
            transferToAccountId: event.target.value || undefined,
          }))
        }
        className={SELECT_CLASS}
      >
        <option value="">Selecciona cuenta destino</option>
        {destinationAccounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function PresetFields({ preset, disabled, onUpdate, ...props }: PresetFieldsProps) {
  const prefix = `widget-preset-${preset.id}`;
  const shared = { disabled, preset, onUpdate };
  return (
    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-border-subtle px-1 pt-3">
      <NameField id={`${prefix}-name`} {...shared} />
      <TypeField id={`${prefix}-type`} {...shared} onTypeChange={props.onTypeChange} />
      <AmountField id={`${prefix}-amount`} {...shared} />
      <CategoryField
        id={`${prefix}-category`}
        {...shared}
        expenseCategories={props.expenseCategories}
        incomeCategories={props.incomeCategories}
      />
      <OriginField id={`${prefix}-origin`} {...shared} accounts={props.accounts} />
      {preset.type === "transfer" ? (
        <DestinationField id={`${prefix}-destination`} {...shared} accounts={props.accounts} />
      ) : null}
    </div>
  );
}
