import { create } from 'zustand';
import { persist, StateStorage, createJSONStorage } from 'zustand/middleware';
import { saveEncryptedState, loadEncryptedState, clearEncryptedState, isEncryptionAvailable } from '@/lib/encrypted-storage';

export type SyncActionType = 'INSERT' | 'UPDATE' | 'DELETE';

export interface SyncMutation {
  id: string;
  table: string;
  action: SyncActionType;
  recordId: string;
  payload?: any;
  createdAt: number;
  retryCount?: number;
}

export interface FailedSyncMutation extends SyncMutation {
  lastError?: string;
  failedAt: number;
}

interface SyncState {
  syncQueue: SyncMutation[];
  failedQueue: FailedSyncMutation[];
  isSyncing: boolean;
  addMutation: (mutation: Omit<SyncMutation, 'id' | 'createdAt'>) => void;
  removeMutation: (id: string) => void;
  clearQueue: () => void;
  moveToFailedMutation: (mutation: SyncMutation, error?: string) => void;
  removeFailedMutation: (id: string) => void;
  clearFailedQueue: () => void;
  setSyncing: (isSyncing: boolean) => void;
}

const STORAGE_KEY = 'finance-pal-sync-queue';
const ENCRYPTED_STORAGE_KEY = 'finance-pal-sync-queue-encrypted';

const encryptedStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (name !== STORAGE_KEY) return null;
    let data = null;
    if (isEncryptionAvailable()) {
      data = await loadEncryptedState(ENCRYPTED_STORAGE_KEY);
    }
    // Migration: fallback if encrypted data not found
    if (!data) {
      data = localStorage.getItem(name);
      if (data) {
        localStorage.removeItem(name); // migrate
      }
    }
    return data;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    if (name !== STORAGE_KEY) return;
    localStorage.removeItem(name); // ensure no plaintext fallback
    if (isEncryptionAvailable()) {
      try {
        await saveEncryptedState(value, ENCRYPTED_STORAGE_KEY);
      } catch (e) {
        console.warn('Sync queue encrypted save failed:', e);
      }
    }
  },
  removeItem: async (name: string): Promise<void> => {
    if (name !== STORAGE_KEY) return;
    localStorage.removeItem(name);
    if (isEncryptionAvailable()) {
      await clearEncryptedState(ENCRYPTED_STORAGE_KEY);
    }
  },
};

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      syncQueue: [],
      failedQueue: [],
      isSyncing: false,
      addMutation: (mutation) =>
        set((state) => ({
          syncQueue: [
            ...state.syncQueue,
            {
              ...mutation,
              id: crypto.randomUUID(),
              createdAt: Date.now(),
            },
          ],
        })),
      removeMutation: (id) =>
        set((state) => ({
          syncQueue: state.syncQueue.filter((m) => m.id !== id),
        })),
      clearQueue: () => set({ syncQueue: [], failedQueue: [] }),
      moveToFailedMutation: (mutation, error) =>
        set((state) => {
          const failed: FailedSyncMutation = {
            ...mutation,
            lastError: error,
            failedAt: Date.now(),
          };
          const exists = state.failedQueue.some((m) => m.id === mutation.id);
          const failedQueue = exists
            ? state.failedQueue.map((m) => (m.id === mutation.id ? failed : m))
            : [failed, ...state.failedQueue].slice(0, 500);
          return { failedQueue };
        }),
      removeFailedMutation: (id) =>
        set((state) => ({
          failedQueue: state.failedQueue.filter((m) => m.id !== id),
        })),
      clearFailedQueue: () => set({ failedQueue: [] }),
      setSyncing: (isSyncing) => set({ isSyncing }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => encryptedStorage),
    }
  )
);
