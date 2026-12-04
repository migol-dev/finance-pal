/**
 * Pure URL safety helpers shared by the web app and the MCP API.
 *
 * Keep this module dependency-free (no DOM, no React) so it can run in the
 * browser and in Vercel serverless functions.
 *
 * The checks are defensive: they prevent obvious XSS schemes and requests to
 * local/private hosts. They cannot resolve DNS, so a public hostname that
 * resolves to a private IP (DNS rebinding) is out of scope for this helper.
 */

export const MAX_EXTERNAL_URL_LENGTH = 2048;
export const MAX_IMAGE_DATA_URL_LENGTH = 200_000;

const IMAGE_DATA_URL_RE =
  /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i;

const LOCAL_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa"];

type IPv4 = [number, number, number, number];

function parseIPv4(host: string): IPv4 | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;

  const numbers: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    numbers.push(value);
  }

  return [numbers[0], numbers[1], numbers[2], numbers[3]];
}

function isPrivateIPv4([a, b, c]: IPv4): boolean {
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // reserved + TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

function parseIPv6(raw: string): number[] | null {
  let value = raw.trim().toLowerCase();
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);

  const zone = value.indexOf("%");
  if (zone !== -1) value = value.slice(0, zone);

  // Convert a trailing embedded IPv4 into two hexadecimal groups.
  const v4Match = value.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4Match) {
    const v4 = parseIPv4(v4Match[1]);
    if (!v4) return null;
    const high = ((v4[0] << 8) | v4[1]).toString(16);
    const low = ((v4[2] << 8) | v4[3]).toString(16);
    value = `${value.slice(0, v4Match.index)}${high}:${low}`;
  }

  const halves = value.split("::");
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;

  if (halves.length === 2) {
    if (missing < 1) return null;
  } else if (left.length !== 8) {
    return null;
  }

  const groups = [...left, ...Array.from({ length: missing }, () => "0"), ...right];
  if (groups.length !== 8) return null;

  const numbers = groups.map((group) => {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return Number.NaN;
    return Number.parseInt(group, 16);
  });

  return numbers.some((number) => Number.isNaN(number)) ? null : numbers;
}

function isPrivateIPv6(groups: readonly number[]): boolean {
  if (groups.every((group) => group === 0)) return true; // ::
  if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) return true; // ::1

  // IPv4-mapped (::ffff:0:0/96) and deprecated IPv4-compatible (::/96).
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    const v4: IPv4 = [
      groups[6] >> 8,
      groups[6] & 0xff,
      groups[7] >> 8,
      groups[7] & 0xff,
    ];
    return isPrivateIPv4(v4);
  }
  if (groups.slice(0, 6).every((group) => group === 0)) {
    const v4: IPv4 = [
      groups[6] >> 8,
      groups[6] & 0xff,
      groups[7] >> 8,
      groups[7] & 0xff,
    ];
    return isPrivateIPv4(v4);
  }

  if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((groups[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast

  // NAT64 64:ff9b::/96; check the embedded IPv4.
  if (
    groups[0] === 0x0064 &&
    groups[1] === 0xff9b &&
    groups.slice(2, 6).every((group) => group === 0)
  ) {
    const v4: IPv4 = [
      groups[6] >> 8,
      groups[6] & 0xff,
      groups[7] >> 8,
      groups[7] & 0xff,
    ];
    return isPrivateIPv4(v4);
  }

  return false;
}

function isSafeHost(url: URL): boolean {
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return false;

  if (host === "localhost" || LOCAL_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return false;
  }

  if (host.startsWith("[")) {
    const groups = parseIPv6(host);
    return !!groups && !isPrivateIPv6(groups);
  }

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const ipv4 = parseIPv4(host);
    return !!ipv4 && !isPrivateIPv4(ipv4);
  }

  // URL normalizes numeric/hex IPv4 forms, but keep a guard for unexpected input.
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return false;

  // Reject single-label hostnames; they usually resolve through local search domains.
  if (!host.includes(".")) return false;

  return true;
}

/** True only for a public HTTPS URL without credentials. */
export function isSafeExternalHttpsUrl(raw: unknown): boolean {
  if (typeof raw !== "string") return false;

  const value = raw.trim();
  if (value.length === 0 || value.length > MAX_EXTERNAL_URL_LENGTH) return false;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;

  return isSafeHost(url);
}

/** True only for a base64 raster data URL (SVG is intentionally rejected). */
export function isSafeImageDataUrl(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  if (raw.length === 0 || raw.length > MAX_IMAGE_DATA_URL_LENGTH) return false;
  return IMAGE_DATA_URL_RE.test(raw);
}

/** True when the value can be rendered safely as an image source. */
export function isSafeImageSource(raw: unknown): boolean {
  return isSafeImageDataUrl(raw) || isSafeExternalHttpsUrl(raw);
}

/**
 * Normalizes a purchase URL. Accepts legacy values without a scheme and keeps
 * http(s) only. Returns undefined for anything unsafe or malformed.
 */
export function normalizeSafePurchaseUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;

  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (candidate.length > MAX_EXTERNAL_URL_LENGTH) return undefined;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return undefined;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  if (url.username || url.password) return undefined;
  if (!isSafeHost(url)) return undefined;

  return url.toString();
}
