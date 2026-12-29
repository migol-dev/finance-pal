import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WidgetsSection } from "@/pages/ajustes/secciones/WidgetsSection";
import { WIDGET_FAMILY_CATALOG } from "@/components/widgets/widget-catalog";
import type { WidgetInstanceConfig } from "@/lib/widgets";

const mockUpdateConfig = vi.fn().mockResolvedValue(undefined);
const mockPinWidget = vi.fn().mockResolvedValue({ requested: true });
const mockActiveWidgets: WidgetInstanceConfig[] = [
  {
    appWidgetId: 41,
    family: "liquidity_pulse",
    widthDp: 344,
    heightDp: 176,
    themeStyle: "obsidian_dark",
    accentColor: "emerald",
    backgroundOpacityPct: 90,
    privacyLevel: "visible",
    isMasked: false,
    showQuickActions: true,
    showTrendBadges: true,
    updatedAt: "2026-12-27T12:00:00.000Z",
  },
];

vi.mock("@/hooks/useAndroidWidgetSync", () => ({
  isAndroidWidgetBridgeActive: () => true,
}));

vi.mock("@/plugins/finance-widgets", () => ({
  FinanceWidgets: {
    listActiveWidgets: async () => ({ widgets: mockActiveWidgets, pinSupported: true }),
    updateWidgetConfig: (args: { config: WidgetInstanceConfig }) => mockUpdateConfig(args),
    requestPinWidget: (args: unknown) => mockPinWidget(args),
  },
}));

vi.mock("@/hooks/useSystemTheme", () => ({
  useSystemTheme: () => ({ resolvedTheme: "light" }),
}));

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    accounts: [{ id: "bank-1", name: "BBVA", type: "bank", initialBalance: 15000 }],
    transactions: [],
    fixedItems: [],
    goals: [{ id: "g1", name: "Viaje Japón", target: 50000, saved: 20000, emoji: "✈️", color: "#1F7A5B" }],
    debts: [],
    budgets: [],
    profile: { name: "Test", currency: "MXN" },
    appSettings: { accentColor: "emerald" },
    customCategories: [],
  }),
}));

describe("WidgetsSection", () => {
  it("renders all 8 widget families, live mask toggle, and active instance list", async () => {
    render(<WidgetsSection onBack={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/#41/)).toBeInTheDocument();
    });

    expect(WIDGET_FAMILY_CATALOG).toHaveLength(8);
    for (const spec of WIDGET_FAMILY_CATALOG) {
      expect(screen.getAllByText(new RegExp(spec.title, "i")).length).toBeGreaterThan(0);
    }

    // Persistent privacy toggle works in live preview
    const maskBtn = screen.getByRole("button", { name: /Ocultar cifras en vista previa/i });
    fireEvent.click(maskBtn);
    expect(screen.getAllByText("$••••").length).toBeGreaterThan(0);

    // Pin button invokes native plugin
    fireEvent.click(screen.getByRole("button", { name: /Fijar esta vista/i }));
    await waitFor(() => {
      expect(mockPinWidget).toHaveBeenCalledWith(
        expect.objectContaining({
          family: "liquidity_pulse",
          presetConfig: expect.objectContaining({ isMasked: true }),
        }),
      );
    });
  });

  it("renders QuickCapture 2x2 with Expense/Income/Transfer (no Recibo), icon-only eye button, and editable presets + accent", async () => {
    render(<WidgetsSection onBack={vi.fn()} />);

    // Privacy toggle button in preview must be icon-only (no visible Mostrar/Ocultar text)
    const maskBtn = screen.getByRole("button", { name: /Ocultar cifras en vista previa/i });
    expect(maskBtn.textContent?.trim() ?? "").toBe("");

    // Select Registro Rápido 1-Toque (quick_capture)
    fireEvent.click(screen.getByRole("button", { name: /Registro Rápido 1-Toque/i }));
    // Select 2×2 size
    fireEvent.click(screen.getByRole("button", { name: "2×2" }));

    expect(screen.getAllByText("Gasto").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ingreso").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Traspaso").length).toBeGreaterThan(0);
    expect(screen.queryByText("Recibo")).not.toBeInTheDocument();

    // Change accent color and add a custom 1-tap preset
    fireEvent.click(screen.getByRole("button", { name: /Acento Azul/i }));
    const addPresetBtn = screen.getByRole("button", { name: /Añadir preset/i });
    fireEvent.click(addPresetBtn);
    expect(screen.getByText("3/4")).toBeInTheDocument();

    // Pinning carries accentColor and updated presets
    fireEvent.click(screen.getByRole("button", { name: /Fijar esta vista/i }));
    await waitFor(() => {
      expect(mockPinWidget).toHaveBeenLastCalledWith(
        expect.objectContaining({
          family: "quick_capture",
          presetConfig: expect.objectContaining({
            accentColor: "blue",
            presets: expect.arrayContaining([
              expect.objectContaining({ label: expect.any(String) }),
            ]),
          }),
        }),
      );
    });
  });
});
