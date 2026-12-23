/**
 * Audit Logger for security-sensitive operations
 * Provides tamper-evident per-user logging with non-exportable HMAC-SHA256 chaining
 */

import { sanitizeForLog, sanitizeStringForLog } from '@/lib/log-sanitizer';

export interface AuditEntry {
  id: string;
  timestamp: string;
  userId: string;
  action: AuditAction;
  resource: string;
  resourceId?: string;
  details: Record<string, unknown>;
  prevHash: string;
  hash: string;
  hashAlgo?: 'hmac-sha256' | 'sha-256';
}

type AuditAction =
  | 'auth.login'
  | 'auth.logout'
  | 'auth.mfa_enabled'
  | 'auth.mfa_disabled'
  | 'auth.mfa_verified'
  | 'auth.password_changed'
  | 'auth.email_changed'
  | 'auth.account_deleted'
  | 'data.export'
  | 'data.import'
  | 'data.delete_all'
  | 'account.create'
  | 'account.update'
  | 'account.delete'
  | 'transaction.create'
  | 'transaction.update'
  | 'transaction.delete'
  | 'fixed.create'
  | 'fixed.update'
  | 'fixed.delete'
  | 'goal.create'
  | 'goal.update'
  | 'goal.delete'
  | 'debt.create'
  | 'debt.update'
  | 'debt.delete'
  | 'debt_payment.create'
  | 'debt_payment.delete'
  | 'settings.sync_toggled'
  | 'receipt.upload'
  | 'receipt.delete';

const AUDIT_DB = 'finance-pal-audit';
const AUDIT_DB_VERSION = 2;
const AUDIT_STORE = 'audit_log';
const KEY_STORE = 'audit_keys';
const ANCHOR_STORE = 'audit_anchors';
const MAX_AUDIT_ENTRIES = 10000;
const GENESIS_HASH = '0'.repeat(64);

const REDACTED = '[REDACTED]';
const EXTRA_SENSITIVE_KEYS = new Set([
  'email',
  'newemail',
  'oldemail',
  'token',
  'access_token',
  'refresh_token',
  'clabe',
  'cardnumber',
  'pan',
  'cvv',
  'password',
  'secret',
]);

// Per-user write serialization queues prevent concurrent calls from forking prevHash.
const writeQueues = new Map<string, Promise<void>>();
// Non-exportable HMAC CryptoKey cache (also supports environments whose IDB polyfill cannot clone CryptoKey).
const hmacKeyCache = new Map<string, CryptoKey>();

/**
 * F10-B: mask an email while keeping enough context for support/forensics,
 * e.g. `user@example.com` -> `u***@example.com`.
 */
export function maskEmail(email: string): string {
  const value = email.trim();
  const at = value.lastIndexOf('@');

  if (at <= 0) {
    return value.length <= 1 ? '***' : `${value[0]}***`;
  }

  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  return `${local.slice(0, 1)}***@${domain}`;
}

function redactAuditValue(value: unknown, key?: string, depth = 0): unknown {
  if (depth >= 6) return '[Truncated]';
  if (typeof value === 'string') {
    const normalizedKey = key?.toLowerCase();
    if (normalizedKey && EXTRA_SENSITIVE_KEYS.has(normalizedKey)) {
      return normalizedKey.includes('email') ? maskEmail(value) : REDACTED;
    }
    return sanitizeStringForLog(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactAuditValue(item, undefined, depth + 1));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, redactAuditValue(v, k, depth + 1)]),
    );
  }
  return sanitizeForLog(value, depth);
}

/**
 * F10-B / SEC-M01-06: redact PII/secrets from audit details before hashing and persisting.
 * Keeps masked emails (`u***@example.com`) while redacting card/PAN/CVV/CLABE/tokens.
 */
export function redactAuditDetails(
  details?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!details) return undefined;
  return redactAuditValue(details) as Record<string, unknown>;
}

function openAuditDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(AUDIT_DB, AUDIT_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIT_STORE)) {
        const store = db.createObjectStore(AUDIT_STORE, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('userId', 'userId', { unique: false });
        store.createIndex('action', 'action', { unique: false });
      }
      if (!db.objectStoreNames.contains(KEY_STORE)) {
        db.createObjectStore(KEY_STORE);
      }
      if (!db.objectStoreNames.contains(ANCHOR_STORE)) {
        db.createObjectStore(ANCHOR_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function serializeEntry(entry: Omit<AuditEntry, 'hash' | 'hashAlgo'>): Uint8Array<ArrayBuffer> {
  const data = JSON.stringify({
    id: entry.id,
    timestamp: entry.timestamp,
    userId: entry.userId,
    action: entry.action,
    resource: entry.resource,
    resourceId: entry.resourceId,
    details: entry.details,
    prevHash: entry.prevHash,
  });
  return new TextEncoder().encode(data);
}

function bytesToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function getOrCreateHmacKey(userId: string): Promise<CryptoKey> {
  const cached = hmacKeyCache.get(userId);
  if (cached) return cached;

  const db = await openAuditDB();
  try {
    const stored = await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const tx = db.transaction(KEY_STORE, 'readonly');
      const req = tx.objectStore(KEY_STORE).get(userId);
      req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
      req.onerror = () => reject(req.error);
    });
    if (stored) {
      hmacKeyCache.set(userId, stored);
      return stored;
    }

    const key = await crypto.subtle.generateKey(
      { name: 'HMAC', hash: 'SHA-256' },
      false, // Non-exportable CryptoKey
      ['sign', 'verify'],
    );
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(KEY_STORE, 'readwrite');
        tx.objectStore(KEY_STORE).put(key, userId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Fallback for test polyfills that cannot structured-clone CryptoKey.
    }
    hmacKeyCache.set(userId, key);
    return key;
  } finally {
    db.close();
  }
}

async function computeLegacySha256(entry: Omit<AuditEntry, 'hash' | 'hashAlgo'>): Promise<string> {
  const encoded = serializeEntry(entry);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(hashBuffer);
}

async function computeHmacHash(entry: Omit<AuditEntry, 'hash' | 'hashAlgo'>, key: CryptoKey): Promise<string> {
  const encoded = serializeEntry(entry);
  const sig = await crypto.subtle.sign('HMAC', key, encoded);
  return bytesToHex(sig);
}

async function getUserEntriesSorted(db: IDBDatabase, userId?: string): Promise<AuditEntry[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIT_STORE, 'readonly');
    const store = tx.objectStore(AUDIT_STORE);
    const req = userId ? store.index('userId').getAll(userId) : store.getAll();
    req.onsuccess = () => {
      const rows = (req.result as AuditEntry[]).slice();
      rows.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

async function getAnchorHash(db: IDBDatabase, userId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ANCHOR_STORE, 'readonly');
    const req = tx.objectStore(ANCHOR_STORE).get(userId);
    req.onsuccess = () => resolve((req.result as string | undefined) ?? GENESIS_HASH);
    req.onerror = () => reject(req.error);
  });
}

