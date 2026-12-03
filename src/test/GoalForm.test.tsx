import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GoalForm } from "@/pages/metas/GoalForm";
import type { Goal } from "@/lib/finance";

const existingGoal: Goal = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  name: "Viaje",
  description: "Descripción anterior",
  target: 1000,
  saved: 100,
  emoji: "🎯",
  color: "gradient-primary",
};

describe("GoalForm", () => {
  it("saves the description and normalizes legacy purchase URLs", () => {
    const onSave = vi.fn();
    render(<GoalForm initial={null} folders={[]} onSave={onSave} />);

    fireEvent.change(screen.getByPlaceholderText("Ej. Vacaciones a Cancún"), {
      target: { value: "Viaje" },
    });
    fireEvent.change(screen.getByPlaceholderText("0.00"), {
      target: { value: "1000" },
    });
    fireEvent.change(
      screen.getByPlaceholderText("Detalles, motivación o notas de esta meta..."),
      { target: { value: "  Detalles del viaje  " } }
    );
    fireEvent.change(screen.getByPlaceholderText("https://..."), {
      target: { value: "example.com/producto" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Crear meta" }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Detalles del viaje",
        purchaseUrl: "https://example.com/producto",
      })
    );
  });

  it("sends undefined when the description is cleared", () => {
    const onSave = vi.fn();
    render(<GoalForm initial={existingGoal} folders={[]} onSave={onSave} />);

    fireEvent.change(
      screen.getByPlaceholderText("Detalles, motivación o notas de esta meta..."),
      { target: { value: "   " } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ description: undefined })
    );
  });

  it("rejects unsafe purchase URLs without saving", () => {
    const onSave = vi.fn();
    render(<GoalForm initial={null} folders={[]} onSave={onSave} />);

    fireEvent.change(screen.getByPlaceholderText("Ej. Vacaciones a Cancún"), {
      target: { value: "Viaje" },
    });
    fireEvent.change(screen.getByPlaceholderText("0.00"), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByPlaceholderText("https://..."), {
      target: { value: "javascript:alert(1)" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Crear meta" }));

    expect(onSave).not.toHaveBeenCalled();
  });
});
