import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Account, Goal, Transaction, fmt, fmtDate, fromCents } from "@/lib/finance";
import { resolveIconId } from "@/lib/icon-ids";
import { normalizeUrl } from "@/pages/metas/types";
import { IconDisplay } from "@/components/app/IconDisplay";
import { ExpandableText } from "@/components/app/ExpandableText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Pencil,
  Pin,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { getGoalProgress, localDateNow } from "./goal-helpers";
import { GoalExpensesList } from "./GoalExpensesList";
import { PinToHomeButton } from "@/components/widgets/PinToHomeButton";

interface GoalInspectorContentProps {
  goal: Goal;
  goals?: Goal[];
  accounts: Account[];
  transactions?: Transaction[];
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
  onContribute: (amount: number, date: string, accountId?: string) => Promise<void>;
  onOpenSpend?: () => void;
  onOpenFinalize?: () => void;
  onReopen?: () => Promise<void>;
}

function SurplusDispositionNotice({
  goal,
  goals,
  accounts,
}: {
  goal: Goal;
  goals: Goal[];
  accounts: Account[];
}) {
  const dispositions = goal.surplusDispositions ?? [];
  if (dispositions.length === 0) return null;

  return (
    <div className="space-y-1">
      {dispositions.map((d) => {
        const amountLabel = fmt(fromCents(d.amountCents));
        if (d.kind === "transfer_to_goal") {
          const targetName = goals.find((g) => g.id === d.targetGoalId)?.name ?? "otra meta";
          return (
            <p
              key={d.id}
              className="rounded-lg bg-surface-subtle border border-border-subtle px-2.5 py-2 text-[11px] text-muted-foreground"
            >
              Sobrante de{" "}
              <span className="font-mono-tabular font-semibold text-foreground">{amountLabel}</span>{" "}
              transferido a <span className="font-semibold text-foreground">{targetName}</span>.
            </p>
          );
        }
        const accountName = accounts.find((a) => a.id === d.accountId)?.name ?? "tu cuenta disponible";
        return (
          <p
            key={d.id}
            className="rounded-lg bg-surface-subtle border border-border-subtle px-2.5 py-2 text-[11px] text-muted-foreground"
          >
            Sobrante de{" "}
            <span className="font-mono-tabular font-semibold text-foreground">{amountLabel}</span>{" "}
            devuelto a <span className="font-semibold text-foreground">{accountName}</span>.
          </p>
        );
      })}
    </div>
  );
}

