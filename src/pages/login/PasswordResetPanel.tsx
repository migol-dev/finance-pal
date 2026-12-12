import React, { useMemo, useState } from "react";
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

export function PasswordResetPanel({
  mode,
  initialEmail = "",
  onBackToLogin,
  onUpdateComplete,
}: PasswordResetPanelProps) {
  const [email, setEmail] = useState(initialEmail);
  const [requestSent, setRequestSent] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const strength = useMemo(
    () => calculatePasswordStrength(newPassword),
    [newPassword],
  );

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || submitting) return;

    if (!(await checkAuthRateLimit("password_reset"))) return;

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const redirectTo = getPasswordResetRedirectUri();
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo,
      });
      if (error && /rate limit|too many/i.test(error.message ?? "")) {
        setErrorMessage(getSafeAuthError(error, "Demasiados intentos. Intenta más tarde."));
        return;
      }
      // Generic response prevents account enumeration even when email is absent.
      setRequestSent(true);
      toast.success("Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.");
    } catch (err) {
      setErrorMessage(getSafeAuthError(err, "No se pudo procesar la solicitud de recuperación."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (newPassword.length < 12) {
      setErrorMessage("La nueva contraseña debe tener al menos 12 caracteres.");
      return;
    }
    if (strength.score < 2) {
      setErrorMessage("La contraseña es demasiado débil. Combina mayúsculas, minúsculas y números o símbolos.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("Las contraseñas no coinciden.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const { data, error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setErrorMessage(getSafeAuthError(error, "No se pudo actualizar tu contraseña."));
        return;
      }

      const userId = data?.user?.id;
      if (userId) {
        await audit.passwordChanged(userId, { flow: "recovery" }).catch(() => undefined);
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

  if (mode === "request") {
    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <h3 className="font-display-v2 text-2xl font-normal">Recuperar Contraseña</h3>
          <p className="text-xs text-[#6E6A63] dark:text-[#8E8D8A]">
            Ingresa tu correo electrónico para enviarte un enlace seguro de restablecimiento.
          </p>
        </div>

        {requestSent ? (
          <div className="rounded-xl border border-[#1F7A5A]/30 bg-[#1F7A5A]/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-[#1F7A5A] text-xs font-semibold">
              <CheckCircle2 className="size-4 shrink-0" />
              Solicitud enviada
            </div>
            <p className="text-xs text-foreground leading-relaxed">
              Si el correo está registrado, recibirás un enlace para restablecer tu contraseña. Revisa tu bandeja de entrada o carpeta de spam.
            </p>
          </div>
        ) : (
          <form onSubmit={handleRequestSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="recovery-email"
                className="text-xs font-mono-tabular uppercase tracking-wider text-[#6E6A63] dark:text-[#8E8D8A]"
              >
                Correo Electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#6E6A63] dark:text-[#8E8D8A]" strokeWidth={1.5} />
                <input
                  id="recovery-email"
                  type="email"
                  placeholder="nombre@ejemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-xl bg-[#FAF8F5] dark:bg-white/[0.03] border border-[#E4E0D8] dark:border-white/10 text-xs text-foreground placeholder:text-[#6E6A63] dark:placeholder:text-[#8E8D8A] focus:outline-none focus:border-[#2383E2] focus-visible:ring-2 focus-visible:ring-[#2383E2] transition"
                />
              </div>
            </div>

            {errorMessage && (
              <p role="alert" className="text-xs text-destructive font-medium">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !email.trim()}
              className="w-full py-3 min-h-[44px] rounded-xl bg-[#191918] dark:bg-white text-white dark:text-[#0C0C0B] font-semibold text-xs font-mono-tabular flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
            >
              {submitting ? <Loader2 className="size-4 animate-spin" /> : "Enviar enlace de recuperación"}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={onBackToLogin}
          className="w-full py-2.5 min-h-[44px] rounded-xl text-xs text-[#6E6A63] dark:text-[#8E8D8A] hover:text-foreground flex items-center justify-center gap-1.5 transition"
        >
          <ArrowLeft className="size-3.5" />
          Volver a iniciar sesión
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="text-center space-y-2">
        <div className="size-12 rounded-xl bg-[#2383E2]/10 text-[#2383E2] flex items-center justify-center mx-auto">
          <KeyRound className="size-6" strokeWidth={1.5} />
        </div>
        <h1 className="font-display-v2 text-2xl font-normal">Nueva Contraseña</h1>
        <p className="text-xs text-[#6E6A63] dark:text-[#8E8D8A]">
          Define una nueva contraseña de al menos 12 caracteres para proteger tu cuenta.
        </p>
      </div>

      <form onSubmit={handleUpdateSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="recovery-new-password"
            className="text-xs font-mono-tabular uppercase tracking-wider text-[#6E6A63] dark:text-[#8E8D8A]"
          >
            Nueva Contraseña (mínimo 12 caracteres)
          </label>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#6E6A63] dark:text-[#8E8D8A]" strokeWidth={1.5} />
            <input
              id="recovery-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              minLength={12}
              required
              className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-xl bg-[#FAF8F5] dark:bg-white/[0.03] border border-[#E4E0D8] dark:border-white/10 text-xs text-foreground font-mono focus:outline-none focus:border-[#2383E2]"
            />
          </div>
          {newPassword.length > 0 && (
            <div className="flex items-center justify-between text-[11px] font-mono-tabular">
              <span className={`font-semibold ${strength.color}`}>{strength.label}</span>
              <span className="text-[#6E6A63] dark:text-[#8E8D8A]">
                {strength.feedback.length > 0 ? `Falta: ${strength.feedback.join(", ")}` : "Segura"}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="recovery-confirm-password"
            className="text-xs font-mono-tabular uppercase tracking-wider text-[#6E6A63] dark:text-[#8E8D8A]"
          >
            Confirmar Nueva Contraseña
          </label>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[#6E6A63] dark:text-[#8E8D8A]" strokeWidth={1.5} />
            <input
              id="recovery-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              minLength={12}
              required
              className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-xl bg-[#FAF8F5] dark:bg-white/[0.03] border border-[#E4E0D8] dark:border-white/10 text-xs text-foreground font-mono focus:outline-none focus:border-[#2383E2]"
            />
          </div>
        </div>

        {errorMessage && (
          <p role="alert" className="text-xs text-destructive font-medium">
            {errorMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 min-h-[44px] rounded-xl bg-[#191918] dark:bg-white text-white dark:text-[#0C0C0B] font-semibold text-xs font-mono-tabular flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
        >
          {submitting ? <Loader2 className="size-4 animate-spin" /> : "Guardar nueva contraseña"}
        </button>

        <button
          type="button"
          onClick={onBackToLogin}
          className="w-full py-2.5 min-h-[44px] rounded-xl text-xs text-[#6E6A63] dark:text-[#8E8D8A] hover:text-foreground flex items-center justify-center gap-1.5 transition"
        >
          <ArrowLeft className="size-3.5" />
          Cancelar
        </button>
      </form>
    </div>
  );
}
