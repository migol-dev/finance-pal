import { useState, memo } from "react";
import { useFinance } from "@/store/finance-store";
import { MONTHS } from "@/lib/finance";
import { ChevronLeft, ChevronRight, Calendar as CalIcon } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";

export const MonthSwitcher = memo(function MonthSwitcher({ compact = false }: { compact?: boolean }) {
  const { activeYear, activeMonth, setActive, resetToToday } = useFinance();
  const [open, setOpen] = useState(false);

  const prev = () => {
    const m = activeMonth - 1;
    if (m < 0) setActive(activeYear - 1, 11);
    else setActive(activeYear, m);
  };
  const next = () => {
    const m = activeMonth + 1;
    if (m > 11) setActive(activeYear + 1, 0);
    else setActive(activeYear, m);
  };

  return (
    <>
      <div
        className={`inline-flex items-center gap-0.5 sm:gap-1 rounded-xl bg-card border border-border-subtle shrink-0 whitespace-nowrap ${
          compact ? "px-0.5 py-0.5" : "px-1 sm:px-1.5 py-0.5 sm:py-1"
        }`}
      >
        <button
          type="button"
          onClick={prev}
          className={`size-9 sm:size-9 min-w-[36px] min-h-[40px] sm:min-h-[36px] rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors duration-200 ${EASE} motion-reduce:transition-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
          aria-label="Mes anterior"
        >
          <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`${MONTHS[activeMonth]} ${activeYear}`}
          className={`px-1.5 sm:px-3 h-10 sm:h-9 rounded-lg hover:bg-muted text-xs font-semibold font-mono-tabular flex items-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors duration-200 ${EASE} motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
        >
          <CalIcon className="size-3.5 text-primary hidden sm:inline shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="sm:hidden">
            {MONTHS[activeMonth].slice(0, 3)} &apos;{String(activeYear).slice(-2)}
          </span>
          <span className="hidden sm:inline">
            {MONTHS[activeMonth]} {activeYear}
          </span>
        </button>
        <button
          type="button"
          onClick={next}
          className={`size-9 sm:size-9 min-w-[36px] min-h-[40px] sm:min-h-[36px] rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors duration-200 ${EASE} motion-reduce:transition-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
          aria-label="Mes siguiente"
        >
          <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-xl w-[calc(100%-1.5rem)] max-w-xs p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Selecciona un periodo</DialogTitle>
          </DialogHeader>
          <DialogDescription className="sr-only">Selector de mes y año</DialogDescription>
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              aria-label="Año anterior"
              onClick={() => setActive(activeYear - 1, activeMonth)}
              className={`size-11 rounded-lg bg-surface-subtle hover:bg-primary/10 transition-colors duration-200 ${EASE} motion-reduce:transition-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
            >
              <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <p className="text-2xl font-semibold font-display font-mono-tabular">{activeYear}</p>
            <button
              type="button"
              aria-label="Año siguiente"
              onClick={() => setActive(activeYear + 1, activeMonth)}
              className={`size-11 rounded-lg bg-surface-subtle hover:bg-primary/10 transition-colors duration-200 ${EASE} motion-reduce:transition-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
            >
              <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {MONTHS.map((m, i) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setActive(activeYear, i);
                  setOpen(false);
                }}
                className={`min-h-[48px] rounded-lg text-sm font-semibold transition-colors duration-200 ${EASE} motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  i === activeMonth
                    ? "bg-primary text-primary-foreground"
                    : "bg-surface-subtle text-muted-foreground hover:bg-primary/10 hover:text-foreground"
                }`}
              >
                {m.slice(0, 3)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              resetToToday();
              setOpen(false);
            }}
            className="mt-2 text-xs font-semibold text-primary underline min-h-[48px] sm:min-h-[36px] flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
          >
            Ir al mes actual
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
});
