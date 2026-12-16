import React, { useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { audit } from "@/lib/audit-logger";
import {
  calculatePasswordStrength,
  checkAuthRateLimit,
  getPasswordResetRedirectUri,
  getSafeAuthError,
} from "./auth-helpers";

interface PasswordResetPanelProps {
  mode: "request" | "update";
  initialEmail?: string;
  onBackToLogin: () => void;
  onUpdateComplete: () => void;
}

interface PasswordStrength {
  score: number;
  label: string;
  feedback: string[];
}

const FIELD_CLASS =
  "w-full pl-9 pr-3 min-h-[48px] rounded-lg bg-background border border-border-subtle text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

async function sendRecoveryRequest(email: string): Promise<string | null> {
  const redirectTo = getPasswordResetRedirectUri();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error && /rate limit|too many/i.test(error.message ?? "")) {
    return getSafeAuthError(error, "Demasiados intentos. Intenta más tarde.");
  }
  return null;
}

async function updateRecoveryPassword(password: string): Promise<string | null> {
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) return getSafeAuthError(error, "No se pudo actualizar tu contraseña.");
  const userId = data?.user?.id;
  if (userId) {
    await audit.passwordChanged(userId, { flow: "recovery" }).catch(() => undefined);
  }
  return null;
}

function validateRecoveryUpdate(password: string, confirm: string, score: number): string | null {
  if (password.length < 12) return "La nueva contraseña debe tener al menos 12 caracteres.";
  if (score < 2) {
    return "La contraseña es demasiado débil. Combina mayúsculas, minúsculas y números o símbolos.";
  }
  if (password !== confirm) return "Las contraseñas no coinciden.";
  return null;
}

function FormAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive font-medium">
      {message}
    </p>
  );
}

function BackToLoginButton({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="w-full min-h-[48px] rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-surface-subtle flex items-center justify-center gap-1.5 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}

function PrimarySubmitButton({
  label,
  disabled = false,
  submitting,
}: {
  label: string;
  disabled?: boolean;
  submitting: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={disabled || submitting}
      className="w-full min-h-[48px] rounded-lg bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : label}
    </button>
  );
}

function PasswordResetHeader({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
}) {
  return (
    <div className={Icon ? "text-center space-y-2" : "space-y-1"}>
      {Icon && (
        <span className="size-11 rounded-lg bg-primary/10 text-primary flex items-center justify-center mx-auto">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
      )}
      <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
      <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}

function RecoveryRequestSent({ onBackToLogin }: { onBackToLogin: () => void }) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 space-y-2">
        <div className="flex items-center gap-2 text-primary text-xs font-semibold">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          Solicitud enviada
        </div>
        <p className="text-xs text-foreground leading-relaxed">
          Si el correo está registrado, recibirás un enlace para restablecer tu contraseña. Revisa
          tu bandeja de entrada o carpeta de spam.
        </p>
      </div>
      <BackToLoginButton label="Volver a iniciar sesión" onBack={onBackToLogin} />
    </div>
  );
}

function RecoveryRequestForm({
  email,
  submitting,
  errorMessage,
  onEmailChange,
  onSubmit,
  onBackToLogin,
}: {
  email: string;
  submitting: boolean;
  errorMessage: string | null;
  onEmailChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onBackToLogin: () => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="recovery-email" className="text-xs font-medium text-muted-foreground">
          Correo Electrónico
        </label>
        <div className="relative">
          <Mail
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            id="recovery-email"
            type="email"
            placeholder="nombre@ejemplo.com"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            autoComplete="email"
            spellCheck={false}
            required
            className={FIELD_CLASS}
          />
        </div>
      </div>
      <FormAlert message={errorMessage} />
      <PrimarySubmitButton
        label="Enviar enlace de recuperación"
        disabled={!email.trim()}
        submitting={submitting}
      />
      <BackToLoginButton label="Volver a iniciar sesión" onBack={onBackToLogin} />
    </form>
  );
}

function PasswordResetRequest({
  initialEmail,
  onBackToLogin,
}: {
  initialEmail: string;
  onBackToLogin: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [requestSent, setRequestSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || submitting) return;
    if (!(await checkAuthRateLimit("password_reset"))) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const error = await sendRecoveryRequest(trimmed);
      if (error) {
        setErrorMessage(error);
        return;
      }
      setRequestSent(true);
      toast.success("Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.");
    } catch (err) {
      setErrorMessage(getSafeAuthError(err, "No se pudo procesar la solicitud de recuperación."));
    } finally {
      setSubmitting(false);
    }
  };

  if (requestSent) return <RecoveryRequestSent onBackToLogin={onBackToLogin} />;
  return (
    <div className="space-y-5">
      <PasswordResetHeader
        title="Recuperar Contraseña"
        description="Ingresa tu correo electrónico para enviarte un enlace seguro de restablecimiento."
      />
      <RecoveryRequestForm
        email={email}
        submitting={submitting}
        errorMessage={errorMessage}
        onEmailChange={setEmail}
        onSubmit={handleRequestSubmit}
        onBackToLogin={onBackToLogin}
      />
    </div>
  );
}

