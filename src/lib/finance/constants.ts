import type { AppIconId } from "../icon-ids";
import {
  COMMON_EMOJIS as SHARED_COMMON_EMOJIS,
  DEFAULT_CATEGORY_EMOJI,
  DEFAULT_CATEGORY_ICON,
} from "../../../shared/catalogs";
import type {
  AccessibilitySettings,
  AppSettings,
  Frequency,
  ItemType,
  NotificationPreferences,
  PaymentMethod,
} from "./types";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  card: "Tarjeta",
  other: "Otro",
};

export const PAYMENT_METHOD_EMOJI: Record<PaymentMethod, string> = {
  cash: "💵",
  transfer: "🏦",
  card: "💳",
  other: "🔁",
};

export const PAYMENT_METHOD_ICON: Record<PaymentMethod, AppIconId> = {
  cash: "cash",
  transfer: "transfer",
  card: "card",
  other: "repeat",
};

export const TYPE_LABEL: Record<ItemType | "transfer", string> = {
  income_fixed: "Ingreso fijo",
  expense_fixed: "Gasto fijo",
  expense_variable: "Gasto variable",
  saving_fixed: "Ahorro fijo",
  transfer: "Traspaso",
};

export const FREQ_LABEL: Record<Frequency, string> = {
  monthly: "Mensual",
  biweekly: "Quincenal",
  weekly: "Semanal",
  yearly: "Anual",
  one_time: "Una vez",
  bimonthly: "Bimestral",
  quarterly: "Trimestral",
  fourmonthly: "Cuatrimestral",
  biannual: "Semestral",
};

export const MONTHS = [
  "Enero","Febrero","Marzo","Abril","Mayo","Junio",
  "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre",
];

export const MONTHS_SHORT = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

export const MAX_CUSTOM_CATEGORY_NAME_LENGTH = 20;

/** Categorías generales y cotidianas por defecto */
export { DEFAULT_CATEGORY_EMOJI, DEFAULT_CATEGORY_ICON };

/** Categorías legadas para retrocompatibilidad de transacciones históricas */
export const LEGACY_CATEGORY_EMOJI: Record<string, string> = {
  Trabajo: "💼",
  Servicios: "🛠️",
  Transporte: "⛽",
  Salud: "💪",
  Conectividad: "📱",
  "Apoyo familiar": "👨‍👩‍👧",
  Ocio: "🎉",
  "Cuidado personal": "🧴",
  Moto: "🏍️",
  Fondo: "🛟",
  Hogar: "🏠",
  Ropa: "👕",
  Café: "☕",
  Mascotas: "🐾",
};

export const LEGACY_CATEGORY_ICON: Record<string, AppIconId> = {
  Trabajo: "briefcase",
  Servicios: "wrench",
  Transporte: "fuel",
  Salud: "dumbbell",
  Conectividad: "smartphone",
  "Apoyo familiar": "users",
  Ocio: "party",
  "Cuidado personal": "spray",
  Moto: "bike",
  Fondo: "lifebuoy",
  Hogar: "home",
  Ropa: "shirt",
  Café: "coffee",
  Mascotas: "paw",
};

export const CATEGORY_EMOJI: Record<string, string> = {
  ...DEFAULT_CATEGORY_EMOJI,
  ...LEGACY_CATEGORY_EMOJI,
};

export const CATEGORY_ICON: Record<string, AppIconId> = {
  ...DEFAULT_CATEGORY_ICON,
  ...LEGACY_CATEGORY_ICON,
};

export const COMMON_EMOJIS: string[] = [...SHARED_COMMON_EMOJIS];

export const DEFAULT_ACCESSIBILITY_SETTINGS: AccessibilitySettings = {
  textScale: "normal",
  textScalePercent: 100,
  highContrast: false,
  reduceMotion: false,
  dyslexicFont: false,
  underlineLinks: false,
  largeTouchTargets: false,
  colorBlindMode: "none",
  enhancedFocusRing: true,
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  pushEnabled: true,
  localEnabled: true,
  inAppToastEnabled: true,
  goalDeadlineReminders: true,
  upcomingDays: [7, 3, 1, 0],
  overdueAlert: true,
  overdueRepeat: "every_3_days",
  behindPaceAlert: true,
  behindPaceRepeat: "weekly",
  behindPaceTolerancePct: 2,
  fixedItemReminders: true,
  notifyFixedExpenses: true,
  notifyFixedIncomes: true,
  notifyFixedSavings: true,
  fixedUpcomingDays: [3, 1, 0],
  skipIfAlreadyRecorded: true,
  preferredTime: "09:00",
  quietHoursEnabled: true,
  quietHours: { start: "22:00", end: "08:00" },
  soundEnabled: true,
  vibrationEnabled: true,
  hideAmountsInNotifications: true,
  budgetAlertsEnabled: true,
  creditCardReminders: true,
  creditCardUpcomingDays: [5, 2, 0],
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  accentColor: "emerald",
  compactMode: false,
  glassEffect: true,
  conflictResolved: false,
  notifications: DEFAULT_NOTIFICATION_PREFS,
  accessibility: DEFAULT_ACCESSIBILITY_SETTINGS,
  customCategories: [],
};
