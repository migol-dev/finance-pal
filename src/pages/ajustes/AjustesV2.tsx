import { memo, useCallback, useMemo } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import {
  User,
  Palette,
  Accessibility,
  Bell,
  Cloud,
  ShieldCheck,
  Sparkles,
  Tag,
  Bot,
  LayoutGrid,
  ChevronRight,
} from "lucide-react";
import { useFinanceData } from "@/hooks/useFinanceData";
import { useAuth } from "@/context/AuthContext";
import { isSupabaseEnabled } from "@/lib/supabase";
import { getCurrentVersion } from "@/lib/version-check";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import type { AjustesSectionId } from "./types";
import { SyncIndicator } from "@/components/app/SyncIndicator";

import { PerfilSection } from "./secciones/PerfilSection";
import { CategoriasSection } from "./secciones/CategoriasSection";
import { AparienciaSection } from "./secciones/AparienciaSection";
import { AccesibilidadSection } from "./secciones/AccesibilidadSection";
import { NotificacionesSection } from "./secciones/NotificacionesSection";
import { WidgetsSection } from "./secciones/WidgetsSection";
import { DatosSection } from "./secciones/DatosSection";
import { SeguridadSection } from "./secciones/SeguridadSection";
import { ConectoresSection } from "./secciones/ConectoresSection";

interface SectionEntry {
  id: AjustesSectionId;
  title: string;
  description: string;
  icon: LucideIcon;
}

interface SectionBlock {
  id: string;
  label: string;
  items: readonly SectionEntry[];
}

const SECTION_BLOCKS: readonly SectionBlock[] = [
  {
    id: "cuenta",
    label: "Tu cuenta y organización",
    items: [
      {
        id: "perfil",
        title: "Perfil y Cuenta",
        description: "Nombre, avatar, moneda principal y sesión",
        icon: User,
      },
      {
        id: "categorias",
        title: "Categorías",
        description: "Categorías generales y personalizadas",
        icon: Tag,
      },
    ],
  },
  {
    id: "experiencia",
    label: "Apariencia y experiencia",
    items: [
      {
        id: "apariencia",
        title: "Apariencia",
        description: "Temas claro/oscuro, color de acento y modo compacto",
        icon: Palette,
      },
      {
        id: "accesibilidad",
        title: "Accesibilidad",
        description: "Tamaño de texto continuo, alto contraste y dislexia",
        icon: Accessibility,
      },
      {
        id: "notificaciones",
        title: "Notificaciones",
        description: "Alertas push, avisos de corte y recordatorios",
        icon: Bell,
      },
      {
        id: "widgets",
        title: "Widgets de Inicio",
        description: "8 familias adaptativas para pantalla principal Android",
        icon: LayoutGrid,
      },
    ],
  },
  {
    id: "sistema",
    label: "Datos y sistema",
    items: [
      {
        id: "datos",
        title: "Nube y Respaldos",
        description: "Sincronización Supabase, exportar/importar datos",
        icon: Cloud,
      },
      {
        id: "seguridad",
        title: "Seguridad y Sistema",
        description: "Restablecer datos, diagnóstico y versión",
        icon: ShieldCheck,
      },
      {
        id: "conectores",
        title: "Conectores IA (MCP)",
        description: "Claude, ChatGPT, Gemini CLI, OAuth 2.1 y papelera 30d",
        icon: Bot,
      },
    ],
  },
];

const SECTION_IDS: readonly AjustesSectionId[] = SECTION_BLOCKS.flatMap((block) =>
  block.items.map((item) => item.id),
);

function parseSection(value: string | null): AjustesSectionId | null {
  if (!value) return null;
  return SECTION_IDS.includes(value as AjustesSectionId) ? (value as AjustesSectionId) : null;
}

function badgeTone(pendingUpdate: boolean): string {
  return pendingUpdate
    ? "bg-primary/10 border-primary/30 text-primary"
    : "bg-surface-subtle border-border-subtle text-muted-foreground";
}

