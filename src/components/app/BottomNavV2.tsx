import { memo, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { MoreHorizontal, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "@/lib/framer";
import { useQuickTxModal } from "@/store/ui-quick-tx-store";
import {
  MOBILE_DOCK_LEFT,
  MOBILE_DOCK_RIGHT,
  MORE_SHEET_GROUPS,
  type NavItem,
} from "./nav-items";
import { MoreNavSheet } from "./MoreNavSheet";

const DOCK_LINK_CLASS =
  "relative flex-1 min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-lg text-[11px] font-medium transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const MORE_ROUTES = MORE_SHEET_GROUPS.flatMap((group) => group.items.map((item) => item.to));

function DockLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      aria-label={item.label}
      className={({ isActive }) =>
        cn(
          DOCK_LINK_CLASS,
          isActive
            ? "text-primary"
            : "text-muted-foreground hover:text-foreground active:scale-95"
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="activeNavV2"
              className="absolute inset-0 bg-primary/10 rounded-lg"
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
            />
          )}
          <Icon
            className={cn("size-5 relative z-10", isActive && "text-primary")}
            strokeWidth={isActive ? 2 : 1.75}
            aria-hidden="true"
          />
          <span className="relative z-10 text-[11px] tracking-[-0.025em] font-medium text-center leading-tight whitespace-nowrap">
            {item.label}
          </span>
        </>
      )}
    </NavLink>
  );
}

export const BottomNavV2 = memo(function BottomNavV2() {
  const openQuickTx = useQuickTxModal((s) => s.openQuickTx);
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  const isMoreActive = MORE_ROUTES.some(
    (route) => location.pathname === route || location.pathname.startsWith(`${route}/`)
  );

  return (
    <>
      <nav
        aria-label="Navegación principal inferior v2"
        className="fixed bottom-0 inset-x-0 z-50 safe-bottom lg:hidden"
      >
        <div className="mx-auto max-w-lg px-2 sm:px-3 pb-2 sm:pb-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="bg-card/95 backdrop-blur-md rounded-xl border border-border shadow-lg flex items-center justify-around px-1 py-1"
          >
            {MOBILE_DOCK_LEFT.map((item) => (
              <DockLink key={item.to} item={item} />
            ))}

            <div className="relative -mt-5 px-1 shrink-0">
              <button
                type="button"
                onClick={() => openQuickTx("expense")}
                aria-label="Registrar movimiento rápido"
                className="size-12 min-h-[48px] min-w-[48px] rounded-full bg-primary text-primary-foreground shadow-md flex items-center justify-center active:scale-90 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] border-2 border-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <Plus className="size-6 text-primary-foreground" strokeWidth={2.5} aria-hidden="true" />
              </button>
            </div>

            {MOBILE_DOCK_RIGHT.map((item) => (
              <DockLink key={item.to} item={item} />
            ))}

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Más"
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={cn(
                DOCK_LINK_CLASS,
                isMoreActive
                  ? "text-primary bg-primary/10"
                  : "text-muted-foreground hover:text-foreground active:scale-95"
              )}
            >
              <MoreHorizontal
                className={cn("size-5", isMoreActive && "text-primary")}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="text-[11px] tracking-[-0.025em] font-medium leading-tight">Más</span>
            </button>
          </motion.div>
        </div>
      </nav>

      <MoreNavSheet open={moreOpen} onOpenChange={setMoreOpen} />
    </>
  );
});
