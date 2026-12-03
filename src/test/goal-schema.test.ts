import { describe, expect, it } from "vitest";
import { goalSchema } from "@/lib/validators";

const validGoal = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  name: "Vacaciones",
  target: 1000,
  saved: 0,
};

describe("goalSchema", () => {
  it("accepts a goal with a description", () => {
    const result = goalSchema.safeParse({
      ...validGoal,
      description: "Un viaje con la familia",
    });
    expect(result.success).toBe(true);
  });

  it("rejects descriptions longer than 2000 characters", () => {
    const result = goalSchema.safeParse({
      ...validGoal,
      description: "a".repeat(2001),
    });
    expect(result.success).toBe(false);
  });

  it("accepts a safe external HTTPS image icon", () => {
    const result = goalSchema.safeParse({
      ...validGoal,
      icon: { kind: "image", value: "https://images.example.com/goal.jpg" },
    });
    expect(result.success).toBe(true);
  });

  it("rejects unsafe image icons", () => {
    for (const value of [
      "javascript:alert(1)",
      "http://example.com/a.png",
      "https://127.0.0.1/a.png",
      "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
    ]) {
      const result = goalSchema.safeParse({
        ...validGoal,
        icon: { kind: "image", value },
      });
      expect(result.success).toBe(false);
    }
  });

  it("accepts legacy purchase URLs without a scheme", () => {
    const result = goalSchema.safeParse({
      ...validGoal,
      purchaseUrl: "attifunda.com/producto",
    });
    expect(result.success).toBe(true);
  });

  it("rejects dangerous purchase URLs", () => {
    for (const value of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "https://127.0.0.1",
      "https://localhost",
      "https://user:pass@evil.com",
    ]) {
      const result = goalSchema.safeParse({ ...validGoal, purchaseUrl: value });
      expect(result.success).toBe(false);
    }
  });

  it("keeps unknown fields rejected", () => {
    const result = goalSchema.safeParse({ ...validGoal, unexpected: true });
    expect(result.success).toBe(false);
  });
});
