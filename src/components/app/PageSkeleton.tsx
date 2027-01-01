import { memo, type ComponentType } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

// Componente base de bloque Shimmer Editorial
function Shimmer({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn(
        "bg-muted/70 rounded-[4px] relative overflow-hidden animate-pulse",
        className
      )}
      style={style}
    />
  );
}

// Cabecera Editorial Estándar (una sola fila en todas las resoluciones)
function SkeletonHeader({
  titleWidth = "w-36 sm:w-48",
  subtitleWidth = "w-44",
  showMonthSwitcher = false,
  actionsCount = 2,
}: {
  titleWidth?: string;
  subtitleWidth?: string;
  showMonthSwitcher?: boolean;
  actionsCount?: number;
}) {
  return (
    <div className="px-4 sm:px-6 lg:px-0 pt-4 pb-5 border-b border-border-subtle">
      <div className="flex items-center justify-between gap-2 sm:gap-3 flex-nowrap min-w-0">
        <div className="space-y-1.5 min-w-0 flex-1">
          <Shimmer className={`h-6 sm:h-7 ${titleWidth} max-w-full`} />
          <Shimmer className={`h-3.5 ${subtitleWidth} hidden sm:block`} />
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
          {showMonthSwitcher && <Shimmer className="h-11 sm:h-9 w-[124px] sm:w-[172px] rounded-xl" />}
          {Array.from({ length: actionsCount }).map((_, idx) => (
            <Shimmer key={idx} className="size-11 sm:size-10 rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

// 1. DASHBOARD / INICIO (/) — 1:1 con DashboardV2 (de-boxed col-span-7 + col-span-5)
const DashboardSkeleton = memo(function DashboardSkeleton() {
  return (
      <div className="w-full space-y-6 lg:space-y-8" role="status" aria-label="Cargando panel patrimonial">
        <SkeletonHeader titleWidth="w-32 sm:w-44" subtitleWidth="w-52" showMonthSwitcher actionsCount={2} />

        <div className="px-4 sm:px-6 lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Columna Principal (7 cols) */}
          <div className="lg:col-span-7 space-y-8 min-w-0">
            {/* BalanceHeroCard de-boxed directamente sobre el canvas */}
            <div className="pt-2 space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <Shimmer className="h-3.5 w-32" />
                  <Shimmer className="h-3 w-40" />
                  <div className="flex flex-wrap items-baseline gap-3 pt-1">
                    <Shimmer className="h-10 sm:h-12 lg:h-14 w-52 sm:w-64 rounded-md" />
                    <Shimmer className="h-6 w-28 rounded-lg" />
                  </div>
                </div>
                <div className="hidden sm:flex flex-col items-end gap-1 shrink-0">
                  <Shimmer className="h-3 w-16" />
                  <Shimmer className="h-3.5 w-20" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-border-subtle pt-3 gap-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center justify-between gap-2 py-1">
                    <Shimmer className="h-3.5 w-24" />
                    <Shimmer className="h-4 w-16" />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between py-2">
                <Shimmer className="h-3.5 w-32" />
                <Shimmer className="size-4 rounded-sm" />
              </div>
            </div>

            {/* MonthlyStatsGrid — exactamente 3 columnas */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Shimmer className="h-5 w-28" />
                <Shimmer className="h-3.5 w-32" />
              </div>
              <div className="grid grid-cols-3 gap-4 pt-1">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="border-l-2 border-border-subtle pl-3 py-1 space-y-1.5">
                    <Shimmer className="h-3.5 w-16" />
                    <Shimmer className="h-5 w-20 sm:w-24" />
                  </div>
                ))}
              </div>
              <Shimmer className="h-1.5 w-full rounded-full" />
            </div>

            {/* RecentTransactionsSection */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <Shimmer className="h-5 w-40" />
                <Shimmer className="h-4 w-20" />
              </div>
              <div className="divide-y divide-border-subtle border-y border-border-subtle">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="py-3 flex items-center gap-3.5 px-1">
                    <Shimmer className="size-9 rounded-xl shrink-0" />
                    <div className="flex-1 space-y-1.5 min-w-0">
                      <Shimmer className="h-4 w-36 max-w-full" />
                      <Shimmer className="h-3 w-24" />
                    </div>
                    <Shimmer className="h-4 w-20 shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Columna Lateral (5 cols) */}
          <div className="lg:col-span-5 space-y-6 min-w-0">
            <div className="border border-border-subtle rounded-xl p-4 bg-card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Shimmer className="size-9 rounded-xl" />
                  <div className="space-y-1">
                    <Shimmer className="h-4 w-28" />
                    <Shimmer className="h-3 w-20" />
                  </div>
                </div>
                <Shimmer className="h-3.5 w-14" />
              </div>
              <div className="flex justify-between">
                <Shimmer className="h-3.5 w-20" />
                <Shimmer className="h-3.5 w-24" />
              </div>
              <Shimmer className="h-2 w-full rounded-full" />
              <div className="flex justify-between">
                <Shimmer className="h-3 w-24" />
                <Shimmer className="h-3 w-24" />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Shimmer className="h-4 w-32" />
                <Shimmer className="h-3.5 w-24" />
              </div>
              <div className="divide-y divide-border-subtle border-y border-border-subtle">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="py-2.5 flex items-center gap-3">
                    <Shimmer className="size-9 rounded-xl shrink-0" />
                    <div className="flex-1 space-y-1">
                      <Shimmer className="h-3.5 w-28" />
                      <Shimmer className="h-3 w-16" />
                    </div>
                    <div className="space-y-1 text-right">
                      <Shimmer className="h-3.5 w-16 ml-auto" />
                      <Shimmer className="h-3 w-10 ml-auto" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-border-subtle rounded-xl p-4 bg-card space-y-3">
              <div className="flex items-center justify-between">
                <Shimmer className="h-4 w-40" />
                <Shimmer className="h-3.5 w-16" />
              </div>
              {[1, 2].map((i) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex justify-between">
                    <Shimmer className="h-3.5 w-28" />
                    <Shimmer className="h-3.5 w-20" />
                  </div>
                  <Shimmer className="h-1.5 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
});

// 2. PRESUPUESTOS (/presupuestos)
const PresupuestosSkeleton = memo(function PresupuestosSkeleton() {
  return (
      <div className="w-full space-y-6" role="status" aria-label="Cargando presupuestos">
        <SkeletonHeader titleWidth="w-32 sm:w-44" subtitleWidth="w-48" showMonthSwitcher actionsCount={1} />
        <div className="px-4 sm:px-6 lg:px-0 pt-2 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 space-y-4">
            <div className="border border-border-subtle rounded-xl p-5 bg-card space-y-3">
              <Shimmer className="h-3.5 w-28" />
              <Shimmer className="h-8 w-40" />
              <Shimmer className="h-2 w-full rounded-full" />
              <div className="grid grid-cols-2 gap-3 pt-2">
                <Shimmer className="h-10 rounded-lg" />
                <Shimmer className="h-10 rounded-lg" />
              </div>
            </div>
            <Shimmer className="h-10 w-full rounded-lg" />
          </div>
          <div className="lg:col-span-8 divide-y divide-border-subtle border-y border-border-subtle">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="py-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Shimmer className="size-9 rounded-xl" />
                    <div className="space-y-1">
                      <Shimmer className="h-4 w-32" />
                      <Shimmer className="h-3 w-20" />
                    </div>
                  </div>
                  <Shimmer className="h-4 w-24" />
                </div>
                <Shimmer className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
});

// 3. CUENTAS (/cuentas)
const CuentasSkeleton = memo(function CuentasSkeleton() {
  return (
      <div className="w-full space-y-6" role="status" aria-label="Cargando cuentas">
        <SkeletonHeader titleWidth="w-28 sm:w-36" subtitleWidth="w-56" actionsCount={1} />
        <div className="px-4 sm:px-6 lg:px-0 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-b border-border-subtle">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-1.5">
                <Shimmer className="h-3 w-20" />
                <Shimmer className="h-6 w-28" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <Shimmer key={i} className="h-9 w-20 rounded-lg" />
                ))}
              </div>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="p-4 rounded-xl border border-border-subtle bg-card flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Shimmer className="size-10 rounded-xl" />
                    <div className="space-y-1.5">
                      <Shimmer className="h-4 w-32" />
                      <Shimmer className="h-3 w-20" />
                    </div>
                  </div>
                  <Shimmer className="h-5 w-24" />
                </div>
              ))}
            </div>
            <div className="hidden lg:block lg:col-span-5">
              <div className="p-6 rounded-xl border border-border-subtle bg-card space-y-4">
                <Shimmer className="h-5 w-40" />
                <Shimmer className="h-10 w-48" />
                <Shimmer className="h-28 w-full rounded-lg" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
});

// 4. CONCEPTOS FIJOS (/fijos)
const FijosSkeleton = memo(function FijosSkeleton() {
  return (
      <div className="w-full space-y-6" role="status" aria-label="Cargando conceptos fijos">
        <SkeletonHeader titleWidth="w-36 sm:w-48" subtitleWidth="w-56" actionsCount={1} />
        <div className="px-4 sm:px-6 lg:px-0 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-b border-border-subtle">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-1.5">
                <Shimmer className="h-3 w-24" />
                <Shimmer className="h-6 w-28" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-3">
              <Shimmer className="h-10 w-full rounded-lg" />
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="py-3.5 border-b border-border-subtle flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Shimmer className="size-9 rounded-xl" />
                    <div className="space-y-1">
                      <Shimmer className="h-4 w-32" />
                      <Shimmer className="h-3 w-24" />
                    </div>
                  </div>
                  <Shimmer className="h-4 w-20" />
                </div>
              ))}
            </div>
            <div className="hidden lg:block lg:col-span-5">
              <div className="p-6 rounded-xl border border-border-subtle bg-card space-y-4">
                <Shimmer className="h-5 w-36" />
                <Shimmer className="h-24 w-full rounded-lg" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
});

// 5. MOVIMIENTOS (/movimientos)
const MovimientosSkeleton = memo(function MovimientosSkeleton() {
  return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto" role="status" aria-label="Cargando libro mayor">
        <SkeletonHeader titleWidth="w-52" subtitleWidth="w-40" />

        {/* Barra de Filtros, ⌘K y Resumen */}
        <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
          <Shimmer className="h-10 flex-1 max-w-md" />
          <div className="flex gap-2">
            <Shimmer className="h-10 w-24" />
            <Shimmer className="h-10 w-24" />
            <Shimmer className="h-10 w-10" />
          </div>
        </div>

        {/* Tira de Resumen Monetario */}
        <div className="grid grid-cols-3 gap-3 p-3 rounded-md bg-surface-subtle border border-border-subtle">
          <div className="space-y-1.5"><Shimmer className="h-3 w-16" /><Shimmer className="h-5 w-24" /></div>
          <div className="space-y-1.5"><Shimmer className="h-3 w-16" /><Shimmer className="h-5 w-24" /></div>
          <div className="space-y-1.5"><Shimmer className="h-3 w-16" /><Shimmer className="h-5 w-24" /></div>
        </div>

        {/* Filas de Tabla de Libro Mayor */}
        <div className="space-y-2 pt-2">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="flex items-center justify-between p-3.5 rounded-md border border-border-subtle bg-background">
              <div className="flex items-center gap-3">
                <Shimmer className="size-8" />
                <div className="space-y-1.5">
                  <Shimmer className="h-4 w-40" />
                  <Shimmer className="h-3 w-24" />
                </div>
              </div>
              <div className="text-right space-y-1.5">
                <Shimmer className="h-4 w-24 ml-auto" />
                <Shimmer className="h-3 w-16 ml-auto" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
});

// 6. DEUDAS Y PASIVOS (/deudas)
const DeudasSkeleton = memo(function DeudasSkeleton() {
  return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto" role="status" aria-label="Cargando pasivos">
        <SkeletonHeader titleWidth="w-48" subtitleWidth="w-44" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <Shimmer className="h-28 w-full rounded-md" />
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-4 rounded-md border border-border-subtle space-y-3">
                <div className="flex justify-between items-center">
                  <Shimmer className="h-5 w-36" />
                  <Shimmer className="h-5 w-24" />
                </div>
                <Shimmer className="h-2 w-full rounded-full" />
                <div className="flex justify-between items-center">
                  <Shimmer className="h-3 w-28" />
                  <Shimmer className="h-8 w-24" />
                </div>
              </div>
            ))}
          </div>
          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 rounded-md bg-surface-subtle border border-border-subtle space-y-4">
              <Shimmer className="h-5 w-48" />
              <Shimmer className="h-10 w-full" />
              <Shimmer className="h-24 w-full" />
            </div>
          </div>
        </div>
      </div>
    );
});

