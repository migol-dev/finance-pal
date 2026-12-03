import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { IconPicker } from "@/components/app/IconPicker";

// Mock resize observer which might be needed by dialogs/cropper
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

describe("IconPicker", () => {
  it("renders with default emoji", () => {
    render(<IconPicker onChange={vi.fn()} />);
    expect(screen.getByText("Cambiar icono")).toBeInTheDocument();
  });

  it("opens dialog on click", () => {
    render(<IconPicker onChange={vi.fn()} />);
    const btn = screen.getByText("Cambiar icono");
    fireEvent.click(btn);
    expect(screen.getByText("Elige un icono")).toBeInTheDocument();
  });

  it("accepts a safe external HTTPS image URL", () => {
    const onChange = vi.fn();
    render(<IconPicker onChange={onChange} />);
    fireEvent.click(screen.getByText("Cambiar icono"));
    fireEvent.click(screen.getByRole("button", { name: /Enlace/ }));

    const input = screen.getByPlaceholderText("https://ejemplo.com/imagen.jpg");
    const useButton = screen.getByRole("button", { name: /Usar imagen/ });

    fireEvent.change(input, { target: { value: "javascript:alert(1)" } });
    expect(useButton).toBeDisabled();

    fireEvent.change(input, {
      target: { value: "https://images.example.com/goal.jpg" },
    });
    expect(useButton).not.toBeDisabled();

    fireEvent.click(useButton);
    expect(onChange).toHaveBeenCalledWith({
      kind: "image",
      value: "https://images.example.com/goal.jpg",
    });
  });
});
