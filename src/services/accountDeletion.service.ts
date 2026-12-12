import { audit, clearAuditLogs } from '@/lib/audit-logger';
import { purgeAllEncryptedStorage } from '@/lib/encrypted-storage';
import { queryClient } from '@/lib/queryClient';
import { isSupabaseEnabled, supabase } from '@/lib/supabase';
import { useFinance } from '@/store/finance-store';
import { useSyncStore } from '@/store/sync-store';

export const DELETE_ACCOUNT_CONFIRMATION = 'ELIMINAR MI CUENTA';

export interface DeleteAccountParams {
  confirmation: string;
  password?: string;
}

export interface DeleteAccountResult {
  success: boolean;
  deletedUserId: string;
}

async function extractFunctionError(error: unknown, data: unknown): Promise<string> {
  if (data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string') {
    return (data as { error: string }).error;
  }

  if (error && typeof error === 'object') {
    const context = (error as { context?: unknown }).context;
    if (context && typeof (context as { json?: unknown }).json === 'function') {
      try {
        const body = (await (context as Response).json()) as { error?: unknown };
        if (typeof body?.error === 'string' && body.error.trim().length > 0) {
          return body.error;
        }
      } catch {
        // Fallback to top-level error message
      }
    }
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return msg;
    }
  }

  return 'No se pudo eliminar tu cuenta. Intenta de nuevo.';
}

export async function purgeLocalAccountArtifacts(userId?: string): Promise<void> {
  useFinance.getState().resetAll();
  useSyncStore.getState().clearQueue();

  await purgeAllEncryptedStorage(userId).catch(() => undefined);
  await clearAuditLogs().catch(() => undefined);

  try {
    localStorage.clear();
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  try {
    sessionStorage.clear();
  } catch {
    // Ignore sessionStorage errors
  }

  queryClient.clear();

  if (isSupabaseEnabled) {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
}

export async function deleteCurrentAccount(params: DeleteAccountParams): Promise<DeleteAccountResult> {
  if (!isSupabaseEnabled) {
    throw new Error('La eliminación de cuenta requiere sincronización con la nube activa.');
  }

  if (params.confirmation.trim() !== DELETE_ACCOUNT_CONFIRMATION) {
    throw new Error(`Escribe exactamente "${DELETE_ACCOUNT_CONFIRMATION}" para confirmar.`);
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const session = sessionData?.session;
  if (sessionError || !session?.access_token || !session.user?.id) {
    throw new Error('No hay una sesión activa válida. Inicia sesión nuevamente.');
  }

  const userId = session.user.id;
  const trimmedPassword = params.password?.trim() ?? '';

  await audit
    .accountDeleted(userId, {
      reauthMethod: trimmedPassword.length > 0 ? 'password' : 'recent_session',
    })
    .catch(() => undefined);

  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: {
      confirmation: params.confirmation.trim(),
      ...(trimmedPassword.length > 0 ? { password: trimmedPassword } : {}),
    },
  });

  if (error || !(data && typeof data === 'object' && (data as { success?: boolean }).success)) {
    const message = await extractFunctionError(error, data);
    throw new Error(message);
  }

  await purgeLocalAccountArtifacts(userId);

  return {
    success: true,
    deletedUserId: userId,
  };
}
