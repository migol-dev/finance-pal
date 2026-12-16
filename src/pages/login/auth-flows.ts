import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/lib/supabase";
import { checkHibpPwnedPassword } from "@/lib/rate-limiter";
import { getValidatedRedirectUri } from "./auth-helpers";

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
