import { daysBetween, parseDateLocal, parseGoalDeadline, startOfDay } from "./date";
import type { Goal, GoalPaceInfo, GoalStatusInfo } from "./types";

export function paceForGoal(goal: Goal, now: Date = new Date()): GoalPaceInfo | null {
  if (!goal.deadline) return null;
  const parsed = parseGoalDeadline(goal.deadline);
  if (!parsed) return null;
  const remaining = Math.max(0, goal.target - goal.saved);
  const today = startOfDay(now);
  const dl = startOfDay(parsed);
  const days = Math.max(1, daysBetween(today, dl) || 1);
  return {
    remaining,
    days,
    perDay: remaining / days,
    perWeek: remaining / (days / 7),
    perMonth: remaining / (days / 30),
    overdue: dl < today,
  };
}

export function expectedGoalAt(goal: Goal, date: Date): number {
  if (!goal.deadline) return goal.target;
  const parsed = parseGoalDeadline(goal.deadline);
  if (!parsed) return goal.target;
  const start = startOfDay(parseDateLocal(goal.createdAt ?? date.toISOString()));
  const dl = startOfDay(parsed);
  const total = Math.max(1, daysBetween(start, dl));
  const elapsed = Math.min(total, Math.max(0, daysBetween(start, date)));
  return (goal.target * elapsed) / total;
}

export function actualGoalAt(goal: Goal, date: Date): number {
  const end = startOfDay(date).getTime();
  const contribs = goal.contributions ?? [];
  const totalContribs = contribs.reduce((acc, c) => acc + c.amount, 0);
  const initial = contribs.length > 0 ? Math.max(0, goal.saved - totalContribs) : goal.saved;
  const sum = contribs.reduce((acc, c) => {
    const t = startOfDay(parseDateLocal(c.date)).getTime();
    return t <= end ? acc + c.amount : acc;
  }, 0);
  return Math.max(0, initial + sum);
}

export function statusForGoal(
  goal: Goal,
  tolerancePct: number = 2,
  now: Date = new Date(),
): GoalStatusInfo | null {
  if (goal.saved >= goal.target || Boolean(goal.achievedAt) || Boolean(goal.finalizedAt)) {
    const actual = actualGoalAt(goal, now);
    const ideal = goal.deadline ? expectedGoalAt(goal, now) : goal.target;
    return { kind: "done", diff: actual - ideal, ideal, actual };
  }
  if (!goal.deadline) return null;
  const parsed = parseGoalDeadline(goal.deadline);
  if (!parsed) return null;
  const ideal = expectedGoalAt(goal, now);
  const actual = actualGoalAt(goal, now);
  const diff = actual - ideal;
  const safeTolerancePct = Number.isFinite(tolerancePct)
    ? Math.min(50, Math.max(0, tolerancePct))
    : 2;
  const tolerance = Math.max(50, goal.target * (safeTolerancePct / 100));
  if (diff < -tolerance) return { kind: "behind", diff, ideal, actual };
  if (diff > tolerance) return { kind: "ahead", diff, ideal, actual };
  return { kind: "ontrack", diff, ideal, actual };
}
