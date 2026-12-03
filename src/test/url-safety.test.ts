import { describe, expect, it } from "vitest";
import {
  isSafeExternalHttpsUrl,
  isSafeImageDataUrl,
  isSafeImageSource,
  normalizeSafePurchaseUrl,
} from "@/lib/url-safety";

const PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("url-safety", () => {
  describe("isSafeExternalHttpsUrl", () => {
    it("accepts public HTTPS URLs", () => {
      expect(isSafeExternalHttpsUrl("https://images.example.com/goal.jpg")).toBe(true);
      expect(isSafeExternalHttpsUrl("https://sub.example.co.uk/path?q=1")).toBe(true);
      expect(isSafeExternalHttpsUrl("  https://example.com  ")).toBe(true);
    });

    it("rejects dangerous schemes and credentials", () => {
      expect(isSafeExternalHttpsUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeExternalHttpsUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
      expect(isSafeExternalHttpsUrl("http://example.com")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://user:pass@evil.com")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://user@evil.com")).toBe(false);
    });

    it("rejects localhost, private networks and single-label hosts", () => {
      expect(isSafeExternalHttpsUrl("https://localhost")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://localhost.")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://app.local")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://foo.internal")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://127.0.0.1")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://127.1")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://10.0.0.1")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://172.16.0.1")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://192.168.1.1")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://169.254.169.254")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://100.64.0.1")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://0.0.0.0")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://2130706433")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://0x7f000001")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://[::1]")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://[fc00::1]")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://[fe80::1]")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://[::ffff:127.0.0.1]")).toBe(false);
      expect(isSafeExternalHttpsUrl("https://singlelabel")).toBe(false);
    });

    it("rejects empty, oversized or malformed values", () => {
      expect(isSafeExternalHttpsUrl("")).toBe(false);
      expect(isSafeExternalHttpsUrl("   ")).toBe(false);
      expect(isSafeExternalHttpsUrl(`https://example.com/${"a".repeat(2100)}`)).toBe(false);
      expect(isSafeExternalHttpsUrl("not a url")).toBe(false);
      expect(isSafeExternalHttpsUrl(null)).toBe(false);
    });
  });

  describe("isSafeImageDataUrl", () => {
    it("accepts base64 raster images", () => {
      expect(isSafeImageDataUrl(PNG_DATA_URL)).toBe(true);
      expect(isSafeImageDataUrl("data:image/jpeg;base64,/9j/4AAQSkZJRg==")).toBe(true);
      expect(isSafeImageDataUrl("data:image/webp;base64,UklGRg==")).toBe(true);
    });

    it("rejects SVG, HTML and non-base64 payloads", () => {
      expect(isSafeImageDataUrl("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")).toBe(false);
      expect(isSafeImageDataUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
      expect(isSafeImageDataUrl("data:image/png,not-base64")).toBe(false);
      expect(isSafeImageDataUrl("https://example.com/image.png")).toBe(false);
    });
  });

  describe("isSafeImageSource", () => {
    it("accepts safe data URLs and HTTPS URLs", () => {
      expect(isSafeImageSource(PNG_DATA_URL)).toBe(true);
      expect(isSafeImageSource("https://images.example.com/a.png")).toBe(true);
    });

    it("rejects unsafe sources", () => {
      expect(isSafeImageSource("http://example.com/a.png")).toBe(false);
      expect(isSafeImageSource("javascript:alert(1)")).toBe(false);
      expect(isSafeImageSource("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")).toBe(false);
      expect(isSafeImageSource("https://127.0.0.1/a.png")).toBe(false);
    });
  });

  describe("normalizeSafePurchaseUrl", () => {
    it("adds https to legacy values without a scheme", () => {
      expect(normalizeSafePurchaseUrl("attifunda.com/producto")).toBe(
        "https://attifunda.com/producto"
      );
      expect(normalizeSafePurchaseUrl("www.example.com")).toBe("https://www.example.com/");
    });

    it("keeps valid http and https URLs", () => {
      expect(normalizeSafePurchaseUrl("https://example.com/producto")).toBe(
        "https://example.com/producto"
      );
      expect(normalizeSafePurchaseUrl("http://example.com/producto")).toBe(
        "http://example.com/producto"
      );
    });

    it("rejects dangerous, local and credentialed URLs", () => {
      expect(normalizeSafePurchaseUrl("javascript:alert(1)")).toBeUndefined();
      expect(normalizeSafePurchaseUrl("data:text/html,<script>alert(1)</script>")).toBeUndefined();
      expect(normalizeSafePurchaseUrl("https://127.0.0.1")).toBeUndefined();
      expect(normalizeSafePurchaseUrl("https://localhost")).toBeUndefined();
      expect(normalizeSafePurchaseUrl("https://user:pass@evil.com")).toBeUndefined();
      expect(normalizeSafePurchaseUrl("")).toBeUndefined();
      expect(normalizeSafePurchaseUrl("   ")).toBeUndefined();
      expect(normalizeSafePurchaseUrl(null)).toBeUndefined();
    });
  });
});
