import { useState } from "react";
import { toast } from "sonner";
import { LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isAndroidWidgetBridgeActive } from "@/hooks/useAndroidWidgetSync";
import type { WidgetFamilyId, WidgetInstanceConfig } from "@/lib/widgets";
import { FinanceWidgets } from "@/plugins/finance-widgets";
import { cn } from "@/lib/utils";

export interface PinToHomeButtonProps {
  family: WidgetFamilyId;
  presetConfig?: Partial<WidgetInstanceConfig>;
  label?: string;
  size?: "sm" | "default";
  variant?: "outline" | "secondary" | "ghost";
  hideWhenUnsupported?: boolean;
  className?: string;
}

export function PinToHomeButton({
  family,
  presetConfig,
  label = "Fijar en inicio",
  size = "sm",
  variant = "outline",
  hideWhenUnsupported = false,
  className,
}: PinToHomeButtonProps) {
  const [requesting, setRequesting] = useState(false);

  if (hideWhenUnsupported && !isAndroidWidgetBridgeActive()) {
    return null;
  }

  const handlePin = async () => {
    if (!isAndroidWidgetBridgeActive()) {
      toast.info("Disponible en la app de Android para fijar widgets en tu pantalla principal.");
      return;
    }

    setRequesting(true);
    try {
      const result = await FinanceWidgets.requestPinWidget({ family, presetConfig });
      if (result.requested) {
        toast.success("Confirma en tu pantalla principal para agregar el widget.");
      } else {
        toast.info(
          "Mantén presionada tu pantalla principal y elige Widgets → Finance Pal para agregarlo.",
        );
      }
    } catch {
      toast.error("No se pudo solicitar el fijado del widget en este momento.");
    } finally {
      setRequesting(false);
    }
  };

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      disabled={requesting}
      aria-label={label}
      title={label}
      onClick={() => void handlePin()}
      className={cn(
        "min-h-[44px] sm:min-h-[36px] rounded-lg gap-1.5 text-xs font-medium shrink-0 whitespace-nowrap",
        className,
      )}
    >
      <LayoutGrid className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="hidden min-[400px]:inline">{requesting ? "Solicitando…" : label}</span>
    </Button>
  );
}
