import { Goal, GoalFolder, paceForGoal, statusForGoal } from "@/lib/finance";
import type { FolderNode } from "@/pages/metas/types";

export const localDateNow = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function getGoalProgress(goal: Goal) {
  const pct = goal.target > 0 ? Math.min(100, (goal.saved / goal.target) * 100) : 0;
  const remaining = Math.max(0, goal.target - goal.saved);
  const completed = goal.saved >= goal.target;
  const pace = paceForGoal(goal);
  const status = statusForGoal(goal, 2);

  const milestones = [
    { label: "25%", value: goal.target * 0.25, reached: goal.saved >= goal.target * 0.25 },
    { label: "50%", value: goal.target * 0.5, reached: goal.saved >= goal.target * 0.5 },
    { label: "75%", value: goal.target * 0.75, reached: goal.saved >= goal.target * 0.75 },
    { label: "100%", value: goal.target, reached: completed },
  ];

  return { pct, remaining, completed, pace, status, milestones };
}

export function buildFolderTree(goalFolders: GoalFolder[]): FolderNode[] {
  const folderMap = new Map<string, FolderNode>();
  goalFolders.forEach((f) => folderMap.set(f.id, { ...f, children: [] }));

  const roots: FolderNode[] = [];
  goalFolders.forEach((f) => {
    const folder = folderMap.get(f.id)!;
    if (f.parentId) {
      const parent = folderMap.get(f.parentId);
      if (parent) parent.children.push(folder);
    } else {
      roots.push(folder);
    }
  });

  const sortFolders = (folders: FolderNode[]) => {
    folders.sort((a, b) => a.order - b.order).forEach((f) => sortFolders(f.children));
  };
  sortFolders(roots);

  return roots;
}

export function getDescendantFolderIds(goalFolders: GoalFolder[], folderId: string): Set<string> {
  const set = new Set<string>([folderId]);
  const addChildren = (pid: string) => {
    goalFolders
      .filter((f) => f.parentId === pid)
      .forEach((c) => {
        set.add(c.id);
        addChildren(c.id);
      });
  };
  addChildren(folderId);
  return set;
}

export function countFolderGoals(
  goals: Goal[],
  goalFolders: GoalFolder[],
  folderId: string
): number {
  let count = goals.filter((g) => g.folderId === folderId).length;
  const children = goalFolders.filter((f) => f.parentId === folderId);
  children.forEach((c) => {
    count += countFolderGoals(goals, goalFolders, c.id);
  });
  return count;
}

export function computeGoalTotals(goals: Goal[]) {
  let totalSaved = 0;
  let totalTarget = 0;
  let completedCount = 0;

  goals.forEach((g) => {
    totalSaved += g.saved;
    totalTarget += g.target;
    if (g.saved >= g.target) completedCount += 1;
  });

  const globalPct = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;
  const totalRemaining = Math.max(0, totalTarget - totalSaved);

  return { totalSaved, totalTarget, globalPct, completedCount, totalRemaining };
}
