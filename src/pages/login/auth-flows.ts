import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/lib/supabase";
import { audit } from "@/lib/audit-logger";
import { checkHibpPwnedPassword, validatePasswordStrength } from "@/lib/rate-limiter";
import { getPasswordResetRedirectUri, getSafeAuthError, getValidatedRedirectUri } from "./auth-helpers";

export type OAuthProvider = "google" | "github";

interface OAuthOptions {
  redirectTo: string;
  skipBrowserRedirect?: boolean;
  queryParams?: Record<string, string>;
  scopes?: string;
}

export async function startOAuthFlow(provider: OAuthProvider): Promise<void> {
  const redirectTo = getValidatedRedirectUri(provider);
  const isNative = Capacitor.isNativePlatform();
  const options: OAuthOptions = { redirectTo };
  if (isNative) options.skipBrowserRedirect = true;
  if (provider === "google") {
    options.queryParams = { access_type: "offline", prompt: "consent" };
  } else {
    options.scopes = "read:user user:email";
  }

  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options });
  if (error) throw error;
  if (isNative && data?.url) {
    Browser.open({ url: data.url });
  }
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUpWithEmail(email: string, password: string): Promise<string | null> {
  const hibp = await checkHibpPwnedPassword(password);
  if (hibp.pwned) {
    return hibp.message ?? "Esta contraseña ha sido filtrada públicamente. Elige otra diferente.";
  }
  const { error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return null;
}

export async function resolveMfaFactorId(factorId: string | null): Promise<string> {
  if (factorId) return factorId;
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  const totp = data?.all?.find(
    (f: { id: string; factor_type: string; status: string }) =>
      f.factor_type === "totp" && f.status === "verified",
  );
  if (!totp) throw new Error("No se encontró el factor de autenticación");
  return totp.id;
}

export async function verifyMfaChallenge(factorId: string, code: string): Promise<void> {
  const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  });
  if (challengeError) throw challengeError;

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challengeData.id,
    code,
  });
  if (verifyError) throw verifyError;
}

function isNetworkOrServerAuthError(error: { message?: string; status?: number }): boolean {
  if (typeof error.status === "number" && error.status >= 500) return true;
  return /fetch|network|timeout|unavailable|connection|offline|failed to fetch/i.test(error.message ?? "");
}

export async function sendRecoveryRequest(email: string): Promise<string | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Sin conexión a internet. Verifica tu red e inténtalo de nuevo.";
  }
  const redirectTo = getPasswordResetRedirectUri();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (!error) return null;
  if (/rate limit|too many/i.test(error.message ?? "")) {
    return getSafeAuthError(error, "Demasiados intentos. Intenta más tarde.");
  }
  if (isNetworkOrServerAuthError(error)) {
    return "No se pudo conectar con el servicio de recuperación. Inténtalo de nuevo más tarde.";
  }
  return null;
}

export async function revokeOtherSessions(userId?: string): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: "others" });
  } catch {
    // Non-blocking fallback when offline/mocked without scope support.
  }
  if (!userId) return;
  try {
    const currentDeviceId = localStorage.getItem("finance-pal-device-id");
    const q = supabase.from("user_sessions").delete().eq("user_id", userId);
    await (currentDeviceId ? q.neq("device_id", currentDeviceId) : q);
  } catch {
    // Non-blocking cleanup.
  }
}

export async function updateRecoveryPassword(password: string): Promise<string | null> {
  const hibp = await checkHibpPwnedPassword(password);
  if (hibp.pwned) {
    return hibp.message ?? "Esta contraseña ha sido filtrada públicamente. Elige otra diferente.";
  }
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) return getSafeAuthError(error, "No se pudo actualizar tu contraseña.");
  const userId = data?.user?.id;
  await revokeOtherSessions(userId);
  if (userId) {
    await audit.passwordChanged(userId, { flow: "recovery", peerSessionsRevoked: true }).catch(() => undefined);
  }
  return null;
}

export function validateRecoveryUpdate(password: string, confirm: string): string | null {
  if (password.length < 12) return "La nueva contraseña debe tener al menos 12 caracteres.";
  const policy = validatePasswordStrength(password);
  if (!policy.valid) {
    return policy.message ?? "La contraseña no cumple los requisitos de seguridad.";
  }
  if (password !== confirm) return "Las contraseñas no coinciden.";
  return null;
}
