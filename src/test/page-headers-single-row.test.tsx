import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PageHeader } from "@/components/app/PageHeader";
import { PinToHomeButton } from "@/components/widgets/PinToHomeButton";

describe("PageHeader single-row responsive contract", () => {
  it("renders title and actions inside a non-wrapping single horizontal row container", () => {
    const { container } = render(
      <PageHeader
        title="Presupuestos"
        subtitle="Control mensual por categoría"
        showMonthSwitcher
        actions={
          <button type="button" aria-label="Nuevo presupuesto">
            +
          </button>
        }
      />,
    );

    const header = container.querySelector("header");
    expect(header).not.toBeNull();
    const row = header?.firstElementChild;
    expect(row?.className).toContain("flex-nowrap");
    expect(row?.className).not.toContain("flex-col");

    const title = screen.getByRole("heading", { name: "Presupuestos" });
    expect(title.className).toContain("truncate");

    const actionsGroup = row?.lastElementChild;
    expect(actionsGroup?.className).toContain("flex-nowrap");
    expect(actionsGroup?.className).not.toContain("flex-wrap");
  });

  it("hides PinToHomeButton on non-Android platforms when hideWhenUnsupported is set", () => {
    const { container } = render(
      <PinToHomeButton family="budgets_radar" label="Widget" hideWhenUnsupported />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("keeps accessible backTo label when rendered compactly", () => {
    const onClick = vi.fn();
    render(
      <PageHeader
        title="Seguridad"
        backTo={{ label: "Ajustes", onClick }}
      />,
    );
    expect(screen.getByRole("button", { name: "Ajustes" })).toBeInTheDocument();
  });
});
