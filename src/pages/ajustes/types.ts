export type AjustesSectionId =
  | "perfil"
  | "categorias"
  | "apariencia"
  | "accesibilidad"
  | "notificaciones"
  | "widgets"
  | "datos"
  | "seguridad"
  | "conectores";

export interface SectionProps {
  onBack: () => void;
}
