import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { PageSkeleton } from "@/components/app/PageSkeleton";

describe("1:1 Zero-CLS PageSkeleton coverage", () => {
  const routes: Array<{ path: string; label: string }> = [
    { path: "/", label: "Cargando panel patrimonial" },
    { path: "/movimientos", label: "Cargando libro mayor" },
    { path: "/presupuestos", label: "Cargando presupuestos" },
    { path: "/cuentas", label: "Cargando cuentas" },
    { path: "/fijos", label: "Cargando conceptos fijos" },
    { path: "/metas", label: "Cargando metas de ahorro" },
    { path: "/deudas", label: "Cargando pasivos" },
    { path: "/anual", label: "Cargando panorama anual" },
    { path: "/historial", label: "Cargando archivo histórico" },
    { path: "/ajustes", label: "Cargando configuración" },
  ];

  it.each(routes)("renders dedicated structural skeleton for $path", ({ path, label }) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <PageSkeleton />
      </MemoryRouter>,
    );
    expect(screen.getByRole("status", { name: label })).toBeInTheDocument();
  });

  it("Dashboard skeleton uses de-boxed lg:grid-cols-12 layout with 3-column flow KPIs", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/"]}>
        <PageSkeleton />
      </MemoryRouter>,
    );
    expect(container.querySelector(".lg\\:grid-cols-12")).not.toBeNull();
    expect(container.querySelector(".lg\\:col-span-7")).not.toBeNull();
    expect(container.querySelector(".lg\\:col-span-5")).not.toBeNull();
    const kpiGrid = container.querySelector(".grid-cols-3");
    expect(kpiGrid).not.toBeNull();
    expect(kpiGrid?.children.length).toBe(3);
  });
});
