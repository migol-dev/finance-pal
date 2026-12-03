import { describe, expect, it } from "vitest";
import {
  GOAL_COLS,
  mapGoalFromDb,
  toUpdatePayload,
  type GoalRow,
} from "@/services/goals.service";

const row: GoalRow = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  name: "Vacaciones",
  description: "Un viaje con la familia",
  target: 5000,
  saved: 1200,
  emoji: "🎯",
  color: "gradient-primary",
  deadline: "2027-01-01",
  icon: { kind: "image", value: "https://images.example.com/goal.jpg" },
  purchase_url: "https://example.com/producto",
  contributions: [{ id: "223e4567-e89b-12d3-a456-426614174000", date: "2026-12-01", amount: 1200 }],
  pinned: true,
  folder_id: "323e4567-e89b-12d3-a456-426614174000",
  created_at: "2026-11-01T10:00:00.000Z",
};

describe("goals.service", () => {
  it("selects the description column", () => {
    expect(GOAL_COLS).toContain("description");
  });

  it("maps description and folderId from the database row", () => {
    const goal = mapGoalFromDb(row);
    expect(goal.description).toBe("Un viaje con la familia");
    expect(goal.folderId).toBe("323e4567-e89b-12d3-a456-426614174000");
    expect(goal.purchaseUrl).toBe("https://example.com/producto");
  });

  it("maps null database values to undefined", () => {
    const goal = mapGoalFromDb({
      ...row,
      description: null,
      deadline: null,
      icon: null,
      purchase_url: null,
      pinned: null,
      folder_id: null,
    });
    expect(goal.description).toBeUndefined();
    expect(goal.deadline).toBeUndefined();
    expect(goal.icon).toBeUndefined();
    expect(goal.purchaseUrl).toBeUndefined();
    expect(goal.pinned).toBeUndefined();
    expect(goal.folderId).toBeUndefined();
  });

  it("sends null to clear optional columns", () => {
    const payload = toUpdatePayload({
      description: undefined,
      deadline: undefined,
      icon: undefined,
      purchaseUrl: undefined,
      folderId: undefined,
    });
    expect(payload).toEqual({
      description: null,
      deadline: null,
      icon: null,
      purchase_url: null,
      folder_id: null,
    });
  });

  it("does not touch fields absent from the patch", () => {
    expect(toUpdatePayload({ name: "Nueva" })).toEqual({ name: "Nueva" });
  });
});
