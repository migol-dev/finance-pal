import type React from "react";
import { ArrowLeft, Key, Loader2, ShieldCheck } from "lucide-react";

interface LoginMfaStepProps {
  code: string;
  verifying: boolean;
  onCodeChange: (code: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

function LoginMfaHeader() {
  return (
    <div className="text-center space-y-2">
      <span className="size-11 rounded-lg bg-primary/10 text-primary flex items-center justify-center mx-auto">
        <ShieldCheck className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
        Verificación 2FA
      </h1>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Ingresa el código de 6 dígitos generado por tu aplicación de autenticación TOTP.
      </p>
    </div>
  );
}

function LoginMfaForm({
  code,
  verifying,
  onCodeChange,
  onSubmit,
  onCancel,
}: LoginMfaStepProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4 font-mono-tabular">
      <div className="space-y-1.5">
        <label htmlFor="login-mfa" className="text-xs font-medium text-muted-foreground">
          Código de verificación
        </label>
        <div className="relative">
          <Key
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            id="login-mfa"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            placeholder="123456"
            spellCheck={false}
            className="w-full pl-9 pr-3 min-h-[48px] rounded-lg bg-background border border-border-subtle text-center text-lg tracking-[0.3em] font-mono-tabular text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            value={code}
            onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, ""))}
            autoFocus
            required
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={verifying || code.length !== 6}
        className="w-full min-h-[48px] rounded-lg bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {verifying ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          "Verificar código"
        )}
      </button>

      <button
        type="button"
        onClick={onCancel}
        className="w-full min-h-[48px] rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-surface-subtle flex items-center justify-center gap-1.5 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Cancelar e iniciar con otra cuenta
      </button>
    </form>
  );
}

export function LoginMfaStep(props: LoginMfaStepProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-sm rounded-xl border border-border-subtle bg-card p-6 sm:p-8 space-y-6">
        <LoginMfaHeader />
        <LoginMfaForm {...props} />
      </div>
    </div>
  );
}
