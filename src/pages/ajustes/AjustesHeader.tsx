import { memo } from "react";
import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";

interface AjustesHeaderProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  iconColorClass?: string;
  onBack: () => void;
}

export const AjustesHeader = memo(function AjustesHeader({
  title,
  description,
  onBack,
}: AjustesHeaderProps) {
  return (
    <PageHeader
      title={title}
      subtitle={description}
      backTo={{
        label: "Ajustes",
        onClick: onBack,
        ariaLabel: "Volver al menú de Ajustes",
      }}
    />
  );
});

export default AjustesHeader;