export function GoalInspectorContent({
  goal,
  goals = [],
  accounts,
  transactions = [],
  onClose,
  onEdit,
  onDelete,
  onTogglePin,
  onContribute,
  onOpenSpend,
  onOpenFinalize,
  onReopen,
}: GoalInspectorContentProps) {
  const {
    pct,
    remaining,
    completed,
    lifecycle,
    pool,
    availableAmount,
    spentAmount,
    pace,
    milestones,
  } = getGoalProgress(goal, transactions, accounts);
  const purchaseUrl = normalizeUrl(goal.purchaseUrl);

  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(localDateNow());
  const [accountId, setAccountId] = useState<string | undefined>(accounts[0]?.id);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [historyTab, setHistoryTab] = useState<"expenses" | "contributions">(
    pool.linkedExpenses.length > 0 ? "expenses" : "contributions",
  );
  const [showExtraSaving, setShowExtraSaving] = useState(false);
  const prevExpenseCountRef = useRef(pool.linkedExpenses.length);

  useEffect(() => {
    if (pool.linkedExpenses.length > prevExpenseCountRef.current) {
      setHistoryTab("expenses");
    }
    prevExpenseCountRef.current = pool.linkedExpenses.length;
  }, [pool.linkedExpenses.length]);

  useEffect(() => {
    if (!accountId && accounts.length > 0) {
      setAccountId(accounts[0].id);
    }
  }, [accounts, accountId]);

  const handleQuickAdd = (delta: number) => {
    const cur = parseFloat(amount) || 0;
    setAmount(String(cur + delta));
  };

  const handleContributeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const a = parseFloat(amount);
    if (!Number.isFinite(a) || a <= 0 || a > 1e12) {
      toast.error("Ingresa un monto válido para aportar");
      return;
    }

    setIsSubmitting(true);
    try {
      await onContribute(a, new Date(`${date}T12:00:00`).toISOString(), accountId || undefined);
      toast.success(`¡Aportación de ${fmt(a)} registrada!`);
      setAmount("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al registrar la aportación");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-border-subtle bg-card p-5 shadow-xs space-y-5">
      <div className="pb-3 border-b border-border-subtle space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <IconDisplay
              icon={goal.icon ?? { kind: "icon", value: resolveIconId(goal.emoji, "target") }}
              size="md"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTogglePin}
              aria-label={goal.pinned ? "Desfijar meta" : "Fijar meta al inicio"}
              className={`size-9 sm:size-8 rounded-lg flex items-center justify-center transition ${
                goal.pinned
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
              title={goal.pinned ? "Desfijar meta" : "Fijar meta al inicio"}
            >
              <Pin className={`size-3.5 ${goal.pinned ? "fill-primary" : ""}`} />
            </button>
            <Button size="sm" variant="outline" onClick={onEdit} className="h-9 sm:h-8 text-xs rounded-lg gap-1 px-2.5">
              <Pencil className="size-3" strokeWidth={1.5} />
              <span>Editar</span>
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel"
              className="size-9 sm:size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition"
              title="Cerrar panel"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <h3 className="font-semibold text-lg sm:text-xl font-bold tracking-tight text-foreground line-clamp-2 break-words leading-snug">
          {goal.name}
        </h3>
        {purchaseUrl && (
          <a
            href={purchaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline whitespace-nowrap"
          >
            <ExternalLink className="size-3.5 shrink-0" strokeWidth={1.5} />
            <span>Ver producto</span>
          </a>
        )}
      </div>

      {goal.description?.trim() && (
        <div className="pb-3 border-b border-border-subtle">
          <ExpandableText
            text={goal.description}
            className="text-xs leading-relaxed text-muted-foreground"
            buttonClassName="text-primary hover:underline"
          />
        </div>
      )}

      <div className="p-4 rounded-xl bg-muted/40 border border-border-subtle space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-muted-foreground font-medium">
            {lifecycle === "active" ? "Ahorrado" : "Disponible para gastar"}
          </span>
          <span className="text-2xl font-bold font-mono-tabular tracking-tight text-foreground">
            {fmt(lifecycle === "active" ? goal.saved : availableAmount)}
          </span>
        </div>
        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <div
            style={{ width: `${pct}%` }}
            className={`h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              completed ? "bg-success" : "bg-primary"
            }`}
          />
        </div>
        <div className="flex justify-between text-[11px] text-muted-foreground pt-1">
          <span>
            {lifecycle === "active" ? "Objetivo: " : "Ahorrado total: "}
            <span className="font-mono-tabular font-medium text-foreground">
              {fmt(lifecycle === "active" ? goal.target : goal.saved)}
            </span>
          </span>
          <span>
            {lifecycle === "active" ? (
              <>
                Falta: <span className="font-mono-tabular font-medium text-foreground">{fmt(remaining)}</span> (
                {pct.toFixed(0)}%)
              </>
            ) : (
              <>
                Gastado: <span className="font-mono-tabular font-medium text-foreground">{fmt(spentAmount)}</span>
              </>
            )}
          </span>
        </div>
      </div>

      {lifecycle === "ready" && (onOpenSpend || onOpenFinalize) && (
        <div className="space-y-2 py-3 border-y border-border-subtle">
          <p className="text-[11px] uppercase tracking-wider font-bold text-success flex items-center gap-1.5">
            <ShoppingBag className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{availableAmount <= 0.005 ? "Saldo agotado · cerrar meta" : "Usar ahorro de la meta"}</span>
          </p>
          <SurplusDispositionNotice goal={goal} goals={goals} accounts={accounts} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {onOpenSpend && (
              <Button
                type="button"
                variant={availableAmount <= 0.005 ? "outline" : "default"}
                onClick={onOpenSpend}
                className="min-h-[48px] sm:min-h-[40px] rounded-lg text-xs font-medium active:scale-[0.98]"
              >
                Registrar gasto de meta
              </Button>
            )}
            {onOpenFinalize && (
              <Button
                type="button"
                variant={availableAmount <= 0.005 ? "default" : "outline"}
                onClick={onOpenFinalize}
                className="min-h-[48px] sm:min-h-[40px] rounded-lg text-xs font-medium"
              >
                Finalizar meta
              </Button>
            )}
          </div>
        </div>
      )}

      {lifecycle === "finalized" && (
        <div className="space-y-2 py-3 border-y border-border-subtle">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
              <CheckCircle2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Meta cumplida y finalizada
            </span>
            {onReopen && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void onReopen()}
                className="min-h-[44px] sm:min-h-[36px] text-xs rounded-lg gap-1"
              >
                <RotateCcw className="size-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Reabrir meta</span>
              </Button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Gastaste <span className="font-mono-tabular font-medium text-foreground">{fmt(spentAmount)}</span> de los{" "}
            <span className="font-mono-tabular font-medium text-foreground">{fmt(goal.saved)}</span> ahorrados.
          </p>
          <SurplusDispositionNotice goal={goal} goals={goals} accounts={accounts} />
        </div>
      )}

      <div className="space-y-2">
        <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1.5">
          <Target className="size-3.5 text-primary" />
          Hitos del Sueño
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {milestones.map((m) => (
            <div
              key={m.label}
              className={`p-2 rounded-xl border text-center transition ${
                m.reached
                  ? "bg-success/10 border-success/20 text-success"
                  : "bg-muted/20 border-border-subtle text-muted-foreground"
              }`}
            >
              <div className="flex items-center justify-center gap-1 mb-0.5">
                <span className="text-xs font-bold font-mono-tabular">{m.label}</span>
                {m.reached && <CheckCircle2 className="size-2.5 text-success" />}
              </div>
              <span className="text-[10px] font-mono-tabular block truncate">{fmt(m.value)}</span>
            </div>
          ))}
        </div>
      </div>

      {!completed && pace && (
        <div className="p-3.5 rounded-xl bg-warning/10 border border-warning/20 space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-warning font-semibold">
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" />{" "}
              {pace.overdue ? "Fecha límite vencida" : "Ahorro mensual sugerido"}
              <span className="sr-only">Ritmo de Ahorro</span>
            </span>
            {!pace.overdue && (
              <span className="font-mono-tabular text-sm">{fmt(pace.perMonth)}/mes</span>
            )}
          </div>
          {!pace.overdue && (
            <div className="flex items-center justify-between text-[11px] text-warning/80">
              <span>
                Ahorro semanal sugerido: <span className="font-mono-tabular font-medium">{fmt(pace.perWeek)}</span>
              </span>
              <span>
                Días restantes: <span className="font-mono-tabular font-medium">{pace.days}d</span>
              </span>
            </div>
          )}
        </div>
      )}

      {lifecycle === "ready" ? (
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={showExtraSaving}
            onClick={() => setShowExtraSaving((prev) => !prev)}
            className="flex min-h-[40px] w-full items-center justify-between text-[11px] uppercase tracking-wider font-bold text-muted-foreground hover:text-foreground"
          >
            <span className="flex items-center gap-1">
              <Sparkles className="size-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
              Agregar ahorro extra
            </span>
            <ChevronDown
              className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${showExtraSaving ? "rotate-180" : ""}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
          {showExtraSaving && (
            <form onSubmit={handleContributeSubmit} className="space-y-3 pt-1">
              <div className="grid grid-cols-4 gap-1.5">
                {[100, 250, 500, 1000].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleQuickAdd(d)}
                    className="py-1 px-2 rounded-lg text-xs font-mono-tabular font-semibold border border-border-subtle bg-muted/30 hover:bg-muted/70 active:scale-95 transition text-foreground"
                  >
                    +{d}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[11px]">Monto a aportar</Label>
                  <Input
                    type="number"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="h-9 font-mono-tabular text-sm font-semibold rounded-lg"
                  />
                </div>
                <div>
                  <Label className="text-[11px]">Cuenta origen</Label>
                  <Select value={accountId} onValueChange={setAccountId}>
                    <SelectTrigger className="h-9 text-xs rounded-lg">
                      <SelectValue placeholder="Seleccionar" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts
                        .filter((a) => a.type !== "credit_card")
                        .map((a) => (
                          <SelectItem key={a.id} value={a.id} className="text-xs">
                            {a.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex gap-2 items-center">
                <div className="flex-1">
                  <Label className="text-[11px]">Fecha</Label>
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-9 text-xs rounded-lg"
                  />
                </div>
                <div className="flex-1 pt-4">
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-9 rounded-lg text-primary-foreground font-medium text-xs border-0"
                  >
                    {isSubmitting ? "Aportando..." : "Aportar ahora"}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      ) : lifecycle === "active" ? (
      <form onSubmit={handleContributeSubmit} className="space-y-3 pt-1">
        <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
          <Sparkles className="size-3.5 text-primary" />
          Aportación Rápida
        </span>

        <div className="grid grid-cols-4 gap-1.5">
          {[100, 250, 500, 1000].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleQuickAdd(d)}
              className="py-1 px-2 rounded-lg text-xs font-mono-tabular font-semibold border border-border-subtle bg-muted/30 hover:bg-muted/70 active:scale-95 transition text-foreground"
            >
              +{d}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-[11px]">Monto a aportar</Label>
            <Input
              type="number"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="h-9 font-mono-tabular text-sm font-semibold rounded-lg"
            />
          </div>
          <div>
            <Label className="text-[11px]">Cuenta origen</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger className="h-9 text-xs rounded-lg">
                <SelectValue placeholder="Seleccionar" />
              </SelectTrigger>
              <SelectContent>
                {accounts
                  .filter((a) => a.type !== "credit_card")
                  .map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      {a.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex gap-2 items-center">
          <div className="flex-1">
            <Label className="text-[11px]">Fecha</Label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-9 text-xs rounded-lg"
            />
          </div>
          <div className="flex-1 pt-4">
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-9 rounded-lg text-primary-foreground font-medium text-xs border-0"
            >
              {isSubmitting ? "Aportando..." : "Aportar ahora"}
            </Button>
          </div>
        </div>
      </form>
      ) : null}

      <div className="space-y-2 pt-2 border-t border-border-subtle">
        <div className="flex items-center gap-4 border-b border-border-subtle text-xs">
          <button
            type="button"
            onClick={() => setHistoryTab("expenses")}
            className={`pb-2 font-semibold border-b-2 transition-colors ${
              historyTab === "expenses"
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Compras ({pool.linkedExpenses.length})
          </button>
          <button
            type="button"
            onClick={() => setHistoryTab("contributions")}
            className={`pb-2 font-semibold border-b-2 transition-colors ${
              historyTab === "contributions"
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Aportaciones ({(goal.contributions ?? []).length})
          </button>
        </div>

        {historyTab === "expenses" ? (
          <GoalExpensesList expenses={pool.linkedExpenses} accounts={accounts} />
        ) : !goal.contributions || goal.contributions.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4 bg-muted/20 rounded-xl">
            Sin aportaciones registradas aún
          </p>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {goal.contributions
              .slice()
              .reverse()
              .map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-muted/30 border border-border-subtle"
                >
                  <div>
                    <p className="text-xs font-bold font-mono-tabular text-foreground">+{fmt(c.amount)}</p>
                    <p className="text-[10px] text-muted-foreground">{fmtDate(c.date)}</p>
                  </div>
                  <span className="text-[10px] text-success font-semibold bg-success/10 px-2 py-0.5 rounded-md">
                    {c.sourceGoalId ? "Sobrante" : "Aporte"}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-border-subtle space-y-2">
        <PinToHomeButton
          family="goal_spotlight"
          presetConfig={{ targetGoalIds: [goal.id] }}
          label="Fijar meta en pantalla principal"
          className="w-full justify-center"
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="w-full h-8 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 rounded-lg justify-center"
        >
          <Trash2 className="size-3.5 mr-1.5" />
          <span>Eliminar meta de ahorro</span>
        </Button>
      </div>
    </div>
  );
}
