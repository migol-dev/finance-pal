export type AjustesSectionId =
  | "perfil"
  | "categorias"
  | "apariencia"
  | "accesibilidad"
  | "notificaciones"
  | "datos"
  | "seguridad"
  | "conectores";

export interface SectionProps {
  onBack: () => void;
}
