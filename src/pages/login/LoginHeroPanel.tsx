import type { LucideIcon } from "lucide-react";
import { Database, Shield, Smartphone } from "lucide-react";
import { BrandLogo } from "@/components/app/BrandLogo";

interface Pillar {
  icon: LucideIcon;
  title: string;
  description: string;
}

const PILLARS: readonly Pillar[] = [
  {
    icon: Shield,
    title: "Privacidad local-first",
    description: "Tus datos se cifran en tu dispositivo y usas tu cuenta para respaldar y sincronizar.",
  },
  {
    icon: Database,
    title: "Respaldo en la nube bajo demanda",
    description: "Sincroniza con Supabase solo cuando tú lo decides.",
  },
  {
    icon: Smartphone,
    title: "Rendimiento ligero",
    description: "Interacción fluida en móvil y escritorio, sin partículas pesadas.",
  },
];

function HeroPillar({ icon: Icon, title, description }: Pillar) {
  return (
    <li className="flex items-start gap-3">
      <span className="size-9 rounded-lg border border-border-subtle bg-card text-muted-foreground flex items-center justify-center shrink-0">
        <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">{description}</p>
      </div>
    </li>
  );
}

export function LoginHeroPanel() {
  return (
    <section
      aria-label="Sobre Finance Pal"
      className="order-2 lg:order-1 lg:col-span-5 p-8 sm:p-10 border-t lg:border-t-0 lg:border-r border-border-subtle bg-surface-subtle flex flex-col justify-between gap-8"
    >
      <div className="space-y-8">
        <div className="hidden lg:flex items-center gap-3">
          <BrandLogo size="md" />
          <div>
            <p className="text-lg font-semibold text-foreground leading-tight">Finance Pal</p>
            <p className="text-xs text-muted-foreground mt-0.5">Gestión patrimonial privada</p>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xl sm:text-2xl font-semibold leading-snug tracking-tight text-foreground">
            Claridad serena para tu patrimonio, con tus datos bajo tu control.
          </p>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Una visión editorial de tus cuentas, presupuestos y metas. Sin adornos que distraigan
            de lo importante.
          </p>
        </div>

        <ul className="space-y-4 pt-6 border-t border-border-subtle">
          {PILLARS.map((pillar) => (
            <HeroPillar key={pillar.title} {...pillar} />
          ))}
        </ul>
      </div>

      <p className="text-xs text-muted-foreground">
        Finance Pal · Tus datos se quedan en tu dispositivo.
      </p>
    </section>
  );
}
