import { useState, useEffect } from "react";
import { motion } from "@/lib/framer";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  CheckCircle2,
  AlertCircle,
  CloudUpload,
  Loader2,
  Database,
  HardDrive,
  ArrowRight,
  CheckCircle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useFinance } from "@/store/finance-store";
import { isSupabaseEnabled } from "@/lib/supabase";
import { toast } from "sonner";
import { migrateLocalDataToSupabase, MigrationProgress, MigrationResult } from "@/lib/migration";

function StatItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-xl bg-surface-subtle border border-border-subtle p-3 space-y-1">
      <div className="flex items-center justify-center gap-1 text-primary">{icon}</div>
      <p className="text-xl font-bold font-mono-tabular text-center truncate text-foreground">{value}</p>
      <p className="text-[10px] text-muted-foreground text-center uppercase tracking-wider truncate">{label}</p>
    </div>
  );
}

function IconBadge({ tone, children }: { tone: "primary" | "success" | "destructive"; children: React.ReactNode }) {
  const toneClass =
    tone === "success"
      ? "bg-success/10 text-success"
      : tone === "destructive"
        ? "bg-destructive/10 text-destructive"
        : "bg-primary/10 text-primary";
  return (
    <div className={`mx-auto size-20 rounded-xl flex items-center justify-center ${toneClass}`}>
      {children}
    </div>
  );
}

function StepHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="text-center space-y-2">
      <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
      <p className="text-sm text-muted-foreground max-w-xs mx-auto">{description}</p>
    </div>
  );
}

function WelcomeStep({ stats, onStart, onSkip }: {
  stats: { accounts: number; transactions: number; fixedItems: number; goals: number; debts: number };
  onStart: () => void;
  onSkip: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      <div className="space-y-4">
        <IconBadge tone="primary">
          <CloudUpload className="size-10" strokeWidth={1.5} aria-hidden="true" />
        </IconBadge>
        <StepHeading
          title="Migrando tu historial a la nube"
          description="Detectamos que tienes datos guardados localmente. Los subiremos a Supabase para que estén disponibles en todos tus dispositivos y respaldados de forma segura."
        />
      </div>

      <Card className="border-border-subtle bg-card">
        <CardHeader>
          <CardTitle className="text-base">Datos que se migrarán</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3">
            <StatItem icon={<Database className="size-5" aria-hidden="true" />} label="Cuentas" value={stats.accounts} />
            <StatItem icon={<HardDrive className="size-5" aria-hidden="true" />} label="Movimientos" value={stats.transactions} />
            <StatItem icon={<CheckCircle className="size-5" aria-hidden="true" />} label="Conceptos fijos" value={stats.fixedItems} />
            <StatItem icon={<ArrowRight className="size-5 rotate-45" aria-hidden="true" />} label="Metas" value={stats.goals} />
            <StatItem icon={<Database className="size-5" aria-hidden="true" />} label="Deudas" value={stats.debts} />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <Button onClick={onStart} className="w-full h-12 rounded-lg font-semibold">
          <Loader2 className="size-5 mr-2 hidden" aria-hidden="true" />
          Iniciar migración
        </Button>
        <Button onClick={onSkip} variant="ghost" className="w-full h-11 rounded-lg text-muted-foreground hover:text-foreground">
          Omitir por ahora
        </Button>
      </div>
    </motion.div>
  );
}

