import { useState, memo } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Moon,
  Monitor,
  Search,
  Plus,
  PanelLeftClose,
  PanelLeft,
  Settings,
  Sun,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "@/lib/framer";
import { useFinance } from "@/store/finance-store";
import { useSystemTheme } from "@/hooks/useSystemTheme";
import { isSupabaseEnabled } from "@/lib/supabase";
import { SyncIndicator } from "./SyncIndicator";
import { BrandLogo } from "./BrandLogo";
import { useQuickTxModal } from "@/store/ui-quick-tx-store";
import { DESKTOP_NAV_GROUPS, type NavItem } from "./nav-items";

function isRouteActive(pathname: string, to: string) {
  return pathname === to || (to !== "/" && pathname.startsWith(`${to}/`));
}

function SidebarLink({
  item,
  isCollapsed,
  active,
  layoutId,
}: {
  item: NavItem;
  isCollapsed: boolean;
  active: boolean;
  layoutId?: string;
}) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      title={isCollapsed ? item.label : undefined}
      aria-label={isCollapsed ? item.label : undefined}
      className={cn(
        "relative flex items-center gap-3 min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        isCollapsed ? "justify-center px-0" : "",
        active
          ? "text-primary"
          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
      )}
    >
      {active && layoutId && (
        <motion.span
          layoutId={layoutId}
          className="absolute inset-0 bg-primary/10 rounded-lg"
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
        />
      )}
      <Icon
        className={cn("size-4 relative z-10 shrink-0", active && "text-primary")}
        strokeWidth={active ? 2 : 1.75}
        aria-hidden="true"
      />
      {!isCollapsed && <span className="relative z-10 truncate">{item.label}</span>}
    </NavLink>
  );
}

export const DesktopSidebarV2 = memo(function DesktopSidebarV2() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const location = useLocation();

  const { themePreference, resolvedTheme } = useSystemTheme();
  const toggleTheme = useFinance((s) => s.toggleTheme);
  const profile = useFinance((s) => s.profile);
  const openQuickTx = useQuickTxModal((s) => s.openQuickTx);

  const triggerCommandPalette = () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }));
  };

  const themeIcon =
    themePreference === "system" ? (
      <Monitor className="size-4" strokeWidth={1.75} aria-hidden="true" />
    ) : resolvedTheme === "dark" ? (
      <Moon className="size-4" strokeWidth={1.75} aria-hidden="true" />
    ) : (
      <Sun className="size-4" strokeWidth={1.75} aria-hidden="true" />
    );

  const themeLabel =
    themePreference === "system" ? "Sistema" : resolvedTheme === "dark" ? "Oscuro" : "Claro";

  return (
    <aside
      aria-label="Navegación lateral de escritorio v2"
      className={cn(
        "hidden lg:flex lg:flex-col lg:h-screen lg:shrink-0 lg:border-r lg:border-border-subtle lg:bg-surface-subtle z-40 select-none transition-[width,padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        isCollapsed ? "lg:w-[72px] lg:p-3" : "lg:w-[256px] xl:w-[264px] lg:p-4"
      )}
    >
      <div className="flex items-center justify-between mb-5 px-1">
        <div className="overflow-hidden">
          <BrandLogo
            size={isCollapsed ? "sm" : "md"}
            withText={!isCollapsed}
            subtitle={!isCollapsed ? profile?.name || "Finanzas Personales" : undefined}
          />
        </div>
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            className="size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center justify-center transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Colapsar barra lateral"
            title="Colapsar barra lateral"
          >
            <PanelLeftClose className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mb-3">
        <button
          type="button"
          onClick={triggerCommandPalette}
          className={cn(
            "w-full flex items-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            isCollapsed ? "justify-center h-10 p-0" : "justify-between min-h-[40px] px-3"
          )}
          title={isCollapsed ? "Buscar o comandos (⌘K)" : undefined}
          aria-label="Buscar o comandos (⌘K)"
        >
          <span className="flex items-center gap-3 min-w-0">
            <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {!isCollapsed && <span className="truncate">Buscar...</span>}
          </span>
          {!isCollapsed && (
            <kbd className="inline-flex items-center justify-center h-5 px-1.5 rounded-md font-mono-tabular text-[10px] font-medium leading-none bg-muted text-muted-foreground border border-border-subtle shrink-0">
              ⌘K
            </kbd>
          )}
        </button>
      </div>

      <div className="mb-4">
        <button
          type="button"
          onClick={() => openQuickTx("expense")}
          className={cn(
            "w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground font-semibold text-xs hover:bg-primary/90 active:scale-[0.98] transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
            isCollapsed ? "px-0" : "px-3"
          )}
          title={isCollapsed ? "Registrar nuevo movimiento" : undefined}
          aria-label="Registrar nuevo movimiento"
        >
          <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
          {!isCollapsed && <span>Nuevo Movimiento</span>}
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto no-scrollbar">
        {DESKTOP_NAV_GROUPS.map((group) => (
          <section key={group.id} aria-label={group.label} className="space-y-1">
            {!isCollapsed && (
              <h2 className="px-3 pb-1 text-[11px] font-semibold text-muted-foreground">
                {group.label}
              </h2>
            )}
            {group.items.map((item) => (
              <SidebarLink
                key={item.to}
                item={item}
                isCollapsed={isCollapsed}
                active={isRouteActive(location.pathname, item.to)}
                layoutId={group.id === "operation" ? "desktopSidebarNavV2" : undefined}
              />
            ))}
          </section>
        ))}
      </nav>

      <div className="pt-3 border-t border-border-subtle space-y-1.5">
        <SidebarLink
          item={{
            to: "/ajustes",
            icon: Settings,
            label: "Ajustes",
            description: "Configuración",
          }}
          isCollapsed={isCollapsed}
          active={isRouteActive(location.pathname, "/ajustes")}
        />

        {isSupabaseEnabled && (
          <div className={cn("px-1", isCollapsed ? "flex justify-center" : "")}>
            <SyncIndicator compact={isCollapsed} />
          </div>
        )}

        <div
          className={cn(
            "pt-1",
            isCollapsed
              ? "flex flex-col items-center gap-1.5"
              : "flex items-center justify-between"
          )}
        >
          <button
            type="button"
            onClick={toggleTheme}
            className={cn(
              "flex items-center gap-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors duration-200 text-xs font-medium py-1.5 px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              isCollapsed ? "size-9 justify-center p-0" : ""
            )}
            title={`Tema: ${themeLabel}`}
            aria-label={`Cambiar tema: actualmente ${themeLabel}`}
          >
            {themeIcon}
            {!isCollapsed && <span className="text-[11px]">{themeLabel}</span>}
          </button>

          {isCollapsed && (
            <button
              type="button"
              onClick={() => setIsCollapsed(false)}
              className="size-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center justify-center transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="Expandir barra lateral"
              title="Expandir barra lateral"
            >
              <PanelLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
});
