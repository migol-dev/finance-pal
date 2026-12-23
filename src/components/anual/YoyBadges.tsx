import { fmt, fmt2 } from "@/lib/finance";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

export function YoyBadge({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current === 0) return null;
  if (previous === 0) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono-tabular font-bold bg-muted text-muted-foreground">
        Nuevo
      </span>
    );
  }
  const diff = current - previous;
  const isPositive = diff >= 0;
  const pct = (diff / Math.abs(previous)) * 100;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono-tabular font-bold ${
        isPositive ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
      }`}
    >
      {isPositive ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
      {isPositive ? "+" : ""}
      {pct.toFixed(0)}%
    </span>
  );
}

export function YoyTile({
  label,
  current,
  previous,
  positiveIsGood,
}: {
  label: string;
  current: number;
  previous: number;
  positiveIsGood: boolean;
}) {
  const diff = current - previous;
  const isGood = positiveIsGood ? diff >= 0 : diff <= 0;
  const tone = previous === 0 && current !== 0 ? "text-muted-foreground" : isGood ? "text-success" : "text-destructive";
  const pct = previous !== 0 ? (diff / Math.abs(previous)) * 100 : 0;

  return (
    <div className="p-3 rounded-xl border border-border-subtle bg-surface-subtle font-mono-tabular">
      <span className="text-[10px] uppercase font-bold text-muted-foreground block">
        {label}
      </span>
      <p className="text-sm font-bold text-foreground mt-1">{fmt(current)}</p>
      <p className={`text-[11px] font-semibold mt-0.5 ${tone}`}>
        {previous === 0 && current !== 0 ? (
          "Sin base"
        ) : (
          <>
            {diff === 0 ? "—" : diff > 0 ? "▲" : "▼"} {Math.abs(pct).toFixed(0)}%
          </>
        )}{" "}
        <span className="text-muted-foreground font-normal">· {fmt2(previous)}</span>
      </p>
    </div>
  );
}
