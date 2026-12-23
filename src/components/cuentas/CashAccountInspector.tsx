import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Copy, PieChart } from "lucide-react";
import { toast } from "sonner";
import DenominationsEditor from "@/components/ui/DenominationsEditor";
import { DonutChart } from "@/components/charts/DonutChart";
import { Button } from "@/components/ui/button";
import { useFinanceData } from "@/hooks/useFinanceData";
import {
  cashTotalFromDenominations,
  fmt,
  type Account,
  type Denomination,
} from "@/lib/finance";
import { computeDenominationsDistribution } from "@/lib/distribution";
import { cn } from "@/lib/utils";

function ClabeBlock({ clabe, accountName }: { clabe: string; accountName: string }) {
  const [copied, setCopied] = useState(false);
  const digits = clabe.replace(/\s+/g, "");

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(digits);
      setCopied(true);
      toast.success("CLABE copiada");
    } catch {
      toast.error("No se pudo copiar la CLABE");
    }
  };

  return (
    <div className="py-4 border-t border-border-subtle space-y-2">
      <p className="text-xs font-medium text-muted-foreground">CLABE interbancaria</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-mono-tabular tracking-wide text-foreground break-all">
          {digits}
        </span>
        <Button
          type="button"
          variant="outline"
          onClick={handleCopy}
          aria-label={`Copiar CLABE de ${accountName}`}
          className="min-h-[48px] sm:min-h-[36px] rounded-lg text-xs font-medium gap-2 shrink-0"
        >
          <Copy className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          {copied ? "Copiada" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}

export function BankMeta({ account }: { account: Account }) {
  return (
    <>
      {account.bank && (
        <div className="py-3 border-t border-border-subtle">
          <p className="text-xs font-medium text-muted-foreground">Banco</p>
          <p className="text-sm text-foreground mt-1">{account.bank}</p>
        </div>
      )}
      {account.holderName && (
        <div className="py-3 border-t border-border-subtle">
          <p className="text-xs font-medium text-muted-foreground">Titular</p>
          <p className="text-sm text-foreground mt-1">{account.holderName}</p>
        </div>
      )}
      {account.clabe && <ClabeBlock clabe={account.clabe} accountName={account.name} />}
    </>
  );
}

function CashDistribution({ denominations }: { denominations: Denomination[] }) {
  const [open, setOpen] = useState(false);
  const distribution = useMemo(
    () => computeDenominationsDistribution(denominations),
    [denominations],
  );

  if (distribution.slices.length === 0) return null;

  return (
    <div className="border-t border-border-subtle pt-3">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full min-h-[48px] sm:min-h-[40px] flex items-center justify-between gap-2 text-left text-xs font-medium text-muted-foreground hover:text-foreground transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="inline-flex items-center gap-2">
          <PieChart className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Mostrar distribución en gráfico</span>
          <span className="font-mono-tabular">({distribution.totalPieces} pzas)</span>
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            open && "rotate-180",
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="pt-3">
          <DonutChart
            slices={distribution.slices}
            total={distribution.total}
            totalLabel="Total en efectivo"
            ariaLabel="Distribución de efectivo por denominación"
          />
        </div>
      )}
    </div>
  );
}

export function CashBreakdown({
  account,
  balance,
}: {
  account: Account;
  balance: number;
}) {
  const { updateAccount } = useFinanceData();
  const [denoms, setDenoms] = useState<Denomination[]>(account.denominations ?? []);
  const total = denoms.length > 0 ? cashTotalFromDenominations(denoms) : 0;
  const matchesBalance =
    denoms.length === 0 || Math.round(total * 100) === Math.round(balance * 100);

  const handleSave = async () => {
    if (!matchesBalance) {
      toast.error("El total del desglose no coincide con el saldo disponible.");
      return;
    }
    try {
      await updateAccount(account.id, {
        denominations: denoms.length > 0 ? denoms : undefined,
      });
      toast.success("Arqueo guardado");
    } catch {
      toast.error("No se pudo guardar el arqueo");
    }
  };

  return (
    <div className="py-4 border-t border-border-subtle space-y-3">
      <div>
        <p className="text-sm font-semibold text-foreground">Arqueo de efectivo en vivo</p>
        <p className="text-xs text-muted-foreground mt-0.5 font-mono-tabular">
          Saldo disponible: {fmt(balance)} · Total contado: {fmt(total)}
        </p>
      </div>
      <DenominationsEditor value={denoms} onChange={setDenoms} />
      {!matchesBalance && denoms.length > 0 && (
        <p role="alert" className="text-xs text-destructive">
          El total contado difiere del saldo disponible ({fmt(balance - total)} de diferencia).
        </p>
      )}
      <CashDistribution denominations={denoms} />
      <Button
        type="button"
        onClick={handleSave}
        className="w-full min-h-[48px] rounded-lg text-sm font-medium"
      >
        Guardar arqueo
      </Button>
    </div>
  );
}
