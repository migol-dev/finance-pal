import { describe, expect, it } from "vitest";
import { sanitizeGoal } from "@/lib/sanitizers";

const validGoal = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  name: "Vacaciones",
  target: 1000,
  saved: 100,
  emoji: "🎯",
  color: "gradient-primary",
};

describe("sanitizeGoal", () => {
  it("preserves description and folderId", () => {
    const folderId = "223e4567-e89b-12d3-a456-426614174000";
    const goal = sanitizeGoal({
      ...validGoal,
      description: "Un viaje con la familia",
      folderId,
    });

    expect(goal?.description).toBe("Un viaje con la familia");
    expect(goal?.folderId).toBe(folderId);
  });

  it("accepts legacy snake_case folder_id values", () => {
    const folderId = "323e4567-e89b-12d3-a456-426614174000";
    const goal = sanitizeGoal({ ...validGoal, folder_id: folderId });
    expect(goal?.folderId).toBe(folderId);
  });

  it("truncates long descriptions to 2000 characters", () => {
    const goal = sanitizeGoal({
      ...validGoal,
      description: "a".repeat(2500),
    });
    expect(goal?.description).toHaveLength(2000);
  });

  it("drops invalid icons and unsafe purchase URLs", () => {
    const goal = sanitizeGoal({
      ...validGoal,
      icon: { kind: "image", value: "javascript:alert(1)" },
      purchaseUrl: "javascript:alert(1)",
    });

    expect(goal?.icon).toBeUndefined();
    expect(goal?.purchaseUrl).toBeUndefined();
  });

  it("normalizes legacy purchase URLs", () => {
    const goal = sanitizeGoal({
      ...validGoal,
      purchaseUrl: "example.com/producto",
    });
    expect(goal?.purchaseUrl).toBe("https://example.com/producto");
  });
});
