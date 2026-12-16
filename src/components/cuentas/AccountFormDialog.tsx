import { useState } from "react";
import { toast } from "sonner";
import DenominationsEditor from "@/components/ui/DenominationsEditor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  cashTotalFromDenominations,
  type Account,
  type Denomination,
} from "@/lib/finance";

interface AccountFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  initial: Account | null;
  defaultType: Account["type"];
  onSave: (data: Omit<Account, "id">) => Promise<void> | void;
}

interface AccountDraft {
  name: string;
  type: Account["type"];
  initialBalance: string;
  currency: string;
  denoms: Denomination[];
  clabe: string;
  bankName: string;
  holderName: string;
}

type ValidationResult =
  | { ok: true; payload: Omit<Account, "id"> }
  | { ok: false; error: string };

const INPUT_CLASS = "min-h-[48px] sm:min-h-[40px] rounded-lg text-sm";
const SELECT_TRIGGER_CLASS = "min-h-[48px] sm:min-h-[40px] rounded-lg text-sm";

function validateCashDenoms(draft: AccountDraft, balance: number): string | null {
  if (draft.type !== "cash" || draft.denoms.length === 0) return null;
  const denomTotal = cashTotalFromDenominations(draft.denoms);
  if (denomTotal === balance) return null;
  return "El total del desglose debe coincidir con el saldo inicial para cuentas en efectivo.";
}

function validateClabe(draft: AccountDraft, digits: string): string | null {
  if (draft.type !== "bank" || !digits) return null;
  return /^[0-9]{18}$/.test(digits) ? null : "CLABE inválida. Debe contener 18 dígitos.";
}

function buildAccountPayload(draft: AccountDraft, name: string, bal: number): Omit<Account, "id"> {
  const digits = draft.clabe.replace(/\s+/g, "");
  const isBank = draft.type === "bank";
  return {
    name,
    type: draft.type,
    initialBalance: bal,
    currency: draft.currency,
    denominations: draft.denoms.length > 0 ? draft.denoms : undefined,
    clabe: isBank && digits ? digits : undefined,
    bank: isBank ? draft.bankName.trim() || undefined : undefined,
    holderName: isBank ? draft.holderName.trim() || undefined : undefined,
  };
}

function validateDraft(draft: AccountDraft): ValidationResult {
  const name = draft.name.trim();
  if (!name) return { ok: false, error: "Nombre requerido" };
  const bal = parseFloat(draft.initialBalance) || 0;
  const digits = draft.clabe.replace(/\s+/g, "");

  const error = validateCashDenoms(draft, bal) ?? validateClabe(draft, digits);
  if (error) return { ok: false, error };

  return { ok: true, payload: buildAccountPayload(draft, name, bal) };
}

function makeInitialDraft(
  initial: Account | null,
  defaultType: Account["type"],
): AccountDraft {
  if (!initial) {
    return {
      name: defaultType === "cash" ? "Efectivo" : "",
      type: defaultType,
      initialBalance: "0",
      currency: "MXN",
      denoms: [],
      clabe: "",
      bankName: "",
      holderName: "",
    };
  }
  return {
    name: initial.name,
    type: initial.type,
    initialBalance: String(initial.initialBalance ?? 0),
    currency: initial.currency ?? "MXN",
    denoms: initial.denominations ?? [],
    clabe: initial.clabe ?? "",
    bankName: initial.bank ?? "",
    holderName: initial.holderName ?? "",
  };
}

function useAccountDraft(initial: Account | null, defaultType: Account["type"]) {
  const [draft, setDraft] = useState<AccountDraft>(() => makeInitialDraft(initial, defaultType));

  const patch = (value: Partial<AccountDraft>) =>
    setDraft((prev) => ({ ...prev, ...value }));

  return { draft, patch };
}