// 7. METAS DE AHORRO (/metas)
const MetasSkeleton = memo(function MetasSkeleton() {
  return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto" role="status" aria-label="Cargando metas de ahorro">
        <SkeletonHeader titleWidth="w-52" subtitleWidth="w-36" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-5 rounded-md border border-border-subtle space-y-3">
                <div className="flex justify-between items-start">
                  <div className="space-y-1.5">
                    <Shimmer className="h-5 w-40" />
                    <Shimmer className="h-3 w-24" />
                  </div>
                  <Shimmer className="h-6 w-28" />
                </div>
                <Shimmer className="h-2 w-full rounded-full" />
                <div className="flex justify-between items-center pt-1">
                  <Shimmer className="h-3 w-32" />
                  <div className="flex gap-2">
                    <Shimmer className="h-8 w-20" />
                    <Shimmer className="h-8 w-20" />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 rounded-md bg-surface-subtle border border-border-subtle space-y-4">
              <Shimmer className="h-5 w-36" />
              <Shimmer className="h-32 w-full" />
            </div>
          </div>
        </div>
      </div>
    );
});

// 8. PANORAMA ANUAL (/anual)
const AnualSkeleton = memo(function AnualSkeleton() {
  return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto" role="status" aria-label="Cargando panorama anual">
        <SkeletonHeader titleWidth="w-44" subtitleWidth="w-36" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-4 rounded-md border border-border-subtle space-y-2">
              <Shimmer className="h-3 w-24" />
              <Shimmer className="h-6 w-32" />
            </div>
          ))}
        </div>
        {/* Gráfica Recharts Canvas */}
        <div className="p-6 rounded-md border border-border-subtle space-y-4">
          <div className="flex justify-between items-center">
            <Shimmer className="h-5 w-48" />
            <Shimmer className="h-8 w-32" />
          </div>
          <Shimmer className="h-[280px] w-full rounded-md" />
        </div>
      </div>
    );
});

