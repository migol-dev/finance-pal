import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface ElegantConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string | React.ReactNode;
  description: string | React.ReactNode;
  onConfirm: () => void;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
  icon?: LucideIcon;
  iconColor?: string;
  destructive?: boolean;
}

export function ElegantConfirm({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  onCancel,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  icon: Icon,
  iconColor,
  destructive = false,
}: ElegantConfirmProps) {
  const rawColor = iconColor ?? (destructive ? "bg-destructive" : "bg-primary");
  const effectiveColor = rawColor.startsWith("gradient-") ? "bg-primary" : rawColor;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-xl max-w-[90vw] w-[320px] p-6 border border-border-subtle bg-card shadow-2xl overflow-hidden">
        <div className="text-center space-y-4">
          {Icon && (
            <div
              className={cn(
                "size-14 rounded-xl mx-auto flex items-center justify-center",
                effectiveColor,
              )}
            >
              <Icon className="size-7 text-primary-foreground" aria-hidden="true" />
            </div>
          )}
          <div>
            <DialogTitle className="text-lg font-semibold tracking-tight">{title}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground mt-1">{description}</DialogDescription>
          </div>
          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1 min-h-[48px] sm:min-h-[44px] rounded-lg font-semibold"
              onClick={() => {
                onOpenChange(false);
                onCancel?.();
              }}
            >
              {cancelText}
            </Button>
            <Button
              type="button"
              className={cn(
                "flex-1 min-h-[48px] sm:min-h-[44px] rounded-lg font-semibold border-0",
                destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : effectiveColor,
                !destructive && effectiveColor.startsWith("bg-") && !effectiveColor.includes("/")
                  ? "text-primary-foreground"
                  : ""
              )}
              onClick={() => {
                onConfirm();
                onOpenChange(false);
              }}
            >
              {confirmText}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
