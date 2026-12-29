export const WIDGET_DEEP_LINK_HOST = "widget";
export const WIDGET_DEEP_LINK_PATH = "/open";
export const WIDGET_ALLOWED_SCHEME = "app.financepal.com:";

export const WIDGET_ALLOWED_ROUTES = new Set<string>([
  "/",
  "/movimientos",
  "/metas",
  "/deudas",
  "/presupuestos",
  "/cuentas",
  "/fijos",
  "/anual",
  "/historial",
  "/ajustes",
]);

const ALLOWED_GROUPS = new Set(["all", "liquidity", "credit", "investment"]);
const ALLOWED_QUICK_TX = new Set(["expense", "income", "transfer"]);
const ALLOWED_SECTIONS = new Set(["widgets", "perfil", "apariencia", "notificaciones"]);
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

export interface ParsedWidgetDeepLink {
  to: string;
  quickTx?: "expense" | "income" | "transfer";
}

function appendSafeParams(source: URLSearchParams, target: URLSearchParams): void {
  const grupo = source.get("grupo");
  if (grupo && ALLOWED_GROUPS.has(grupo)) target.set("grupo", grupo);

  const seccion = source.get("seccion");
  if (seccion && ALLOWED_SECTIONS.has(seccion)) target.set("seccion", seccion);

  const goalId = source.get("goalId");
  if (goalId && SAFE_ID_RE.test(goalId)) target.set("goalId", goalId);

  const accountId = source.get("accountId");
  if (accountId && SAFE_ID_RE.test(accountId)) target.set("accountId", accountId);

  const category = source.get("category");
  if (category && category.trim().length > 0 && category.length <= 40) {
    target.set("category", category.trim());
  }
}

/**
 * Validates internal Android widget deep links strictly against an allowlist.
 * Returns null for any non-widget, malformed, or untrusted URL.
 */
export function parseWidgetDeepLink(rawUrl: string): ParsedWidgetDeepLink | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol.toLowerCase() !== WIDGET_ALLOWED_SCHEME) return null;
  if (parsed.hostname.toLowerCase() !== WIDGET_DEEP_LINK_HOST) return null;
  if (parsed.pathname !== WIDGET_DEEP_LINK_PATH) return null;

  const routeRaw = parsed.searchParams.get("route") ?? "/";
  const [baseRouteRaw, inlineQuery] = routeRaw.split("?");
  const baseRoute = baseRouteRaw || "/";
  if (!WIDGET_ALLOWED_ROUTES.has(baseRoute)) return null;

  const nextParams = new URLSearchParams();
  if (inlineQuery) {
    appendSafeParams(new URLSearchParams(inlineQuery), nextParams);
  }
  appendSafeParams(parsed.searchParams, nextParams);

  const quickTxRaw = parsed.searchParams.get("quickTx");
  const quickTx =
    quickTxRaw && ALLOWED_QUICK_TX.has(quickTxRaw)
      ? (quickTxRaw as "expense" | "income" | "transfer")
      : undefined;

  const query = nextParams.toString();
  return {
    to: query ? `${baseRoute}?${query}` : baseRoute,
    ...(quickTx ? { quickTx } : {}),
  };
}

const PENDING_DEEPLINK_KEY = "fp_pending_widget_deeplink";
let pendingWidgetDeepLink: ParsedWidgetDeepLink | null = null;

/**
 * Queues a validated widget deep link in memory and sessionStorage so cold-start
 * or auth-pending launches navigate as soon as the session is ready.
 */
export function queuePendingWidgetDeepLink(target: ParsedWidgetDeepLink): void {
  pendingWidgetDeepLink = target;
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(PENDING_DEEPLINK_KEY, JSON.stringify(target));
    }
  } catch {
    // Ignore private browsing storage errors.
  }
}

/**
 * Consumes and clears any queued widget deep link (one-shot).
 */
export function consumePendingWidgetDeepLink(): ParsedWidgetDeepLink | null {
  let target = pendingWidgetDeepLink;
  pendingWidgetDeepLink = null;
  try {
    if (typeof sessionStorage !== "undefined") {
      const raw = sessionStorage.getItem(PENDING_DEEPLINK_KEY);
      sessionStorage.removeItem(PENDING_DEEPLINK_KEY);
      if (!target && raw) {
        const parsed = JSON.parse(raw) as ParsedWidgetDeepLink;
        if (parsed && typeof parsed.to === "string" && parsed.to.startsWith("/")) {
          target = parsed;
        }
      }
    }
  } catch {
    // Ignore malformed or inaccessible storage.
  }
  return target;
}

/**
 * Validates, queues, and broadcasts an incoming Android widget deep link URL.
 */
export function handleIncomingWidgetUrl(rawUrl: string): boolean {
  const target = parseWidgetDeepLink(rawUrl);
  if (!target) return false;
  queuePendingWidgetDeepLink(target);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("fp:widget-deeplink", { detail: target }));
  }
  return true;
}
