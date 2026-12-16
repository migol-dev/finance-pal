import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { useSystemTheme } from "@/hooks/useSystemTheme";
import { syncThemeColorMeta } from "@/lib/theme-sync";
import { useFinance } from "@/store/finance-store";
import type { AccentColor } from "@/lib/accent-palette";
import { getAccentPalette } from "@/lib/accent-palette";
import { validatePasswordStrength } from "@/lib/rate-limiter";
import { audit } from "@/lib/audit-logger";
import { BrandLogo } from "@/components/app/BrandLogo";
import { checkAuthRateLimit, getSafeAuthError } from "./login/auth-helpers";
import {
  resolveMfaFactorId,
  signInWithEmail,
  signUpWithEmail,
  startOAuthFlow,
  verifyMfaChallenge,
  type OAuthProvider,
} from "./login/auth-flows";
import { PasswordResetPanel } from "./login/PasswordResetPanel";
import { LoginHeroPanel } from "./login/LoginHeroPanel";
import { LoginMfaStep } from "./login/LoginMfaStep";
import { LoginFormPanel } from "./login/LoginFormPanel";

function applyLoginTheme(resolvedTheme: string, accentColor: AccentColor) {
  const root = document.documentElement;
  if (resolvedTheme === "dark") root.classList.add("dark");
  else root.classList.remove("dark");

  syncThemeColorMeta();

  const theme = root.classList.contains("dark") ? "dark" : "light";
  const palette = getAccentPalette(theme, accentColor);
  const vars: readonly [string, string][] = [
    ["--accent-hue", String(palette.hue)],
    ["--accent-saturation", palette.saturation],
    ["--accent-lightness", palette.lightness],
    ["--primary", palette.primary],
    ["--ring", palette.ring],
    ["--primary-muted", palette.primaryMuted],
    ["--primary-glow", palette.primaryGlow],
    ["--secondary", palette.secondary],
    ["--secondary-muted", palette.secondaryMuted],
    ["--accent", palette.accent],
    ["--accent-muted", palette.accentMuted],
  ];
  for (const [key, value] of vars) root.style.setProperty(key, value);
}

export function LoginV2() {
  const {
    session,
    mfaRequired,
    isPasswordRecovery,
    signOut,
    checkMfaStatus,
    refreshSession,
    clearPasswordRecovery,
  } = useAuth();
  const recoveryActive = Boolean(isPasswordRecovery);
  const { resolvedTheme } = useSystemTheme();
  const accentColor = useFinance((s) => s.appSettings?.accentColor ?? "emerald");

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [verifyingMfa, setVerifyingMfa] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);

  useEffect(() => {
    applyLoginTheme(resolvedTheme, accentColor);
  }, [resolvedTheme, accentColor]);

  useEffect(() => {
    if (!session || !mfaRequired) return;
    supabase.auth.mfa
      .listFactors()
      .then(({ data, error }) => {
        if (error || !data?.all) return;
        const totp = data.all.find(
          (f: { id: string; factor_type: string; status: string }) =>
            f.factor_type === "totp" && f.status === "verified",
        );
        if (totp) setMfaFactorId(totp.id);
      })
      .catch((err) => {
        console.error(
          "[LoginV2] Failed to list MFA factors:",
          err instanceof Error ? err.message : "unknown_error",
        );
      });
  }, [session, mfaRequired]);

  const handleOAuth = useCallback(async (provider: OAuthProvider) => {
    if (!(await checkAuthRateLimit(`oauth:${provider}`))) return;
    setLoading(true);
    try {
      await startOAuthFlow(provider);
    } catch (error: unknown) {
      toast.error(getSafeAuthError(error, `Error al iniciar sesión con ${provider}`));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!email || !password) {
        toast.error("Por favor llena todos los campos");
        return;
      }
      if (!isLogin) {
        const strength = validatePasswordStrength(password);
        if (!strength.valid) {
          toast.error(
            strength.message ?? "La contraseña no cumple los requisitos de seguridad",
          );
          return;
        }
      }
      if (!(await checkAuthRateLimit(`email:${email.trim().toLowerCase()}`))) return;

      setLoading(true);
      try {
        if (isLogin) {
          await signInWithEmail(email, password);
          const needsMfa = await checkMfaStatus();
          if (!needsMfa) toast.success("Sesión iniciada correctamente");
        } else {
          const blocked = await signUpWithEmail(email, password);
          if (blocked) {
            toast.error(blocked);
            return;
          }
          toast.success("Cuenta creada. Revisa tu correo para verificar.");
        }
      } catch (error: unknown) {
        toast.error(getSafeAuthError(error, "Error de autenticación"));
      } finally {
        setLoading(false);
      }
    },
    [email, password, isLogin, checkMfaStatus],
  );

  const handleMfaSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!mfaCode || mfaCode.length !== 6) {
        toast.error("Introduce el código de 6 dígitos");
        return;
      }
      if (!(await checkAuthRateLimit(`mfa:${session?.user?.id ?? "unknown"}`))) return;

      setVerifyingMfa(true);
      try {
        const factorId = await resolveMfaFactorId(mfaFactorId);
        if (!mfaFactorId) setMfaFactorId(factorId);
        await verifyMfaChallenge(factorId, mfaCode);
        await refreshSession();
        await checkMfaStatus();
        const userId = session?.user?.id;
        if (userId) {
          audit.mfaVerified(userId, { factorId });
          audit.login(userId, {
            provider: session?.user?.app_metadata?.provider ?? "email",
            aal: "aal2",
          });
        }
        toast.success("Autenticación de dos factores verificada");
      } catch (error: unknown) {
        toast.error(getSafeAuthError(error, "Código 2FA incorrecto o expirado"));
      } finally {
        setVerifyingMfa(false);
      }
    },
    [mfaCode, mfaFactorId, session, refreshSession, checkMfaStatus],
  );

  const handleToggleMode = useCallback(() => {
    setIsLogin((prev) => !prev);
    setPassword("");
  }, []);

  if (recoveryActive) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-background text-foreground">
        <div className="w-full max-w-sm p-6 sm:p-8 rounded-xl border border-border-subtle bg-card">
          <PasswordResetPanel
            mode="update"
            onBackToLogin={() => {
              clearPasswordRecovery?.();
              signOut();
            }}
            onUpdateComplete={() => {
              clearPasswordRecovery?.();
              refreshSession?.();
            }}
          />
        </div>
      </div>
    );
  }

  if (session && !mfaRequired) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-background text-foreground">
        <div className="text-center max-w-sm space-y-4">
          <div className="flex justify-center mx-auto">
            <BrandLogo size="lg" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Sesión Activa</h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Ya has iniciado sesión correctamente. Redirigiendo a tu espacio de trabajo...
          </p>
        </div>
      </div>
    );
  }

  if (session && mfaRequired) {
    return (
      <LoginMfaStep
        code={mfaCode}
        verifying={verifyingMfa}
        onCodeChange={setMfaCode}
        onSubmit={handleMfaSubmit}
        onCancel={() => signOut()}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-center">
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-border-subtle bg-card overflow-hidden shadow-sm">
          <LoginHeroPanel />
          <main className="order-1 lg:order-2 lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
            <LoginFormPanel
              isLogin={isLogin}
              email={email}
              password={password}
              loading={loading}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onToggleMode={handleToggleMode}
              onSubmit={handleSubmit}
              onOAuth={handleOAuth}
            />
          </main>
        </div>
      </div>
    </div>
  );
}

export default LoginV2;
