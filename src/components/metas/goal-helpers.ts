import {
  Account,
  Goal,
  GoalFolder,
  Transaction,
  analyzeGoalFundingPool,
  fromCents,
  getGoalLifecycleState,
  paceForGoal,
  statusForGoal,
} from "@/lib/finance";
import type { FolderNode } from "@/pages/metas/types";

export const localDateNow = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function getGoalProgress(
  goal: Goal,
  transactions: Transaction[] = [],
  accounts: Account[] = [],
) {
  const pool = analyzeGoalFundingPool(goal, transactions, accounts);
  const lifecycle = getGoalLifecycleState(goal, pool);
  const pct = goal.target > 0 ? Math.min(100, (goal.saved / goal.target) * 100) : 0;
  const remaining = Math.max(0, goal.target - goal.saved);
  const completed = lifecycle !== "active";
  const pace = paceForGoal(goal);
  const status = statusForGoal(goal, 2);

  const milestones = [
    { label: "25%", value: goal.target * 0.25, reached: goal.saved >= goal.target * 0.25 },
    { label: "50%", value: goal.target * 0.5, reached: goal.saved >= goal.target * 0.5 },
    { label: "75%", value: goal.target * 0.75, reached: goal.saved >= goal.target * 0.75 },
    { label: "100%", value: goal.target, reached: completed },
  ];

  return {
    pct,
    remaining,
    completed,
    lifecycle,
    pool,
    availableAmount: fromCents(pool.availableInGoalCents),
    spentAmount: fromCents(pool.spentFromGoalCents),
    surplusDisposedAmount: fromCents(pool.surplusDisposedCents),
    pace,
    status,
    milestones,
  };
}

export function buildFolderTree(goalFolders: GoalFolder[]): FolderNode[] {
  const folderMap = new Map<string, FolderNode>();
  goalFolders.forEach((f) => folderMap.set(f.id, { ...f, children: [] }));

  const roots: FolderNode[] = [];
  goalFolders.forEach((f) => {
    const folder = folderMap.get(f.id)!;
    if (f.parentId && f.parentId !== f.id) {
      const parent = folderMap.get(f.parentId);
      if (parent) {
        parent.children.push(folder);
        return;
      }
    }
    roots.push(folder);
  });

  // Break cycles so orphaned cyclic folders remain visible at root level
  const reachable = new Set<string>();
  const markReachable = (nodes: FolderNode[]) => {
    nodes.forEach((n) => {
      if (reachable.has(n.id)) return;
      reachable.add(n.id);
      markReachable(n.children);
    });
  };
  markReachable(roots);

  goalFolders.forEach((f) => {
    if (!reachable.has(f.id)) {
      const node = folderMap.get(f.id)!;
      roots.push(node);
      markReachable([node]);
    }
  });

  const visitedSort = new Set<string>();
  const sortFolders = (folders: FolderNode[]) => {
    folders.sort((a, b) => a.order - b.order).forEach((f) => {
      if (visitedSort.has(f.id)) return;
      visitedSort.add(f.id);
      f.children = f.children.filter((c) => !visitedSort.has(c.id));
      sortFolders(f.children);
    });
  };
  sortFolders(roots);

  return roots;
}

export function getDescendantFolderIds(goalFolders: GoalFolder[], folderId: string): Set<string> {
  const visited = new Set<string>([folderId]);
  const addChildren = (pid: string) => {
    goalFolders
      .filter((f) => f.parentId === pid)
      .forEach((c) => {
        if (visited.has(c.id)) return;
        visited.add(c.id);
        addChildren(c.id);
      });
  };
  addChildren(folderId);
  return visited;
}

export function countFolderGoals(
  goals: Goal[],
  goalFolders: GoalFolder[],
  folderId: string,
  visited: Set<string> = new Set(),
): number {
  if (visited.has(folderId)) return 0;
  visited.add(folderId);
  let count = goals.filter((g) => g.folderId === folderId).length;
  const children = goalFolders.filter((f) => f.parentId === folderId);
  children.forEach((c) => {
    count += countFolderGoals(goals, goalFolders, c.id, visited);
  });
  return count;
}

export function computeGoalTotals(
  goals: Goal[],
  transactions: Transaction[] = [],
  accounts: Account[] = [],
) {
  let totalSaved = 0;
  let totalAvailable = 0;
  let totalTarget = 0;
  let totalRemaining = 0;
  let completedCount = 0;
  let readyCount = 0;
  let finalizedCount = 0;

  goals.forEach((g) => {
    const pool = analyzeGoalFundingPool(g, transactions, accounts);
    const lifecycle = getGoalLifecycleState(g, pool);
    totalSaved += g.saved;
    totalAvailable += fromCents(pool.availableInGoalCents);
    totalTarget += g.target;
    if (lifecycle === "active") {
      totalRemaining += Math.max(0, g.target - g.saved);
    } else {
      completedCount += 1;
      if (lifecycle === "ready") readyCount += 1;
      else finalizedCount += 1;
    }
  });

  const globalPct = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;

  return {
    totalSaved,
    totalAvailable,
    totalTarget,
    globalPct,
    completedCount,
    readyCount,
    finalizedCount,
    totalRemaining,
  };
}
