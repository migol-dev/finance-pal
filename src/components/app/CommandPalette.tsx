import { useEffect, useState, useCallback, memo } from "react";
import { useNavigate } from "react-router-dom";
import { PlusCircle, SunMoon } from "lucide-react";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
} from "@/components/ui/command";
import { useFinance } from "@/store/finance-store";
import { useQuickTxModal } from "@/store/ui-quick-tx-store";
import { DESKTOP_NAV_GROUPS, MORE_SHEET_GROUPS, type NavItem } from "./nav-items";

interface CommandPaletteProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const ALL_ITEMS: NavItem[] = (() => {
  const seen = new Set<string>();
  const items: NavItem[] = [];
  for (const group of [...DESKTOP_NAV_GROUPS, ...MORE_SHEET_GROUPS]) {
    for (const item of group.items) {
      if (seen.has(item.to)) continue;
      seen.add(item.to);
      items.push(item);
    }
  }
  return items;
})();

export const CommandPalette = memo(function CommandPalette({
  open: controlledOpen,
  onOpenChange: setControlledOpen,
}: CommandPaletteProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const navigate = useNavigate();
  const toggleTheme = useFinance((s) => s.toggleTheme);
  const openQuickTx = useQuickTxModal((s) => s.openQuickTx);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (isControlled && setControlledOpen) {
        setControlledOpen(open);
      } else {
        setInternalOpen(open);
      }
    },
    [isControlled, setControlledOpen]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        handleOpenChange(!isOpen);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleOpenChange]);

  const runCommand = useCallback(
    (command: () => void) => {
      handleOpenChange(false);
      command();
    },
    [handleOpenChange]
  );

  return (
    <CommandDialog open={isOpen} onOpenChange={handleOpenChange}>
      <CommandInput placeholder="Escribe un comando o busca una sección..." />
      <CommandList className="max-h-[360px] p-2 text-foreground">
        <CommandEmpty className="py-8 text-center text-muted-foreground">
          No se encontraron resultados.
        </CommandEmpty>

        <CommandGroup heading="Acciones Rápidas">
          <CommandItem
            onSelect={() => runCommand(() => openQuickTx("expense"))}
            onClick={() => runCommand(() => openQuickTx("expense"))}
          >
            <span className="size-7 rounded-lg border border-border-subtle bg-surface-subtle flex items-center justify-center shrink-0">
              <PlusCircle className="size-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="flex-1 truncate">Nuevo Movimiento Rápido</span>
            <CommandShortcut>+</CommandShortcut>
          </CommandItem>

          <CommandItem
            onSelect={() => runCommand(toggleTheme)}
            onClick={() => runCommand(toggleTheme)}
          >
            <span className="size-7 rounded-lg border border-border-subtle bg-surface-subtle flex items-center justify-center shrink-0">
              <SunMoon className="size-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="flex-1 truncate">Alternar Tema (Claro / Oscuro)</span>
            <CommandShortcut>T</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Navegación de Secciones">
          {ALL_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <CommandItem
                key={item.to}
                onSelect={() => runCommand(() => navigate(item.to))}
                onClick={() => runCommand(() => navigate(item.to))}
              >
                <span className="size-7 rounded-lg border border-border-subtle bg-surface-subtle flex items-center justify-center shrink-0">
                  <Icon
                    className="size-4 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
                <span className="flex-1 truncate">{item.label}</span>
                {item.description && (
                  <span className="hidden sm:inline truncate text-[11px] text-muted-foreground max-w-[45%]">
                    {item.description}
                  </span>
                )}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>

      <div className="border-t border-border-subtle px-4 py-2 bg-surface-subtle flex items-center justify-between text-[11px] text-muted-foreground">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <kbd className="font-mono-tabular text-[10px] px-1 py-0.5 rounded border border-border bg-card">
              ↑↓
            </kbd>
            <span>Navegar</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="font-mono-tabular text-[10px] px-1 py-0.5 rounded border border-border bg-card">
              ↵
            </kbd>
            <span>Abrir</span>
          </span>
        </div>
        <kbd className="font-mono-tabular text-[10px] px-1 py-0.5 rounded border border-border bg-card">
          ⌘K
        </kbd>
      </div>
    </CommandDialog>
  );
});