export const AjustesV2 = memo(function AjustesV2() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get("seccion");
  const seccionParam = parseSection(rawSection);

  const { profile, appSettings, customCategories = [] } = useFinanceData();
  const accentColor = appSettings?.accentColor ?? "emerald";
  const a11y = appSettings?.accessibility;
  const notifications = appSettings?.notifications;
  const { session } = useAuth();
  const { isNativeAndroid, currentVersion, updateInfo } = useAppUpdate();
  const displayVersion = currentVersion || getCurrentVersion();
  const hasPendingUpdate = Boolean(isNativeAndroid && updateInfo?.hasUpdate);
  const textScalePercent = a11y?.textScalePercent ?? 100;

  const activeSection: AjustesSectionId = seccionParam ?? "perfil";

  const handleSelectSection = useCallback(
    (id: AjustesSectionId) => {
      setSearchParams({ seccion: id });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setSearchParams],
  );

  const handleBack = useCallback(() => {
    setSearchParams({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [setSearchParams]);

  const badges = useMemo<Record<AjustesSectionId, string>>(
    () => ({
      perfil: profile?.currency ?? "MXN",
      categorias: `${customCategories?.length ?? 0} personalizadas`,
      apariencia: accentColor,
      accesibilidad: `${textScalePercent}%`,
      notificaciones: notifications?.enabled ? "Activas" : "Pausadas",
      widgets: "8 familias",
      datos: isSupabaseEnabled && session ? "Nube activa" : "Local",
      seguridad:
        hasPendingUpdate && updateInfo
          ? `Actualización v${updateInfo.latest}`
          : `v${displayVersion}`,
      conectores: "MCP · OAuth 2.1",
    }),
    [
      profile?.currency,
      customCategories?.length,
      accentColor,
      textScalePercent,
      notifications?.enabled,
      session,
      hasPendingUpdate,
      updateInfo,
      displayVersion,
    ],
  );

  if (rawSection === "cuentas") return <Navigate to="/cuentas" replace />;
  if (rawSection === "fijos") return <Navigate to="/fijos" replace />;

  const renderActiveSection = (id: AjustesSectionId) => {
    switch (id) {
      case "perfil":
        return <PerfilSection onBack={handleBack} />;
      case "categorias":
        return <CategoriasSection onBack={handleBack} />;
      case "apariencia":
        return <AparienciaSection onBack={handleBack} />;
      case "accesibilidad":
        return <AccesibilidadSection onBack={handleBack} />;
      case "notificaciones":
        return <NotificacionesSection onBack={handleBack} />;
      case "widgets":
        return <WidgetsSection onBack={handleBack} />;
      case "datos":
        return <DatosSection onBack={handleBack} />;
      case "seguridad":
        return <SeguridadSection onBack={handleBack} />;
      case "conectores":
        return <ConectoresSection onBack={handleBack} />;
      default:
        return <PerfilSection onBack={handleBack} />;
    }
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-12 bg-background text-foreground">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
        <div className="lg:grid lg:grid-cols-12 lg:gap-8">
          <div
            className={`lg:col-span-5 xl:col-span-4 ${
              seccionParam ? "hidden lg:block" : "block"
            } space-y-6 lg:sticky lg:top-6 lg:self-start`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  Ajustes
                </h1>
                {isSupabaseEnabled && <SyncIndicator compact />}
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Configuración general, personalización y datos
              </p>
            </div>

            <nav aria-label="Secciones de ajustes" className="space-y-5">
              {SECTION_BLOCKS.map((block) => (
                <div key={block.id} className="space-y-2">
                  <h2 className="text-xs font-semibold text-muted-foreground px-1">
                    {block.label}
                  </h2>
                  <ul className="rounded-xl border border-border-subtle bg-card divide-y divide-border-subtle overflow-hidden">
                    {block.items.map((section) => (
                      <li key={section.id}>
                        <SectionRow
                          section={section}
                          badge={badges[section.id]}
                          selected={activeSection === section.id}
                          pendingUpdate={section.id === "seguridad" && hasPendingUpdate}
                          onSelect={handleSelectSection}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>

            <p className="text-xs text-muted-foreground flex items-center gap-1.5 px-1 font-mono-tabular">
              <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
              <span>Finance Pal v{displayVersion}</span>
            </p>
          </div>

          <section
            aria-label="Contenido de configuración"
            className={`lg:col-span-7 xl:col-span-8 ${
              seccionParam ? "block" : "hidden lg:block"
            } min-w-0`}
          >
            <div className="pt-4 lg:pt-0 lg:rounded-xl lg:border lg:border-border-subtle lg:bg-card lg:p-8">
              {renderActiveSection(activeSection)}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
});

function SectionRow({
  section,
  badge,
  selected,
  pendingUpdate,
  onSelect,
}: {
  section: SectionEntry;
  badge: string;
  selected: boolean;
  pendingUpdate: boolean;
  onSelect: (id: AjustesSectionId) => void;
}) {
  const IconComponent = section.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(section.id)}
      aria-current={selected ? "page" : undefined}
      className={`w-full min-h-[48px] px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
        selected ? "bg-surface-subtle text-foreground" : "text-foreground hover:bg-surface-subtle/60"
      }`}
    >
      <span className="flex items-center gap-3 min-w-0">
        <IconComponent
          className={`size-4 shrink-0 ${selected ? "text-primary" : "text-muted-foreground"}`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span className="min-w-0">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium truncate">{section.title}</span>
            {badge && (
              <span
                className={`px-1.5 py-0.5 rounded-md border text-[11px] font-mono-tabular shrink-0 ${badgeTone(
                  pendingUpdate,
                )}`}
              >
                {badge}
              </span>
            )}
          </span>
          <span className="block text-xs text-muted-foreground truncate mt-0.5">
            {section.description}
          </span>
        </span>
      </span>
      <ChevronRight
        className="size-4 text-muted-foreground shrink-0"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </button>
  );
}

export default AjustesV2;
