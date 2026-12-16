import { memo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ChevronRight, Monitor, Moon, Sun } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";
import { useFinance } from "@/store/finance-store";
import { useSystemTheme } from "@/hooks/useSystemTheme";
import { SyncIndicator } from "@/components/app/SyncIndicator";
import { isSupabaseEnabled } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { ThemeMode } from "@/lib/finance";
import { MORE_SHEET_GROUPS } from "./nav-items";

interface MoreNavSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "Sistema", icon: Monitor },
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
];

export const MoreNavSheet = memo(function MoreNavSheet({
  open,
  onOpenChange,
}: MoreNavSheetProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const setTheme = useFinance((s) => s.setTheme);
  const { themePreference, resolvedTheme } = useSystemTheme();

  const handleNavigate = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        className="max-h-[90dvh] px-4 pb-10 focus:outline-none flex flex-col"
        aria-label="Menú de navegación extendido"
      >
        <div className="mx-auto w-full max-w-md space-y-5 overflow-y-auto overscroll-contain pr-0.5">
          <DrawerHeader className="px-0 pt-3 pb-1 text-left">
            <div className="flex items-center justify-between gap-3">
              <div>
                <DrawerTitle className="font-sans text-lg sm:text-xl font-bold tracking-tight text-foreground">
                  Más opciones
                </DrawerTitle>
                <DrawerDescription className="text-xs text-muted-foreground mt-0.5">
                  Accesos rápidos a vistas secundarias y configuración
                </DrawerDescription>
              </div>
              {isSupabaseEnabled && (
                <div className="shrink-0">
                  <SyncIndicator compact />
                </div>
              )}
            </div>
          </DrawerHeader>

          <nav aria-label="Navegación extendida móvil" className="space-y-4">
            {MORE_SHEET_GROUPS.map((group) => (
              <section key={group.id} aria-label={group.label} className="space-y-1.5">
                <h3 className="text-xs font-semibold text-muted-foreground px-1">
                  {group.label}
                </h3>
                <div className="rounded-xl border border-border-subtle bg-card divide-y divide-border-subtle overflow-hidden">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      location.pathname === item.to ||
                      location.pathname.startsWith(`${item.to}/`);
                    return (
                      <button
                        key={item.to}
                        type="button"
                        onClick={() => handleNavigate(item.to)}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "w-full min-h-[52px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                          isActive
                            ? "bg-primary/10 text-primary"
                            : "text-foreground hover:bg-muted/40"
                        )}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={cn(
                              "size-4 shrink-0",
                              isActive ? "text-primary" : "text-muted-foreground"
                            )}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold truncate leading-tight">
                              {item.label}
                            </span>
                            {item.description && (
                              <span className="block text-[11px] text-muted-foreground truncate mt-0.5 leading-tight">
                                {item.description}
                              </span>
                            )}
                          </span>
                        </span>
                        <ChevronRight
                          className="size-4 text-muted-foreground shrink-0"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </nav>

          <section aria-label="Selector de tema de interfaz" className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-semibold text-muted-foreground">Tema visual</h3>
              <span className="text-[11px] text-muted-foreground font-mono-tabular">
                {themePreference === "system"
                  ? `Automático (${resolvedTheme === "dark" ? "oscuro" : "claro"})`
                  : resolvedTheme === "dark"
                  ? "Oscuro permanente"
                  : "Claro permanente"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isSelected = themePreference === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value)}
                    aria-pressed={isSelected}
                    className={cn(
                      "min-h-[48px] py-2 px-2.5 rounded-lg border flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary font-bold"
                        : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    <span className="text-[11px]">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </DrawerContent>
    </Drawer>
  );
});