// 9. HISTORIAL MENSUAL (/historial)
const HistorialSkeleton = memo(function HistorialSkeleton() {
  return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto" role="status" aria-label="Cargando archivo histórico">
        <SkeletonHeader titleWidth="w-48" subtitleWidth="w-36" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-3">
            <Shimmer className="h-4 w-32 mb-2" />
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Shimmer key={i} className="h-12 w-full rounded-md" />
            ))}
          </div>
          <div className="lg:col-span-8 space-y-6">
            <div className="p-6 rounded-md border border-border-subtle space-y-4">
              <Shimmer className="h-6 w-48" />
              <div className="grid grid-cols-3 gap-4">
                <Shimmer className="h-16" />
                <Shimmer className="h-16" />
                <Shimmer className="h-16" />
              </div>
              <Shimmer className="h-48 w-full" />
            </div>
          </div>
        </div>
      </div>
    );
});

// 10. AJUSTES (/ajustes)
const AjustesSkeleton = memo(function AjustesSkeleton() {
  return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-8 max-w-5xl mx-auto" role="status" aria-label="Cargando configuración">
        <SkeletonHeader titleWidth="w-40" subtitleWidth="w-52" />
        <div className="space-y-6">
          {[1, 2, 3, 4].map((section) => (
            <div key={section} className="p-5 rounded-md border border-border-subtle space-y-4">
              <Shimmer className="h-5 w-44" />
              <div className="space-y-3 pt-2">
                <div className="flex justify-between items-center py-2 border-b border-border-subtle">
                  <div className="space-y-1"><Shimmer className="h-4 w-36" /><Shimmer className="h-3 w-56" /></div>
                  <Shimmer className="h-6 w-12 rounded-full" />
                </div>
                <div className="flex justify-between items-center py-2">
                  <div className="space-y-1"><Shimmer className="h-4 w-32" /><Shimmer className="h-3 w-48" /></div>
                  <Shimmer className="h-9 w-28" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
});

// 11. FALLBACK / LOGIN / MIGRACIÓN
const DefaultSkeleton = memo(function DefaultSkeleton() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6" role="status" aria-label="Cargando">
      <div className="w-full max-w-md p-8 rounded-md bg-surface-subtle border border-border-subtle space-y-6">
        <div className="text-center space-y-2">
          <Shimmer className="size-12 rounded-xl mx-auto" />
          <Shimmer className="h-6 w-36 mx-auto" />
          <Shimmer className="h-3.5 w-48 mx-auto" />
        </div>
        <div className="space-y-3 pt-4">
          <Shimmer className="h-10 w-full" />
          <Shimmer className="h-10 w-full" />
          <Shimmer className="h-11 w-full rounded-md mt-2" />
        </div>
      </div>
    </div>
  );
});

const ROUTE_SKELETONS: Record<string, ComponentType> = {
  "/": DashboardSkeleton,
  "/dashboard": DashboardSkeleton,
  "/presupuestos": PresupuestosSkeleton,
  "/cuentas": CuentasSkeleton,
  "/fijos": FijosSkeleton,
  "/movimientos": MovimientosSkeleton,
  "/deudas": DeudasSkeleton,
  "/metas": MetasSkeleton,
  "/anual": AnualSkeleton,
  "/historial": HistorialSkeleton,
  "/ajustes": AjustesSkeleton,
};

export const PageSkeleton = memo(function PageSkeleton() {
  const { pathname } = useLocation();
  const SkeletonView = pathname.startsWith("/ajustes")
    ? AjustesSkeleton
    : (ROUTE_SKELETONS[pathname] ?? DefaultSkeleton);
  return <SkeletonView />;
});
