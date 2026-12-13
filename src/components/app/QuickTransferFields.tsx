import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AppIcon } from "@/components/icons/AppIcon";
import type { Account } from "@/lib/finance";

interface QuickTransferFieldsProps {
  accounts: Account[];
  fromId: string;
  toId: string;
  onFromChange: (id: string) => void;
  onToChange: (id: string) => void;
}

function accountIconName(type: Account["type"]) {
  if (type === "cash") return "cash";
  if (type === "bank") return "bank";
  return "wallet";
}

export function QuickTransferFields({
  accounts,
  fromId,
  toId,
  onFromChange,
  onToChange,
}: QuickTransferFieldsProps) {
  const destOptions = accounts.filter((a) => a.id !== fromId);

  return (
    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5" data-testid="quick-transfer-fields">
      <div className="space-y-1">
        <label
          htmlFor="quick-tx-from-account"
          className="text-[11px] font-semibold text-muted-foreground tracking-wide uppercase"
        >
          Cuenta origen
        </label>
        <Select value={fromId} onValueChange={onFromChange}>
          <SelectTrigger
            id="quick-tx-from-account"
            aria-label="Cuenta origen"
            className="h-10 text-xs bg-background/50 border-border truncate"
          >
            <SelectValue placeholder="Cuenta origen" />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((acc) => (
              <SelectItem key={acc.id} value={acc.id} className="text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <AppIcon name={accountIconName(acc.type)} className="size-3.5 text-muted-foreground" />
                  <span>{acc.name}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="quick-tx-to-account"
          className="text-[11px] font-semibold text-muted-foreground tracking-wide uppercase"
        >
          Cuenta destino
        </label>
        <Select value={toId} onValueChange={onToChange} disabled={destOptions.length === 0}>
          <SelectTrigger
            id="quick-tx-to-account"
            aria-label="Cuenta destino"
            className="h-10 text-xs bg-background/50 border-border truncate"
          >
            <SelectValue placeholder="Cuenta destino" />
          </SelectTrigger>
          <SelectContent>
            {destOptions.map((acc) => (
              <SelectItem key={acc.id} value={acc.id} className="text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <AppIcon name={accountIconName(acc.type)} className="size-3.5 text-muted-foreground" />
                  <span>{acc.name}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
