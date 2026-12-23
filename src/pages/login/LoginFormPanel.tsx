import React, { useMemo, useState } from "react";
import { Loader2, Lock, LogIn, Mail, Monitor, Moon, Sun, UserPlus } from "lucide-react";
import { BrandLogo } from "@/components/app/BrandLogo";
import { useFinance } from "@/store/finance-store";
import { cn } from "@/lib/utils";
import { calculatePasswordStrength } from "./auth-helpers";
import type { OAuthProvider } from "./auth-flows";
import { PasswordResetPanel } from "./PasswordResetPanel";

export interface LoginFormPanelProps {
  isLogin: boolean;
  email: string;
  password: string;
  loading: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onToggleMode: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onOAuth: (provider: OAuthProvider) => void;
}

const FIELD_CLASS =
  "w-full pl-9 pr-3 min-h-[48px] rounded-lg bg-background border border-border-subtle text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const THEME_OPTIONS = [
  { key: "system", label: "Auto", title: "Tema del sistema", icon: Monitor },
  { key: "light", label: "Claro", title: "Tema claro", icon: Sun },
  { key: "dark", label: "Oscuro", title: "Tema oscuro", icon: Moon },
] as const;

function GoogleIcon() {
  return (
    <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg className="size-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.536-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
    </svg>
  );
}

