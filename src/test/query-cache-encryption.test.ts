import "./indexeddb-polyfill";
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
    },
  },
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => false },
}));

vi.mock("@capacitor/filesystem", () => ({
  Filesystem: {},
  Directory: {},
  Encoding: {},
}));

vi.mock("@/lib/encrypted-storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/encrypted-storage")>();
  return {
    ...actual,
    isEncryptionAvailable: vi.fn(actual.isEncryptionAvailable),
  };
});

import {
  ALL_ENCRYPTED_STATE_KEYS,
  isEncryptionAvailable,
  loadEncryptedState,
} from "@/lib/encrypted-storage";
import {
  encryptedQueryStorage,
  QUERY_CACHE_ENCRYPTED_KEY,
  QUERY_CACHE_KEY,
} from "@/lib/query-cache-storage";

const CACHED_VALUE = JSON.stringify({
  queries: [{ queryKey: ["transactions"], state: { data: [{ amount: 1234 }] } }],
});

describe("encrypted query cache storage (SEC-001)", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(isEncryptionAvailable).mockReturnValue(true);
  });

  it("persists the query cache encrypted and leaves no plaintext copy", async () => {
    await encryptedQueryStorage.setItem(QUERY_CACHE_KEY, CACHED_VALUE);

    expect(localStorage.getItem(QUERY_CACHE_KEY)).toBeNull();
    const stored = localStorage.getItem(QUERY_CACHE_ENCRYPTED_KEY);
    expect(stored).toBeTruthy();
    expect(stored).not.toContain("transactions");
    expect(stored).not.toContain("1234");

    await expect(encryptedQueryStorage.getItem(QUERY_CACHE_KEY)).resolves.toBe(CACHED_VALUE);
    await expect(loadEncryptedState(QUERY_CACHE_ENCRYPTED_KEY)).resolves.toBe(CACHED_VALUE);
  });

  it("does not fall back to plaintext when encryption is unavailable", async () => {
    vi.mocked(isEncryptionAvailable).mockReturnValue(false);

    await encryptedQueryStorage.setItem(QUERY_CACHE_KEY, CACHED_VALUE);

    expect(localStorage.getItem(QUERY_CACHE_KEY)).toBeNull();
    expect(localStorage.getItem(QUERY_CACHE_ENCRYPTED_KEY)).toBeNull();
    await expect(encryptedQueryStorage.getItem(QUERY_CACHE_KEY)).resolves.toBeNull();

    // Legacy plaintext cache is deleted instead of being served.
    localStorage.setItem(QUERY_CACHE_KEY, CACHED_VALUE);
    await expect(encryptedQueryStorage.getItem(QUERY_CACHE_KEY)).resolves.toBeNull();
    expect(localStorage.getItem(QUERY_CACHE_KEY)).toBeNull();
  });

  it("removes both the encrypted payload and any legacy plaintext key", async () => {
    await encryptedQueryStorage.setItem(QUERY_CACHE_KEY, CACHED_VALUE);
    localStorage.setItem(QUERY_CACHE_KEY, CACHED_VALUE);

    await encryptedQueryStorage.removeItem(QUERY_CACHE_KEY);

    expect(localStorage.getItem(QUERY_CACHE_KEY)).toBeNull();
    expect(localStorage.getItem(QUERY_CACHE_ENCRYPTED_KEY)).toBeNull();
    await expect(loadEncryptedState(QUERY_CACHE_ENCRYPTED_KEY)).resolves.toBeNull();
  });

  it("includes the encrypted query cache in the sign-out purge list", () => {
    expect(ALL_ENCRYPTED_STATE_KEYS).toContain(QUERY_CACHE_ENCRYPTED_KEY);
  });
});