function AccountNameTypeFields({
  draft,
  patch,
  hasCashAccount,
}: {
  draft: AccountDraft;
  patch: (value: Partial<AccountDraft>) => void;
  hasCashAccount: boolean;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="account-name" className="text-xs font-medium">
          Nombre de la cuenta
        </Label>
        <Input
          id="account-name"
          autoFocus
          autoComplete="off"
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
          placeholder="Ej. BBVA Débito"
          className={INPUT_CLASS}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="account-type" className="text-xs font-medium">
          Tipo de cuenta
        </Label>
        <Select
          value={draft.type}
          onValueChange={(value) => patch({ type: value as Account["type"] })}
        >
          <SelectTrigger id="account-type" className={SELECT_TRIGGER_CLASS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="bank">Cuenta bancaria</SelectItem>
            <SelectItem value="cash" disabled={hasCashAccount}>
              Efectivo {hasCashAccount ? "(Ya existe una)" : ""}
            </SelectItem>
            <SelectItem value="other">Otro</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <AccountMoneyFields draft={draft} patch={patch} />
    </>
  );
}

function AccountMoneyFields({
  draft,
  patch,
}: {
  draft: AccountDraft;
  patch: (value: Partial<AccountDraft>) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="account-balance" className="text-xs font-medium">
          Saldo inicial
        </Label>
        <Input
          id="account-balance"
          type="number"
          step="any"
          inputMode="decimal"
          value={draft.initialBalance}
          onChange={(e) => patch({ initialBalance: e.target.value })}
          className={`${INPUT_CLASS} font-mono-tabular`}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="account-currency" className="text-xs font-medium">
          Moneda
        </Label>
        <Input
          id="account-currency"
          autoComplete="off"
          value={draft.currency}
          onChange={(e) => patch({ currency: e.target.value })}
          className={INPUT_CLASS}
        />
      </div>
    </div>
  );
}

function BankFields({
  draft,
  patch,
}: {
  draft: AccountDraft;
  patch: (value: Partial<AccountDraft>) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="account-clabe" className="text-xs font-medium">
          CLABE interbancaria (opcional)
        </Label>
        <Input
          id="account-clabe"
          autoComplete="off"
          spellCheck={false}
          inputMode="numeric"
          value={draft.clabe}
          onChange={(e) => patch({ clabe: e.target.value })}
          placeholder="18 dígitos"
          className={`${INPUT_CLASS} font-mono-tabular`}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="account-bank" className="text-xs font-medium">
          Banco
        </Label>
        <Input
          id="account-bank"
          autoComplete="off"
          value={draft.bankName}
          onChange={(e) => patch({ bankName: e.target.value })}
          placeholder="Ej. Santander"
          className={INPUT_CLASS}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="account-holder" className="text-xs font-medium">
          Titular de la cuenta
        </Label>
        <Input
          id="account-holder"
          autoComplete="off"
          value={draft.holderName}
          onChange={(e) => patch({ holderName: e.target.value })}
          placeholder="Nombre del titular"
          className={INPUT_CLASS}
        />
      </div>
    </div>
  );
}

function AccountFormBody({
  initial,
  defaultType,
  accounts,
  onSave,
}: {
  initial: Account | null;
  defaultType: Account["type"];
  accounts: Account[];
  onSave: (data: Omit<Account, "id">) => Promise<void> | void;
}) {
  const { draft, patch } = useAccountDraft(initial, defaultType);
  const hasCashAccount = accounts.some(
    (account) => account.type === "cash" && account.id !== initial?.id,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = validateDraft(draft);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    await onSave(result.payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <AccountNameTypeFields draft={draft} patch={patch} hasCashAccount={hasCashAccount} />
      {draft.type === "cash" && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            Desglose de efectivo (opcional)
          </p>
          <DenominationsEditor
            value={draft.denoms}
            onChange={(denoms) => patch({ denoms })}
          />
        </div>
      )}
      {draft.type === "bank" && <BankFields draft={draft} patch={patch} />}
      <Button
        type="submit"
        className="w-full min-h-[48px] rounded-lg font-medium text-sm"
      >
        Guardar cuenta
      </Button>
    </form>
  );
}

export function AccountFormDialog({
  open,
  onOpenChange,
  accounts,
  initial,
  defaultType,
  onSave,
}: AccountFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-xl max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            {initial ? "Editar cuenta" : "Nueva cuenta"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Formulario para crear o actualizar una cuenta bancaria o de efectivo.
          </DialogDescription>
        </DialogHeader>
        <AccountFormBody
          key={initial ? `edit-${initial.id}` : `new-${defaultType}`}
          initial={initial}
          defaultType={defaultType}
          accounts={accounts}
          onSave={onSave}
        />
      </DialogContent>
    </Dialog>
  );
}
