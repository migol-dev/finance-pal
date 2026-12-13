import { describe, it, expect, beforeEach } from "vitest";
import { useFinance } from "@/store/finance-store";
import { getAccentPalette, ACCENT_PALETTES_V2, type AccentColor } from "@/lib/accent-palette";
import { readInitialThemePref, writeThemePref } from "@/lib/theme-sync";

describe("V2 Design settings & palette engine", () => {
  beforeEach(() => {
    localStorage.clear();
    useFinance.getState().resetAll();
  });

  describe("1. Store defaults", () => {
    it("initializes with emerald accentColor and without legacy uiVersion", () => {
      const state = useFinance.getState();
      expect(state.appSettings.accentColor).toBe("emerald");
      expect((state.appSettings as unknown as Record<string, unknown>).uiVersion).toBeUndefined();
    });

    it("theme-sync always enforces ui-v2 class regardless of legacy localStorage", () => {
      localStorage.setItem("fp-theme-pref", JSON.stringify({ theme: "dark", uiVersion: "classic", accentColor: "blue" }));
      const pref = readInitialThemePref();
      expect(pref).toEqual({ theme: "dark", accentColor: "blue", highContrast: false });

      writeThemePref({ theme: "light" });
      expect(document.documentElement.classList.contains("ui-v2")).toBe(true);
      expect(document.documentElement.classList.contains("ui-classic")).toBe(false);
    });
  });

  describe("2. getAccentPalette engine", () => {
    it("returns Warm Editorial v2 emerald palette by default", () => {
      const palette = getAccentPalette("light", "emerald");
      expect(palette).toEqual(ACCENT_PALETTES_V2.light.emerald);
      expect(palette.primary).toBe("159 59% 30%");
      expect(palette.hue).toBe(159);
    });

    it("returns Warm Editorial v2 dark palettes correctly", () => {
      expect(getAccentPalette("dark", "emerald").primary).toBe("158 64% 52%");
      expect(getAccentPalette("dark", "amber").primary).toBe("38 92% 50%");
      expect(getAccentPalette("dark", "blue").primary).toBe("213 94% 68%");
      expect(getAccentPalette("dark", "rose").primary).toBe("351 95% 71%");
      expect(getAccentPalette("dark", "violet").primary).toBe("255 92% 76%");
    });

    it("falls back safely to emerald if an unknown color is passed", () => {
      const fallback = getAccentPalette("light", "nonexistent" as unknown as AccentColor);
      expect(fallback).toEqual(ACCENT_PALETTES_V2.light.emerald);
    });

    it("defensively handles 'system' or undefined theme without throwing", () => {
      const systemPalette = getAccentPalette("system" as unknown as "light", "emerald");
      expect(systemPalette).toEqual(ACCENT_PALETTES_V2.light.emerald);

      const undefinedPalette = getAccentPalette(undefined, "emerald");
      expect(undefinedPalette).toEqual(ACCENT_PALETTES_V2.light.emerald);
    });
  });
});
