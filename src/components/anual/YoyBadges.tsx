import { fmt, fmt2 } from "@/lib/finance";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

export function YoyBadge({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current === 0) return null;
  const diff = current - previous;
  const isPositive = diff >= 0;
  const pct =
    previous !== 0
      ? (diff / Math.abs(previous)) * 100
      : current !== 0
      ? current > 0
        ? 100
        : -100
      : 0;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono-tabular font-bold ${
        isPositive ? "bg-[#1F7A5A]/10 text-[#1F7A5A]" : "bg-[#C86446]/10 text-[#C86446]"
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
  const tone = isGood ? "text-[#1F7A5A]" : "text-[#C86446]";
  const pct =
    previous !== 0
      ? (diff / Math.abs(previous)) * 100
      : current !== 0
      ? current > 0
        ? 100
        : -100
      : 0;

  return (
    <div className="p-3 rounded-xl border border-[#E4E0D8]/60 dark:border-white/5 bg-[#FAF8F5] dark:bg-white/[0.02] font-mono-tabular">
      <span className="text-[10px] uppercase font-bold text-[#6E6A63] dark:text-[#8E8D8A] block">
        {label}
      </span>
      <p className="text-sm font-bold text-foreground mt-1">{fmt(current)}</p>
      <p className={`text-[11px] font-semibold mt-0.5 ${tone}`}>
        {diff === 0 ? "—" : diff > 0 ? "▲" : "▼"} {Math.abs(pct).toFixed(0)}%{" "}
        <span className="text-[#6E6A63] dark:text-[#8E8D8A] font-normal">· {fmt2(previous)}</span>
      </p>
    </div>
  );
}