function strengthTone(score: number): string {
  if (score >= 3) return "text-primary";
  if (score === 2) return "text-warning";
  return "text-destructive";
}

function PasswordStrengthHint({ strength }: { strength: PasswordStrength }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular">
      <span className={`font-semibold ${strengthTone(strength.score)}`}>{strength.label}</span>
      <span className="text-muted-foreground text-right">
        {strength.feedback.length > 0
          ? `Falta: ${strength.feedback.join(", ")}`
          : "Cumple todos los requisitos"}
      </span>
    </div>
  );
}

function RecoveryPasswordField({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <Lock
          className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          id={id}
          type="password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          minLength={12}
          required
          className={`${FIELD_CLASS} font-mono`}
        />
      </div>
      {children}
    </div>
  );
}

function RecoveryUpdateForm({
  newPassword,
  confirmPassword,
  submitting,
  errorMessage,
  strength,
  onNewPasswordChange,
  onConfirmChange,
  onSubmit,
  onBackToLogin,
}: {
  newPassword: string;
  confirmPassword: string;
  submitting: boolean;
  errorMessage: string | null;
  strength: PasswordStrength;
  onNewPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onBackToLogin: () => void;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <RecoveryPasswordField
        id="recovery-new-password"
        label="Nueva Contraseña (mínimo 12 caracteres)"
        value={newPassword}
        onChange={onNewPasswordChange}
      >
        {newPassword.length > 0 && <PasswordStrengthHint strength={strength} />}
      </RecoveryPasswordField>

      <RecoveryPasswordField
        id="recovery-confirm-password"
        label="Confirmar Nueva Contraseña"
        value={confirmPassword}
        onChange={onConfirmChange}
      />

      <FormAlert message={errorMessage} />
      <PrimarySubmitButton label="Guardar nueva contraseña" submitting={submitting} />
      <BackToLoginButton label="Cancelar" onBack={onBackToLogin} />
    </form>
  );
}

function PasswordResetUpdate({
  onBackToLogin,
  onUpdateComplete,
}: {
  onBackToLogin: () => void;
  onUpdateComplete: () => void;
}) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const strength = useMemo(() => calculatePasswordStrength(newPassword), [newPassword]);

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const validation = validateRecoveryUpdate(newPassword, confirmPassword, strength.score);
    if (validation) {
      setErrorMessage(validation);
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const error = await updateRecoveryPassword(newPassword);
      if (error) {
        setErrorMessage(error);
        return;
      }
      toast.success("Tu contraseña ha sido actualizada correctamente.");
      setNewPassword("");
      setConfirmPassword("");
      onUpdateComplete();
    } catch (err) {
      setErrorMessage(getSafeAuthError(err, "No se pudo actualizar tu contraseña."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PasswordResetHeader
        title="Nueva Contraseña"
        description="Define una nueva contraseña de al menos 12 caracteres para proteger tu cuenta."
        icon={KeyRound}
      />
      <RecoveryUpdateForm
        newPassword={newPassword}
        confirmPassword={confirmPassword}
        submitting={submitting}
        errorMessage={errorMessage}
        strength={strength}
        onNewPasswordChange={setNewPassword}
        onConfirmChange={setConfirmPassword}
        onSubmit={handleUpdateSubmit}
        onBackToLogin={onBackToLogin}
      />
    </div>
  );
}

export function PasswordResetPanel({
  mode,
  initialEmail = "",
  onBackToLogin,
  onUpdateComplete,
}: PasswordResetPanelProps) {
  if (mode === "request") {
    return <PasswordResetRequest initialEmail={initialEmail} onBackToLogin={onBackToLogin} />;
  }
  return <PasswordResetUpdate onBackToLogin={onBackToLogin} onUpdateComplete={onUpdateComplete} />;
}
