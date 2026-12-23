import { createClient } from "@supabase/supabase-js";
import { supabase, isSupabaseEnabled, supabaseUrl, supabaseAnonKey } from "@/lib/supabase";

export interface MfaFactorSummary {
  id: string;
  factor_type: string;
  status: string;
}

export function isCloudSyncAvailable(): boolean {
  return isSupabaseEnabled;
}

export async function listMfaFactors(): Promise<MfaFactorSummary[]> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return (data?.all ?? []) as MfaFactorSummary[];
}

export async function findVerifiedTotpFactorId(): Promise<string | null> {
  const factors = await listMfaFactors();
  const totp = factors.find((f) => f.factor_type === "totp" && f.status === "verified");
  return totp?.id ?? null;
}

export async function cleanupUnverifiedMfaFactors(): Promise<void> {
  const factors = await listMfaFactors();
  for (const factor of factors) {
    if (factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }
}

export async function enrollTotpFactor(friendlyName: string): Promise<{
  factorId: string;
  qrCode: string;
  secret: string;
} | null> {
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Finance Pal",
    friendlyName,
  });
  if (error) throw error;
  if (!data?.totp?.qr_code) return null;
  const fallback = data.totp as { id?: string; factor_id?: string };
  return {
    factorId: data.id || fallback.id || fallback.factor_id || "",
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

export async function verifyTotpChallenge(factorId: string, code: string): Promise<void> {
  const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  });
  if (challengeError) throw challengeError;
  const { error } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challengeData.id,
    code,
  });
  if (error) throw error;
}

export async function unenrollMfaFactor(factorId: string): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
}

export async function verifyPasswordEphemeral(email: string, password: string): Promise<void> {
  const tempClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { error } = await tempClient.auth.signInWithPassword({ email, password });
  if (error) throw new Error("Contraseña actual incorrecta");
}

export async function updateUserEmail(email: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email });
  if (error) throw error;
}

export async function updateUserPasswordAndRevokePeers(
  password: string,
  userId?: string,
): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  try {
    await supabase.auth.signOut({ scope: "others" });
  } catch {
    // Best-effort revocation when offline.
  }
  if (!userId) return;
  try {
    const currentDeviceId = localStorage.getItem("finance-pal-device-id");
    const q = supabase.from("user_sessions").delete().eq("user_id", userId);
    await (currentDeviceId ? q.neq("device_id", currentDeviceId) : q);
  } catch {
    // Best-effort peer row cleanup.
  }
}
