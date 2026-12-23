import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function readText(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

function parseAppShellUrls(swSource: string): string[] {
  const block = swSource.match(/const APP_SHELL_URLS = \[([\s\S]*?)\];/);
  if (!block) return [];
  return Array.from(block[1].matchAll(/"([^"]+)"/g)).map((match) => match[1]);
}

function extractGlobalHeadersBlock(netlifySource: string): string {
  const blocks = netlifySource.split("[[headers]]").slice(1);
  return blocks.find((block) => /for\s*=\s*"\/\*"/.test(block)) ?? "";
}

function getHeaderMap(rule: { headers: Array<{ key: string; value: string }> }): Record<string, string> {
  return Object.fromEntries(rule.headers.map((header) => [header.key, header.value]));
}

describe("CSP / Zero-inline / Service Worker hardening (CP-S01)", () => {
  it("ships zero inline scripts in index.html and loads /theme-init.js externally", () => {
    const html = readText("index.html");
    const scripts = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi));
    const inlineScripts = scripts.filter((match) => !/\bsrc\s*=/.test(match[1]));

    expect(inlineScripts).toHaveLength(0);
    expect(html).toMatch(/<script\s+src="\/theme-init\.js"><\/script>/);
    expect(fs.existsSync(path.join(ROOT, "public", "theme-init.js"))).toBe(true);
  });

  it("allows pinch zoom on mobile and sets a Capacitor-compatible meta CSP", () => {
    const html = readText("index.html");
    expect(html).not.toContain("maximum-scale=1");
    expect(html).toMatch(/name="viewport"\s+content="[^"]*width=device-width[^"]*viewport-fit=cover[^"]*"/);

    const metaCspTag = html.match(
      /<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*>/i
    )?.[0];
    expect(metaCspTag).toBeTruthy();
    const metaCsp = metaCspTag?.match(/content="([^"]*)"/i)?.[1] ?? "";

    expect(metaCsp).toContain("default-src 'self'");
    expect(metaCsp).toContain("script-src 'self'");
    expect(metaCsp).toContain("object-src 'none'");
    // frame-ancestors is ignored in <meta> CSP and must stay in HTTP headers only.
    expect(metaCsp).not.toContain("frame-ancestors");
  });

  it("precaches the real webmanifest and theme-init entrypoints with an updated cache version", () => {
    const swSource = readText("public/sw.js");
    const shellUrls = parseAppShellUrls(swSource);

    expect(swSource).toContain('const CACHE_VERSION = "fp-v3.0.1";');
    expect(shellUrls).toContain("/manifest.webmanifest");
    expect(shellUrls).toContain("/theme-init.js");
    expect(shellUrls).not.toContain("/manifest.json");
    expect(shellUrls.length).toBeGreaterThan(0);

    for (const shellUrl of shellUrls) {
      const diskPath =
        shellUrl === "/"
          ? path.join(ROOT, "index.html")
          : path.join(ROOT, "public", shellUrl.replace(/^\//, ""));
      expect(fs.existsSync(diskPath), `Missing static asset for ${shellUrl}`).toBe(true);
    }
  });

  it("enforces object-src 'none' plus COOP/CORP in vercel.json without breaking icon CORS", () => {
    const vercel = JSON.parse(readText("vercel.json")) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };

    const globalRule = vercel.headers.find((rule) => rule.source === "/(.*)");
    expect(globalRule).toBeTruthy();
    const headers = getHeaderMap(globalRule!);

    expect(headers["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(headers["Content-Security-Policy"]).toContain("script-src 'self'");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(headers["Cross-Origin-Resource-Policy"]).toBe("same-origin");

    const iconRule = vercel.headers.find((rule) =>
      rule.source.includes("favicon|icon-192|icon-512|apple-touch-icon")
    );
    expect(iconRule).toBeTruthy();
    expect(getHeaderMap(iconRule!)["Access-Control-Allow-Origin"]).toBe("*");
    expect(getHeaderMap(iconRule!)["Cross-Origin-Resource-Policy"]).toBe("cross-origin");
  });

  it("enforces object-src 'none' plus COOP/CORP in the global netlify.toml header block", () => {
    const globalBlock = extractGlobalHeadersBlock(readText("netlify.toml"));
    expect(globalBlock).not.toBe("");

    expect(globalBlock).toMatch(/Content-Security-Policy\s*=\s*".*object-src 'none'.*"/);
    expect(globalBlock).toMatch(/Cross-Origin-Opener-Policy\s*=\s*"same-origin"/);
    expect(globalBlock).toMatch(/Cross-Origin-Resource-Policy\s*=\s*"same-origin"/);
  });
});