async function appendAuditEntry(entry: Omit<AuditEntry, 'id' | 'timestamp' | 'prevHash' | 'hash' | 'hashAlgo'>): Promise<void> {
  const db = await openAuditDB();
  try {
    const existing = await getUserEntriesSorted(db, entry.userId);
    const prevHash =
      existing.length > 0
        ? existing[existing.length - 1].hash
        : await getAnchorHash(db, entry.userId);
    const lastTsMs = existing.length > 0 ? Date.parse(existing[existing.length - 1].timestamp) : 0;
    const nowMs = Date.now();
    const monotonicMs = Number.isFinite(lastTsMs) && nowMs <= lastTsMs ? lastTsMs + 1 : nowMs;
    const id = crypto.randomUUID();
    const timestamp = new Date(monotonicMs).toISOString();
    const details = redactAuditDetails(entry.details) ?? {};

    const payload: Omit<AuditEntry, 'hash' | 'hashAlgo'> = {
      ...entry,
      details,
      id,
      timestamp,
      prevHash,
    };

    const hmacKey = await getOrCreateHmacKey(entry.userId);
    const fullEntry: AuditEntry = {
      ...payload,
      hashAlgo: 'hmac-sha256',
      hash: await computeHmacHash(payload, hmacKey),
    };

    const overflow = Math.max(0, existing.length + 1 - MAX_AUDIT_ENTRIES);
    const toDelete = overflow > 0 ? existing.slice(0, overflow) : [];
    const newAnchor = overflow > 0 ? toDelete[toDelete.length - 1].hash : undefined;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([AUDIT_STORE, ANCHOR_STORE], 'readwrite');
      const store = tx.objectStore(AUDIT_STORE);
      store.put(fullEntry);
      for (const old of toDelete) {
        store.delete(old.id);
      }
      if (newAnchor) {
        tx.objectStore(ANCHOR_STORE).put(newAnchor, entry.userId);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/**
 * Log an audit entry for a security-sensitive operation (serialized per user).
 */
export async function logAudit(
  entry: Omit<AuditEntry, 'id' | 'timestamp' | 'prevHash' | 'hash' | 'hashAlgo'>,
): Promise<void> {
  const prev = writeQueues.get(entry.userId) ?? Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(() => appendAuditEntry(entry))
    .catch((e) => {
      console.error('Failed to write audit log:', e);
    });
  writeQueues.set(entry.userId, next);
  await next;
  if (writeQueues.get(entry.userId) === next) {
    writeQueues.delete(entry.userId);
  }
}

/**
 * Query audit logs with filters. Always closes its IDB connection.
 */
export async function queryAuditLogs(options?: {
  userId?: string;
  action?: AuditAction;
  resource?: string;
  since?: Date;
  until?: Date;
  limit?: number;
}): Promise<AuditEntry[]> {
  const db = await openAuditDB();
  try {
    return await new Promise<AuditEntry[]>((resolve, reject) => {
      const tx = db.transaction(AUDIT_STORE, 'readonly');
      const store = tx.objectStore(AUDIT_STORE);
      const index = store.index('timestamp');

      let range: IDBKeyRange | undefined;
      if (options?.since && options?.until) {
        range = IDBKeyRange.bound(options.since.toISOString(), options.until.toISOString());
      } else if (options?.since) {
        range = IDBKeyRange.lowerBound(options.since.toISOString());
      } else if (options?.until) {
        range = IDBKeyRange.upperBound(options.until.toISOString());
      }

      const req = index.openCursor(range, 'prev');
      const results: AuditEntry[] = [];
      const limit = options?.limit ?? 100;

      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor && results.length < limit) {
          const entry = cursor.value as AuditEntry;
          if (
            (!options?.userId || entry.userId === options.userId) &&
            (!options?.action || entry.action === options.action) &&
            (!options?.resource || entry.resource === options.resource)
          ) {
            results.push(entry);
          }
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/**
 * SEC-015 / F10-B: delete a user's audit entries, key and anchor, or the whole
 * store when no user id is supplied (e.g. on device sign-out).
 */
export async function clearAuditLogs(userId?: string): Promise<void> {
  try {
    const db = await openAuditDB();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([AUDIT_STORE, KEY_STORE, ANCHOR_STORE], 'readwrite');
        const store = tx.objectStore(AUDIT_STORE);
        const keyStore = tx.objectStore(KEY_STORE);
        const anchorStore = tx.objectStore(ANCHOR_STORE);

        if (!userId) {
          store.clear();
          keyStore.clear();
          anchorStore.clear();
          hmacKeyCache.clear();
        } else {
          keyStore.delete(userId);
          anchorStore.delete(userId);
          hmacKeyCache.delete(userId);
          const req = store.index('userId').getAllKeys(userId);
          req.onsuccess = () => {
            for (const id of req.result) {
              store.delete(id);
            }
          };
          req.onerror = () => reject(req.error);
        }

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch (e) {
    console.error('Failed to clear audit logs:', e);
  }
}

async function verifyUserChain(
  db: IDBDatabase,
  userId: string,
  entries: AuditEntry[],
): Promise<{ valid: boolean; brokenAt?: string; details: string }> {
  let prevHash = await getAnchorHash(db, userId);
  const hmacKey = entries.some((e) => e.hashAlgo === 'hmac-sha256')
    ? await getOrCreateHmacKey(userId)
    : undefined;

  for (const entry of entries) {
    const payload: Omit<AuditEntry, 'hash' | 'hashAlgo'> = {
      id: entry.id,
      timestamp: entry.timestamp,
      userId: entry.userId,
      action: entry.action,
      resource: entry.resource,
      resourceId: entry.resourceId,
      details: entry.details,
      prevHash: entry.prevHash,
    };
    const expectedHash =
      entry.hashAlgo === 'hmac-sha256' && hmacKey
        ? await computeHmacHash(payload, hmacKey)
        : await computeLegacySha256(payload);

    if (entry.prevHash !== prevHash || entry.hash !== expectedHash) {
      return {
        valid: false,
        brokenAt: entry.id,
        details: `Hash chain broken at entry ${entry.id}`,
      };
    }
    prevHash = entry.hash;
  }

  return { valid: true, details: 'Audit log integrity verified' };
}

/**
 * Verify audit log integrity (per-user HMAC-SHA256 / legacy SHA-256 chain validation).
 */
export async function verifyAuditIntegrity(
  userId?: string,
): Promise<{ valid: boolean; brokenAt?: string; details: string }> {
  const db = await openAuditDB();
  try {
    const allEntries = await getUserEntriesSorted(db, userId);
    if (allEntries.length === 0) {
      return { valid: true, details: 'Audit log integrity verified' };
    }
    if (userId) {
      return await verifyUserChain(db, userId, allEntries);
    }
    const grouped = new Map<string, AuditEntry[]>();
    for (const entry of allEntries) {
      const list = grouped.get(entry.userId) ?? [];
      list.push(entry);
      grouped.set(entry.userId, list);
    }
    for (const [uid, rows] of grouped.entries()) {
      const res = await verifyUserChain(db, uid, rows);
      if (!res.valid) return res;
    }
    return { valid: true, details: 'Audit log integrity verified' };
  } finally {
    db.close();
  }
}

/**
 * Export audit logs for compliance/forensics
 */
export async function exportAuditLogs(userId?: string): Promise<string> {
  const logs = await queryAuditLogs({ userId, limit: MAX_AUDIT_ENTRIES });
  return JSON.stringify(logs, null, 2);
}

/**
 * Convenience functions for common audit actions
 */
export const audit = {
  login: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'auth.login', resource: 'session', details }),

  logout: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'auth.logout', resource: 'session', details }),

  mfaEnabled: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'auth.mfa_enabled', resource: 'mfa', details }),

  mfaDisabled: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'auth.mfa_disabled', resource: 'mfa', details }),

  mfaVerified: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'auth.mfa_verified', resource: 'mfa', details }),

  passwordChanged: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'auth.password_changed', resource: 'credentials', details }),

  emailChanged: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'auth.email_changed', resource: 'credentials', details }),

  accountDeleted: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'auth.account_deleted', resource: 'account', details }),

  dataExported: (userId: string, scopes: string[], details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'data.export', resource: 'export', details: { scopes, ...details } }),

  dataImported: (userId: string, scopes: string[], details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'data.import', resource: 'import', details: { scopes, ...details } }),

  dataDeleted: (userId: string, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'data.delete_all', resource: 'all_data', details }),

  syncToggled: (userId: string, enabled: boolean, details: Record<string, unknown> = {}) =>
    logAudit({ userId, action: 'settings.sync_toggled', resource: 'sync', details: { enabled, ...details } }),
};
