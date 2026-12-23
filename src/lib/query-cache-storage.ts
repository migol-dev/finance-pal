import {
  clearEncryptedState,
  isEncryptionAvailable,
  loadEncryptedState,
  saveEncryptedState,
} from '@/lib/encrypted-storage';

export const QUERY_CACHE_KEY = 'finance-pal-query-cache';
export const QUERY_CACHE_ENCRYPTED_KEY = 'finance-pal-query-cache-encrypted';

function removeLegacyPlaintext(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

/**
 * SEC-001: TanStack Query cache persistence never falls back to plaintext.
 * When WebCrypto is unavailable the cache is kept in memory only.
 */
export const encryptedQueryStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (key !== QUERY_CACHE_KEY) return null;
    removeLegacyPlaintext(key);
    if (!isEncryptionAvailable()) return null;
    return await loadEncryptedState(QUERY_CACHE_ENCRYPTED_KEY);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (key !== QUERY_CACHE_KEY) return;
    removeLegacyPlaintext(key);
    if (!isEncryptionAvailable()) return;
    await saveEncryptedState(value, QUERY_CACHE_ENCRYPTED_KEY);
  },
  removeItem: async (key: string): Promise<void> => {
    if (key !== QUERY_CACHE_KEY) return;
    removeLegacyPlaintext(key);
    if (isEncryptionAvailable()) {
      await clearEncryptedState(QUERY_CACHE_ENCRYPTED_KEY);
    }
  },
};
