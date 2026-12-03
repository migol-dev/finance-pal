import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExpandableText } from "@/components/app/ExpandableText";

describe("ExpandableText", () => {
  it("renders short text without a toggle", () => {
    render(<ExpandableText text="Una descripción corta" />);
    expect(screen.getByText("Una descripción corta")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver más" })).not.toBeInTheDocument();
  });

  it("collapses long text and toggles it", () => {
    const longText = "Detalle ".repeat(50).trim();
    render(<ExpandableText text={longText} />);

    const toggle = screen.getByRole("button", { name: "Ver más" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Ver menos" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    fireEvent.click(screen.getByRole("button", { name: "Ver menos" }));
    expect(screen.getByRole("button", { name: "Ver más" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
  });

  it("renders nothing for empty text", () => {
    const { container } = render(<ExpandableText text="   " />);
    expect(container).toBeEmptyDOMElement();
  });
});
