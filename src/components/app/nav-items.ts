import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  CalendarClock,
  HandCoins,
  History,
  Home,
  Landmark,
  ListTree,
  PieChart,
  Settings,
  Target,
} from "lucide-react";

export interface NavItem {
  to: string;
  icon: LucideIcon;
  label: string;
  description?: string;
}

export interface NavGroup {
  id: "operation" | "planning" | "analysis" | "system";
  label: string;
  items: readonly NavItem[];
}

const HOME: NavItem = {
  to: "/",
  icon: Home,
  label: "Inicio",
  description: "Resumen mensual de tus finanzas",
};

const MOVIMIENTOS: NavItem = {
  to: "/movimientos",
  icon: ListTree,
  label: "Movimientos",
  description: "Registra y consulta ingresos y gastos",
};

const CUENTAS: NavItem = {
  to: "/cuentas",
  icon: Landmark,
  label: "Cuentas",
  description: "Saldos, CLABE y efectivo físico",
};

const PRESUPUESTOS: NavItem = {
  to: "/presupuestos",
  icon: PieChart,
  label: "Presupuestos",
  description: "Límites mensuales por categoría",
};

const FIJOS: NavItem = {
  to: "/fijos",
  icon: CalendarClock,
  label: "Conceptos Fijos",
  description: "Ingresos, gastos recurrentes y ahorros",
};

const METAS: NavItem = {
  to: "/metas",
  icon: Target,
  label: "Metas",
  description: "Objetivos de ahorro y su avance",
};

const DEUDAS: NavItem = {
  to: "/deudas",
  icon: HandCoins,
  label: "Deudas",
  description: "Préstamos, cobros y pagos",
};

const ANUAL: NavItem = {
  to: "/anual",
  icon: BarChart3,
  label: "Balance Anual",
  description: "Panorama patrimonial y tendencias por mes",
};

const HISTORIAL: NavItem = {
  to: "/historial",
  icon: History,
  label: "Historial",
  description: "Registro cronológico de cambios y eventos",
};

const AJUSTES: NavItem = {
  to: "/ajustes",
  icon: Settings,
  label: "Ajustes",
  description: "Perfil, apariencia, seguridad y respaldos",
};

export const DESKTOP_NAV_GROUPS: readonly NavGroup[] = [
  {
    id: "operation",
    label: "Operación",
    items: [HOME, MOVIMIENTOS, CUENTAS],
  },
  {
    id: "planning",
    label: "Planificación",
    items: [PRESUPUESTOS, FIJOS, METAS, DEUDAS],
  },
  {
    id: "analysis",
    label: "Análisis",
    items: [ANUAL, HISTORIAL],
  },
];

export const MOBILE_DOCK_LEFT: readonly NavItem[] = [HOME, MOVIMIENTOS];

export const MOBILE_DOCK_RIGHT: readonly NavItem[] = [PRESUPUESTOS];

export const MOBILE_SWIPE_ROUTES = ["/", "/movimientos", "/presupuestos"] as const;

export const MORE_SHEET_GROUPS: readonly NavGroup[] = [
  {
    id: "planning",
    label: "Tu Dinero y Planificación",
    items: [CUENTAS, FIJOS, METAS, DEUDAS],
  },
  {
    id: "system",
    label: "Análisis y Sistema",
    items: [ANUAL, HISTORIAL, AJUSTES],
  },
];
