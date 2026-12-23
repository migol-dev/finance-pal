const MAX_DEPTH = 6;

const SENSITIVE_KEY_TOKENS = [
  'password',
  'token',
  'access_token',
  'refresh_token',
  'secret',
  'authorization',
  'cookie',
  'apikey',
  'api_key',
  'privatekey',
  'private_key',
  'secretkey',
  'secret_key',
  'clabe',
  'accountnumber',
  'cardnumber',
  'cvv',
  'email',
  'clientid',
  'client_id',
  'sessionid',
  'session_id',
  'receipt',
  'dataurl',
  'pepper',
];

const EXACT_SENSITIVE_KEYS = new Set([
  'key',
  'pin',
  'pincode',
  'pin_code',
  'userpin',
  'user_pin',
  'passcode',
  'otp',
]);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._+/=-]{8,}/gi;
const CLABE_RE = /\b\d{18}\b/g;
const DATA_URL_RE = /data:[a-z0-9/+.-]+;base64,[A-Za-z0-9+/=]{8,}/gi;

function maskEmailInline(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '***';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  return `${local.slice(0, 1)}***@${domain}`;
}

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (EXACT_SENSITIVE_KEYS.has(normalized)) return true;
  return SENSITIVE_KEY_TOKENS.some((token) => normalized.includes(token));
}

export function sanitizeStringForLog(input: string): string {
  return input
    .replace(DATA_URL_RE, '[REDACTED_DATA_URL]')
    .replace(BEARER_RE, 'Bearer [REDACTED]')
    .replace(JWT_RE, '[REDACTED_JWT]')
    .replace(EMAIL_RE, (match) => maskEmailInline(match))
    .replace(CLABE_RE, '[REDACTED_CLABE]');
}

function sanitizeInternal(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeStringForLog(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint' || typeof value === 'symbol') return String(value);
  if (typeof value === 'function') return '[Function]';
  if (depth >= MAX_DEPTH) return '[Truncated]';

  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeStringForLog(value.message),
      ...(value.stack ? { stack: sanitizeStringForLog(value.stack.split('\n').slice(0, 4).join('\n')) } : {}),
    };
  }

  if (typeof value !== 'object') return String(value);
  if (seen.has(value)) return '[Circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeInternal(item, depth + 1, seen));
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (isSensitiveKey(k)) {
      out[k] = typeof v === 'string' && EMAIL_RE.test(v) ? maskEmailInline(v) : '[REDACTED]';
      EMAIL_RE.lastIndex = 0;
    } else {
      out[k] = sanitizeInternal(v, depth + 1, seen);
    }
  }
  return out;
}

export function sanitizeForLog(value: unknown, depth = 0): unknown {
  return sanitizeInternal(value, depth, new WeakSet<object>());
}
