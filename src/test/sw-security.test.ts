import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

interface SwEvent {
  origin?: string;
  source?: { url?: string } | null;
  data?: unknown;
  notification?: { close: () => void; data?: { url?: string } };
  waitUntil?: (promise: Promise<unknown>) => void;
  request?: { method: string; url: string; mode?: string };
  respondWith?: (response: Promise<unknown> | Response) => void;
}

type Listener = (event: SwEvent) => void;

interface SwHarness {
  listeners: Record<string, Listener>;
  openWindow: ReturnType<typeof vi.fn>;
  showNotification: ReturnType<typeof vi.fn>;
  matchAll: ReturnType<typeof vi.fn>;
  fetchMock: ReturnType<typeof vi.fn>;
}

const ORIGIN = "https://financepal.app";

function loadServiceWorker(): SwHarness {
  const source = fs.readFileSync(path.resolve(process.cwd(), "public/sw.js"), "utf8");
  const listeners: Record<string, Listener> = {};
  const openWindow = vi.fn().mockResolvedValue(null);
  const matchAll = vi.fn().mockResolvedValue([]);
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const fetchMock = vi.fn();
  const cache = {
    add: vi.fn().mockResolvedValue(undefined),
    put: vi.fn().mockResolvedValue(undefined),
  };
  const caches = {
    open: vi.fn().mockResolvedValue(cache),
    match: vi.fn().mockResolvedValue(undefined),
    keys: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue(true),
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, callback: Listener) => {
      listeners[type] = callback;
    },
    skipWaiting: vi.fn().mockResolvedValue(undefined),
    clients: {
      claim: vi.fn().mockResolvedValue(undefined),
      matchAll,
      openWindow,
    },
    registration: { showNotification },
  };

  const sandbox = {
    self,
    clients: self.clients,
    caches,
    fetch: fetchMock,
    URL,
    Promise,
    console,
  };

  vm.runInNewContext(source, sandbox);

  return { listeners, openWindow, showNotification, matchAll, fetchMock };
}

async function dispatchNotificationClick(sw: SwHarness, url: string): Promise<void> {
  let pending: Promise<unknown> = Promise.resolve();
  sw.listeners.notificationclick({
    notification: { close: vi.fn(), data: { url } },
    waitUntil: (promise) => {
      pending = promise;
    },
  });
  await pending;
}

describe("Service Worker security (NEW-08)", () => {
  it("redirects cross-origin, non-http(s) and API notification URLs to /", async () => {
    const badUrls = [
      "https://evil.example/phish",
      "//evil.example",
      "javascript:alert(1)",
      "/api/mcp",
      "/oauth/callback",
    ];

    for (const badUrl of badUrls) {
      const sw = loadServiceWorker();
      await dispatchNotificationClick(sw, badUrl);
      expect(sw.openWindow).toHaveBeenCalledWith("/");
      expect(sw.openWindow).not.toHaveBeenCalledWith(badUrl);
    }
  });

  it("preserves safe same-origin notification paths with query params", async () => {
    const sw = loadServiceWorker();
    await dispatchNotificationClick(sw, "/fijos?tab=activos");
    expect(sw.openWindow).toHaveBeenCalledWith("/fijos?tab=activos");
  });

  it("ignores notification messages from untrusted origins or sources", () => {
    const untrustedEvents: SwEvent[] = [
      {
        origin: "https://attacker.tld",
        source: null,
        data: {
          type: "SHOW_LOCAL_NOTIFICATION",
          payload: { title: "Phish", body: "Evil", url: "https://evil.example" },
        },
        waitUntil: vi.fn(),
      },
      {
        origin: ORIGIN,
        source: { url: "https://attacker.tld/x" },
        data: {
          type: "SHOW_LOCAL_NOTIFICATION",
          payload: { title: "Phish", body: "Evil", url: "/fijos" },
        },
        waitUntil: vi.fn(),
      },
    ];

    for (const untrustedEvent of untrustedEvents) {
      const sw = loadServiceWorker();
      sw.listeners.message(untrustedEvent);
      expect(sw.showNotification).not.toHaveBeenCalled();
      expect(untrustedEvent.waitUntil).not.toHaveBeenCalled();
    }
  });

  it("sanitizes local notification payload urls from allowed clients", () => {
    const sw = loadServiceWorker();
    const waitUntil = vi.fn();
    sw.listeners.message({
      origin: ORIGIN,
      source: { url: `${ORIGIN}/ajustes` },
      data: {
        type: "SHOW_LOCAL_NOTIFICATION",
        payload: { title: "Recordatorio", body: "Pago", url: "https://evil.example/phish" },
      },
      waitUntil,
    });

    expect(sw.showNotification).toHaveBeenCalledTimes(1);
    const options = sw.showNotification.mock.calls[0][1] as { data?: { url?: string } };
    expect(options.data?.url).toBe("/");
  });

  it("ignores POST, cross-origin Supabase and API requests in fetch handler", () => {
    const requestCases: Array<{ method: string; url: string; mode?: string }> = [
      { method: "POST", url: `${ORIGIN}/fijos`, mode: "cors" },
      {
        method: "GET",
        url: "https://rjforcrdyfuodsqtopvp.supabase.co/rest/v1/accounts",
        mode: "cors",
      },
      { method: "GET", url: `${ORIGIN}/api/oauth`, mode: "cors" },
      { method: "GET", url: "http://localhost:5173/assets/app.js", mode: "cors" },
    ];

    for (const requestCase of requestCases) {
      const sw = loadServiceWorker();
      const respondWith = vi.fn();
      sw.listeners.fetch({ request: requestCase, respondWith });
      expect(respondWith).not.toHaveBeenCalled();
      expect(sw.fetchMock).not.toHaveBeenCalled();
    }
  });
});
