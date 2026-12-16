import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Ajustes } from "@/pages/Ajustes";

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    session: null,
    user: null,
    profile: null,
  }),
}));

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    profile: { name: "Ana Prueba", currency: "MXN" },
    appSettings: {
      accentColor: "emerald",
      accessibility: { textScalePercent: 100 },
      notifications: { enabled: true },
    },
    customCategories: [],
  }),
}));

vi.mock("@/hooks/useAppUpdate", () => ({
  useAppUpdate: () => ({
    isNativeAndroid: false,
    currentVersion: "2.5.0",
    updateInfo: null,
  }),
}));

function renderLegacyRoute(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/ajustes" element={<Ajustes />} />
        <Route path="/cuentas" element={<h1>Vista Cuentas</h1>} />
        <Route path="/fijos" element={<h1>Vista Fijos</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Ajustes — redirecciones legadas a vistas unificadas", () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
  });

  it("redirige /ajustes?seccion=cuentas a /cuentas con replace", () => {
    renderLegacyRoute("/ajustes?seccion=cuentas");
    expect(screen.getByRole("heading", { name: "Vista Cuentas" })).toBeInTheDocument();
  });

  it("redirige /ajustes?seccion=fijos a /fijos con replace", () => {
    renderLegacyRoute("/ajustes?seccion=fijos");
    expect(screen.getByRole("heading", { name: "Vista Fijos" })).toBeInTheDocument();
  });

  it("no renderiza secciones eliminadas de Cuentas ni Conceptos Fijos", () => {
    renderLegacyRoute("/ajustes");
    expect(screen.queryByText("Cuentas y Efectivo")).not.toBeInTheDocument();
    expect(screen.queryByText("Conceptos Fijos")).not.toBeInTheDocument();
  });
});
