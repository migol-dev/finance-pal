import { memo, useState } from "react";
import { useLocation } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { MORE_SHEET_GROUPS } from "./nav-items";
import { MoreNavSheet } from "./MoreNavSheet";

interface HeaderMoreButtonProps {
  className?: string;
}

const MORE_ROUTES = MORE_SHEET_GROUPS.flatMap((group) => group.items.map((item) => item.to));

/**
 * Disparador secundario del menú "Más opciones" para cabeceras heredadas
 * mientras migran a `PageHeader`.
 */
export const HeaderMoreButton = memo(function HeaderMoreButton({
  className,
}: HeaderMoreButtonProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  const isMoreActive = MORE_ROUTES.some(
    (route) => location.pathname === route || location.pathname.startsWith(`${route}/`)
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setMoreOpen(true)}
        aria-label="Más opciones"
        aria-expanded={moreOpen}
        aria-haspopup="dialog"
        title="Más opciones"
        data-testid="header-more-button"
        className={cn(
          "lg:hidden relative size-11 min-h-[48px] min-w-[48px] rounded-lg border border-border bg-card hover:bg-muted/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          isMoreActive && "border-primary/40 bg-primary/10 text-primary",
          className
        )}
      >
        <MoreHorizontal className="size-4" strokeWidth={1.75} aria-hidden="true" />
        {isMoreActive && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 size-1.5 rounded-full bg-primary"
          />
        )}
      </button>

      <MoreNavSheet open={moreOpen} onOpenChange={setMoreOpen} />
    </>
  );
});