function ThemeSwitcher() {
  const currentTheme = useFinance((s) => s.theme);
  const setTheme = useFinance((s) => s.setTheme);
  return (
    <div
      role="radiogroup"
      aria-label="Selector de tema visual"
      className="inline-flex p-0.5 rounded-lg bg-surface-subtle border border-border-subtle shrink-0 self-start"
    >
      {THEME_OPTIONS.map(({ key, label, title, icon: Icon }) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={currentTheme === key}
          aria-label={label}
          title={title}
          onClick={() => setTheme(key)}
          className={cn(
            "flex items-center justify-center gap-1 px-2 min-h-[48px] min-w-[48px] sm:min-h-[36px] sm:min-w-[36px] rounded-md text-xs transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            currentTheme === key
              ? "bg-card text-foreground font-semibold shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}

function LoginBrandMark() {
  return (
    <div className="flex lg:hidden items-center gap-3 pb-5 border-b border-border-subtle">
      <BrandLogo size="md" />
      <div>
        <p className="text-lg font-semibold text-foreground leading-tight">Finance Pal</p>
        <p className="text-xs text-muted-foreground">Gestión patrimonial privada</p>
      </div>
    </div>
  );
}

function LoginEmailField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="login-email" className="text-xs font-medium text-muted-foreground">
        Correo Electrónico
      </label>
      <div className="relative">
        <Mail
          className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          id="login-email"
          type="email"
          placeholder="nombre@ejemplo.com"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="email"
          spellCheck={false}
          required
          className={FIELD_CLASS}
        />
      </div>
    </div>
  );
}

function LoginPasswordField({
  value,
  isLogin,
  onChange,
  onForgotPassword,
}: {
  value: string;
  isLogin: boolean;
  onChange: (value: string) => void;
  onForgotPassword: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="login-password" className="text-xs font-medium text-muted-foreground">
          Contraseña {isLogin ? "" : "(mínimo 12 caracteres)"}
        </label>
        {isLogin && (
          <button
            type="button"
            onClick={onForgotPassword}
            className="min-h-[48px] sm:min-h-[36px] inline-flex items-center rounded-lg px-2 text-xs font-medium text-primary hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            ¿Olvidaste tu contraseña?
          </button>
        )}
      </div>
      <div className="relative">
        <Lock
          className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          id="login-password"
          type="password"
          placeholder="••••••••••••"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={isLogin ? "current-password" : "new-password"}
          required
          minLength={isLogin ? undefined : 12}
          className={`${FIELD_CLASS} font-mono`}
        />
      </div>
    </div>
  );
}

function strengthTone(score: number): { text: string; bar: string } {
  if (score >= 3) return { text: "text-primary", bar: "bg-primary" };
  if (score === 2) return { text: "text-warning", bar: "bg-warning" };
  return { text: "text-destructive", bar: "bg-destructive" };
}

function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = useMemo(() => calculatePasswordStrength(password), [password]);
  const tone = strengthTone(strength.score);
  const width = `${((strength.score + 1) / 5) * 100}%`;
  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular">
        <span className={`font-semibold ${tone.text}`}>{strength.label}</span>
        <span className="text-muted-foreground text-right">
          {strength.feedback.length > 0
            ? `Falta: ${strength.feedback.join(", ")}`
            : "Cumple todos los requisitos"}
        </span>
      </div>
      <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${tone.bar} transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none`}
          style={{ width }}
        />
      </div>
    </div>
  );
}

function LoginSubmitButton({ loading, isLogin }: { loading: boolean; isLogin: boolean }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full mt-2 min-h-[48px] rounded-lg bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-75 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : isLogin ? (
        <>
          <LogIn className="size-4" aria-hidden="true" />
          Iniciar Sesión
        </>
      ) : (
        <>
          <UserPlus className="size-4" aria-hidden="true" />
          Crear Cuenta
        </>
      )}
    </button>
  );
}

function LoginOAuthButtons({
  loading,
  onOAuth,
}: {
  loading: boolean;
  onOAuth: (provider: OAuthProvider) => void;
}) {
  const buttonClass =
    "min-h-[48px] rounded-lg border border-border-subtle bg-card px-3 text-sm font-medium text-foreground flex items-center justify-center gap-2 hover:bg-surface-subtle transition-colors duration-75 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
  return (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        disabled={loading}
        onClick={() => onOAuth("google")}
        className={buttonClass}
      >
        <GoogleIcon />
        Google
      </button>
      <button
        type="button"
        disabled={loading}
        onClick={() => onOAuth("github")}
        className={buttonClass}
      >
        <GitHubIcon />
        GitHub
      </button>
    </div>
  );
}

function LoginForm({
  isLogin,
  email,
  password,
  loading,
  onEmailChange,
  onPasswordChange,
  onToggleMode,
  onSubmit,
  onOAuth,
  onForgotPassword,
}: LoginFormPanelProps & { onForgotPassword: () => void }) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <LoginEmailField value={email} onChange={onEmailChange} />
      <LoginPasswordField
        value={password}
        isLogin={isLogin}
        onChange={onPasswordChange}
        onForgotPassword={onForgotPassword}
      />
      {!isLogin && <PasswordStrengthMeter password={password} />}
      <LoginSubmitButton loading={loading} isLogin={isLogin} />

      <div className="relative my-4">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border-subtle" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-card px-3 text-xs text-muted-foreground">O continúa con</span>
        </div>
      </div>

      <LoginOAuthButtons loading={loading} onOAuth={onOAuth} />

      <div className="text-center pt-2">
        <button
          type="button"
          onClick={onToggleMode}
          className="min-h-[48px] inline-flex items-center justify-center p-2 rounded-lg text-xs font-medium text-primary hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {isLogin
            ? "¿No tienes una cuenta aún? Regístrate aquí"
            : "¿Ya tienes una cuenta registrada? Inicia sesión"}
        </button>
      </div>
    </form>
  );
}

export function LoginFormPanel(props: LoginFormPanelProps) {
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  return (
    <div className="w-full max-w-md mx-auto space-y-6">
      <LoginBrandMark />
      {showForgotPassword ? (
        <PasswordResetPanel
          mode="request"
          initialEmail={props.email}
          onBackToLogin={() => setShowForgotPassword(false)}
          onUpdateComplete={() => setShowForgotPassword(false)}
        />
      ) : (
        <>
          <div className="flex flex-col-reverse sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                {props.isLogin ? "Iniciar Sesión" : "Crear una Cuenta"}
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">
                {props.isLogin
                  ? "Accede a tus cuentas, metas y patrimonio con tus credenciales."
                  : "Comienza a organizar tu patrimonio con soberanía de datos."}
              </p>
            </div>
            <ThemeSwitcher />
          </div>
          <LoginForm {...props} onForgotPassword={() => setShowForgotPassword(true)} />
        </>
      )}
    </div>
  );
}
