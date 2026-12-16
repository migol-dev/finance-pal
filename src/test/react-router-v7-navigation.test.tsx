import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes, Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { NavLink } from "@/components/NavLink";
import { BottomNavV2 } from "@/components/app/BottomNavV2";
import NotFound from "@/pages/NotFound";

function RouteHarness() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  return (
    <div>
      <div data-testid="pathname">{location.pathname}</div>
      <div data-testid="search">{location.search}</div>
      <div data-testid="seccion-param">{searchParams.get("seccion") ?? "none"}</div>

      <NavLink to="/" end className="base-link" activeClassName="is-active">
        Inicio Nav
      </NavLink>
      <NavLink to="/movimientos" className="base-link" activeClassName="is-active">
        Movimientos Nav
      </NavLink>
      <Link to="/ajustes?seccion=conectores">Ir a Conectores</Link>

      <button type="button" onClick={() => navigate("/metas", { replace: true })}>
        Navegar Metas
      </button>
      <button type="button" onClick={() => setSearchParams({ seccion: "seguridad" })}>
        Cambiar Seccion
      </button>

      <Routes>
        <Route path="/" element={<div data-testid="view">DashboardView</div>} />
        <Route path="/movimientos" element={<div data-testid="view">MovimientosView</div>} />
        <Route path="/metas" element={<div data-testid="view">MetasView</div>} />
        <Route path="/deudas" element={<div data-testid="view">DeudasView</div>} />
        <Route path="/ajustes" element={<div data-testid="view">AjustesView</div>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}

describe("React Router v7 Navigation Compatibility", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("handles NavLink activeClassName, Link navigation, useNavigate, and useSearchParams", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <RouteHarness />
      </MemoryRouter>
    );

    expect(screen.getByTestId("view")).toHaveTextContent("DashboardView");
    expect(screen.getByText("Inicio Nav")).toHaveClass("base-link", "is-active");
    expect(screen.getByText("Movimientos Nav")).not.toHaveClass("is-active");

    fireEvent.click(screen.getByText("Movimientos Nav"));
    expect(screen.getByTestId("pathname")).toHaveTextContent("/movimientos");
    expect(screen.getByTestId("view")).toHaveTextContent("MovimientosView");
    expect(screen.getByText("Inicio Nav")).not.toHaveClass("is-active");
    expect(screen.getByText("Movimientos Nav")).toHaveClass("is-active");

    fireEvent.click(screen.getByText("Ir a Conectores"));
    expect(screen.getByTestId("pathname")).toHaveTextContent("/ajustes");
    expect(screen.getByTestId("seccion-param")).toHaveTextContent("conectores");

    fireEvent.click(screen.getByText("Cambiar Seccion"));
    expect(screen.getByTestId("search")).toHaveTextContent("?seccion=seguridad");
    expect(screen.getByTestId("seccion-param")).toHaveTextContent("seguridad");

    fireEvent.click(screen.getByText("Navegar Metas"));
    expect(screen.getByTestId("pathname")).toHaveTextContent("/metas");
    expect(screen.getByTestId("view")).toHaveTextContent("MetasView");
  });

  it("updates BottomNavV2 active route via real router navigation", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <BottomNavV2 />
        <Routes>
          <Route path="/" element={<div data-testid="route-body">Home</div>} />
          <Route path="/movimientos" element={<div data-testid="route-body">Movimientos</div>} />
          <Route path="/presupuestos" element={<div data-testid="route-body">Presupuestos</div>} />
          <Route path="/metas" element={<div data-testid="route-body">Metas</div>} />
          <Route path="/deudas" element={<div data-testid="route-body">Deudas</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByLabelText("Inicio")).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByLabelText("Presupuestos"));
    expect(screen.getByTestId("route-body")).toHaveTextContent("Presupuestos");
    expect(screen.getByLabelText("Presupuestos")).toHaveAttribute("aria-current", "page");
    expect(screen.getByLabelText("Inicio")).not.toHaveAttribute("aria-current", "page");
  });

  it("matches trailing slashes safely and falls back to NotFound on unknown paths", () => {
    render(
      <MemoryRouter initialEntries={["/movimientos/"]}>
        <RouteHarness />
      </MemoryRouter>
    );
    expect(screen.getByTestId("view")).toHaveTextContent("MovimientosView");

    render(
      <MemoryRouter initialEntries={["/ruta-inexistente/profunda"]}>
        <RouteHarness />
      </MemoryRouter>
    );
    expect(screen.getByText("404")).toBeInTheDocument();
  });
});