function MigratingStep({ progress }: { progress: MigrationProgress | null }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      <div className="space-y-4">
        <IconBadge tone="primary">
          <Loader2 className="size-10 animate-spin" strokeWidth={1.5} aria-hidden="true" />
        </IconBadge>
        <StepHeading
          title="Migrando tus datos..."
          description={progress?.message || "Por favor no cierres la aplicación"}
        />
      </div>

      {progress && (
        <Card className="border-border-subtle bg-card">
          <CardContent className="p-5 space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="font-medium">{progress.step}</span>
                <span className="text-muted-foreground font-mono-tabular">
                  {progress.current} / {progress.total}
                </span>
              </div>
              <Progress value={(progress.current / progress.total) * 100} className="h-2" />
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-surface-subtle p-2">
                <p className="text-lg font-bold font-mono-tabular text-primary truncate">{progress.current}</p>
                <p className="text-[10px] text-muted-foreground">Completados</p>
              </div>
              <div className="rounded-lg bg-surface-subtle p-2">
                <p className="text-lg font-bold font-mono-tabular truncate">{progress.total}</p>
                <p className="text-[10px] text-muted-foreground">Total</p>
              </div>
              <div className="rounded-lg bg-surface-subtle p-2">
                <p className="text-lg font-bold font-mono-tabular text-success truncate">
                  {Math.round((progress.current / progress.total) * 100)}%
                </p>
                <p className="text-[10px] text-muted-foreground">Progreso</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="rounded-xl bg-surface-subtle border border-border-subtle p-4">
        <p className="text-xs text-muted-foreground text-center leading-relaxed">
          <span className="font-medium">NOTA:</span> La migración puede tardar unos minutos según la
          cantidad de datos. Mantén la app abierta y no la cierres hasta que termine.
        </p>
      </div>
    </motion.div>
  );
}

function CompleteStep({ result, onContinue }: { result: MigrationResult | null; onContinue: () => void }) {
  const stats = result?.stats;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      <div className="space-y-4">
        <IconBadge tone="success">
          <CheckCircle2 className="size-10" strokeWidth={1.5} aria-hidden="true" />
        </IconBadge>
        <StepHeading
          title="¡Migración completada!"
          description="Todos tus datos están ahora seguros en la nube y sincronizados entre dispositivos."
        />
      </div>

      <Card className="border-border-subtle bg-card">
        <CardHeader>
          <CardTitle className="text-base">Resumen</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3">
            {stats && (
              <>
                <StatItem icon={<Database className="size-5" aria-hidden="true" />} label="Cuentas" value={stats.accounts} />
                <StatItem icon={<HardDrive className="size-5" aria-hidden="true" />} label="Movimientos" value={stats.transactions} />
                <StatItem icon={<CheckCircle className="size-5" aria-hidden="true" />} label="Conceptos fijos" value={stats.fixedItems} />
                <StatItem icon={<ArrowRight className="size-5 rotate-45" aria-hidden="true" />} label="Metas" value={stats.goals} />
                <StatItem icon={<Database className="size-5" aria-hidden="true" />} label="Deudas" value={stats.debts} />
                <StatItem icon={<CheckCircle className="size-5" aria-hidden="true" />} label="Abonos de deudas" value={stats.debtPayments} />
                <StatItem icon={<CloudUpload className="size-5" aria-hidden="true" />} label="Recibos subidos" value={stats.receipts} />
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Button onClick={onContinue} className="w-full h-12 rounded-lg font-semibold">
        Continuar a la app
        <ArrowRight className="size-5 ml-2" aria-hidden="true" />
      </Button>
    </motion.div>
  );
}

function ErrorStep({ error, onRetry, onSkip }: { error?: string; onRetry: () => void; onSkip: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      <div className="space-y-4">
        <IconBadge tone="destructive">
          <AlertCircle className="size-10" strokeWidth={1.5} aria-hidden="true" />
        </IconBadge>
        <StepHeading
          title="Error en la migración"
          description={error || "Ocurrió un error inesperado"}
        />
      </div>

      <Card className="border-destructive/30 bg-destructive/5">
        <CardContent className="p-4">
          <p className="text-sm text-destructive">
            Puedes reintentar la migración o contactar soporte si el problema persiste.
          </p>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <Button onClick={onRetry} className="w-full h-12 rounded-lg font-semibold">
          Reintentar migración
        </Button>
        <Button onClick={onSkip} variant="ghost" className="w-full h-11 rounded-lg text-muted-foreground hover:text-foreground">
          Omitir por ahora
        </Button>
      </div>
    </motion.div>
  );
}

function MigracionNubeContent() {
  const { session } = useAuth();
  const { hasLocalData } = useFinance();
  const [progress, setProgress] = useState<MigrationProgress | null>(null);
  const [result, setResult] = useState<MigrationResult | null>(null);
  const [isMigrating, setIsMigrating] = useState(false);
  const [step, setStep] = useState<"welcome" | "migrating" | "complete" | "error">("welcome");

  const needsMigration = isSupabaseEnabled && session && hasLocalData();

  const startMigration = async () => {
    setIsMigrating(true);
    setStep("migrating");
    const migrationResult = await migrateLocalDataToSupabase((p) => setProgress(p));
    setResult(migrationResult);
    if (migrationResult.success) {
      setStep("complete");
      toast.success("¡Migración completada!");
    } else {
      setStep("error");
      toast.error(migrationResult.error || "Error en la migración");
    }
    setIsMigrating(false);
  };

  const handleRetry = () => {
    setStep("welcome");
    setResult(null);
    setProgress(null);
  };

  const handleSkip = () => {
    localStorage.setItem("finance-pal-migration-skipped", "true");
    window.location.href = "/";
  };

  const handleContinue = () => {
    window.location.href = "/";
  };

  useEffect(() => {
    if (!needsMigration) window.location.href = "/";
  }, [needsMigration]);

  if (!needsMigration) return null;

  const localStats = useFinance.getState();
  const stats = {
    accounts: localStats.accounts.length,
    transactions: localStats.transactions.length,
    fixedItems: localStats.fixedItems.length,
    goals: localStats.goals.length,
    debts: localStats.debts.length,
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <PageHeader title="Migrando a la nube" subtitle="Tu historial financiero se respalda en Supabase" />

      <section className="flex-1 overflow-y-auto" aria-label="Asistente de migración">
        <div className="mx-auto w-full max-w-md px-4 sm:px-6 py-6">
          {step === "welcome" && (
            <WelcomeStep stats={stats} onStart={startMigration} onSkip={handleSkip} />
          )}
          {step === "migrating" && <MigratingStep progress={progress} />}
          {step === "complete" && <CompleteStep result={result} onContinue={handleContinue} />}
          {step === "error" && (
            <ErrorStep error={result?.error} onRetry={handleRetry} onSkip={handleSkip} />
          )}
          {isMigrating && step !== "migrating" && <span className="sr-only">Migrando</span>}
        </div>
      </section>
    </div>
  );
}

export default MigracionNubeContent;
