import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Ajustes } from "@/pages/Ajustes";
import { useFinance } from "@/store/finance-store";

// Polyfill ResizeObserver for Radix UI Slider in jsdom
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    session: null,
    user: null,
    profile: null,
  }),
}));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

function renderWithProviders(initialEntry: string) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Ajustes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Ajustes Modular Page", () => {
  beforeEach(() => {
    useFinance.getState().resetAll();
    window.scrollTo = vi.fn();
  });

  it("agrupa las 8 secciones en 3 bloques semánticos sin numeración decorativa", () => {
    renderWithProviders("/ajustes");

    expect(screen.getByRole("heading", { name: "Ajustes" })).toBeInTheDocument();
    expect(screen.getByText("Tu cuenta y organización")).toBeInTheDocument();
    expect(screen.getByText("Apariencia y experiencia")).toBeInTheDocument();
    expect(screen.getByText("Datos y sistema")).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Secciones de ajustes" });
    const buttons = nav.querySelectorAll("button");
    expect(buttons).toHaveLength(9);
    expect(screen.getByText("Widgets de Inicio")).toBeInTheDocument();
    ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"].forEach((code) => {
      expect(screen.queryByText(code)).not.toBeInTheDocument();
    });
  });

  it("renderiza PerfilSection por defecto en escritorio cuando no hay sección", () => {
    renderWithProviders("/ajustes");

    expect(screen.getByRole("heading", { name: "Perfil y Cuenta" })).toBeInTheDocument();
    const perfilButton = screen.getByRole("button", { name: /Perfil y Cuenta/ });
    expect(perfilButton).toHaveAttribute("aria-current", "page");
  });

  it("navega a Accesibilidad y muestra sus controles", async () => {
    renderWithProviders("/ajustes");

    fireEvent.click(screen.getByRole("button", { name: /Accesibilidad/ }));

    expect(await screen.findByRole("button", { name: /Volver al menú de Ajustes/i })).toBeInTheDocument();
    expect(screen.getByText("Tamaño del texto")).toBeInTheDocument();
    expect(screen.getByText("Alto contraste (WCAG AAA)")).toBeInTheDocument();
    expect(screen.getByText("Tipografía adaptada para dislexia")).toBeInTheDocument();
  });

  it("vuelve al índice general al pulsar el botón de regresar", async () => {
    renderWithProviders("/ajustes?seccion=accesibilidad");

    const backButton = screen.getByRole("button", { name: /Volver al menú de Ajustes/i });
    expect(backButton).toBeInTheDocument();

    fireEvent.click(backButton);

    expect(
      await screen.findByRole("navigation", { name: "Secciones de ajustes" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Perfil y Cuenta" })).toBeInTheDocument();
  });

  it("navega a Notificaciones y renderiza personalización granular", async () => {
    renderWithProviders("/ajustes?seccion=notificaciones");

    expect(await screen.findByText("Notificaciones y Avisos")).toBeInTheDocument();
    expect(screen.getByText("Estado del permiso en este dispositivo")).toBeInTheDocument();
    expect(screen.getByText("Gastos, Ingresos y Ahorros Recurrentes")).toBeInTheDocument();
    expect(screen.getByText("Metas de Ahorro: Límites y Ritmo del Plan")).toBeInTheDocument();
    expect(screen.getByText("Horario de Envío y Modo Silencioso")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Enviar notificación de prueba ahora/i }),
    ).toBeInTheDocument();
  });
});
