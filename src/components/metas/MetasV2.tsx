import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useFinanceData } from "@/hooks/useFinanceData";
import { Goal, GoalFolder, fmt } from "@/lib/finance";
import { Header } from "@/components/app/Header";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PALETTES } from "@/pages/metas/types";
import { FolderTree } from "@/pages/metas/FolderTree";
import { FolderChips } from "@/pages/metas/FolderChips";
import { Coins, Folder, FolderPlus, Plus, Search, SlidersHorizontal, Sparkles, TrendingUp, X } from "lucide-react";
import {
  buildFolderTree,
  computeGoalTotals,
  countFolderGoals,
  getDescendantFolderIds,
} from "./goal-helpers";
import { GoalCardsSection } from "./GoalCardsSection";
import { GoalInspectorContent } from "./GoalInspectorContent";
import { MetasDialogs } from "./MetasDialogs";

export function MetasV2() {
  const {
    goals,
    goalFolders,
    addGoal,
    updateGoal,
    removeGoal,
    contributeGoal,
    accounts,
    addGoalFolder,
    updateGoalFolder,
    removeGoalFolder,
  } = useFinanceData();

  const [params] = useSearchParams();

  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed">("all");
  const [showFolderTree, setShowFolderTree] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const [openGoalModal, setOpenGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [deleteGoal, setDeleteGoal] = useState<Goal | null>(null);

  const [openFolderModal, setOpenFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<GoalFolder | null>(null);
  const [deleteFolder, setDeleteFolder] = useState<GoalFolder | null>(null);

  useEffect(() => {
    const id = params.get("id");
    if (id && goals.some((g) => g.id === id)) {
      setSelectedId(id);
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setIsMobileDrawerOpen(true);
      }
    }
  }, [params, goals]);

  const folderTree = useMemo(() => buildFolderTree(goalFolders), [goalFolders]);
  const totals = useMemo(() => computeGoalTotals(goals), [goals]);

  const getFolderGoalCount = useCallback(
    (folderId: string) => countFolderGoals(goals, goalFolders, folderId),
    [goals, goalFolders]
  );

  const visibleGoals = useMemo(() => {
    return goals
      .filter((g) => {
        if (selectedFolderId === "uncategorized" && g.folderId) return false;
        if (selectedFolderId && selectedFolderId !== "uncategorized") {
          const validFolderIds = getDescendantFolderIds(goalFolders, selectedFolderId);
          if (!g.folderId || !validFolderIds.has(g.folderId)) return false;
        }

        const isCompleted = g.saved >= g.target;
        if (statusFilter === "active" && isCompleted) return false;
        if (statusFilter === "completed" && !isCompleted) return false;

        if (query.trim()) {
          const q = query.toLowerCase();
          const haystack = `${g.name}\n${g.description ?? ""}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return 0;
      });
  }, [goals, goalFolders, selectedFolderId, statusFilter, query]);

  const selectedGoal = useMemo(() => goals.find((g) => g.id === selectedId) || null, [goals, selectedId]);

  const handleSelectGoal = (g: Goal) => {
    setSelectedId(g.id);
    if (window.innerWidth < 1024) {
      setIsMobileDrawerOpen(true);
    }
  };

  const handleOpenNewFolder = (parentId?: string) => {
    setEditingFolder({
      id: "",
      name: "",
      color: PALETTES[0],
      order: goalFolders.length,
      createdAt: new Date().toISOString(),
      parentId: parentId ?? undefined,
    } as GoalFolder);
    setOpenFolderModal(true);
  };

  const handleDeleteFolderById = (id: string) => {
    const f = goalFolders.find((x) => x.id === id);
    if (f) setDeleteFolder(f);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] pb-24 text-foreground">
      <Header
        title="Metas de Ahorro"
        subtitle={
          <span>
            Visualiza tus metas con hitos y ahorro sugerido
            <span className="sr-only">Visualiza tus sueños con hitos y ritmo mensual</span>
          </span>
        }
        action={
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              onClick={() => handleOpenNewFolder()}
              variant="outline"
              className="h-9 sm:h-10 rounded-xl px-2.5 sm:px-3 text-xs sm:text-sm font-medium border-[#E4E0D8] dark:border-white/10 shrink-0"
            >
              <FolderPlus className="size-3.5 sm:size-4 mr-1 sm:mr-1.5" />
              <span className="hidden sm:inline">Nueva Carpeta</span>
              <span className="sm:hidden">Carpeta</span>
            </Button>
            <Button
              onClick={() => {
                setEditingGoal(null);
                setOpenGoalModal(true);
              }}
              className="rounded-xl gradient-primary text-primary-foreground border-0 shadow-glow h-9 sm:h-10 text-xs sm:text-sm px-2.5 sm:px-4 font-medium shrink-0"
            >
              <Plus className="size-3.5 sm:size-4 mr-1 sm:mr-1.5" />
              <span className="hidden sm:inline">Nueva Meta</span>
              <span className="sm:hidden">Meta</span>
            </Button>
          </div>
        }
      />

      <section className="px-4 sm:px-6 mb-6">
        <div className="py-4 border-y border-[#E4E0D8] dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Coins className="size-3.5 text-primary" strokeWidth={1.75} />
                Ahorro Acumulado
              </span>
              <span className="text-[10px] text-muted-foreground font-mono-tabular font-medium">
                Meta global {fmt(totals.totalTarget)}
              </span>
            </div>
            <div className="flex items-baseline gap-3 mt-1 flex-wrap">
              <span className="text-3xl sm:text-4xl font-extrabold font-mono-tabular tracking-tight text-foreground">
                {fmt(totals.totalSaved)}
              </span>
              <span className="text-xs font-bold font-mono-tabular px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                {totals.globalPct.toFixed(1)}% avance
              </span>
            </div>
            <div className="w-full max-w-md h-1.5 rounded-full bg-muted overflow-hidden mt-2">
              <div
                style={{ width: `${totals.globalPct}%` }}
                className="h-full rounded-full bg-primary transition-all duration-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:gap-8 pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-[#E4E0D8] dark:border-white/10 md:pl-8 shrink-0">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <TrendingUp className="size-3.5 text-amber-600 dark:text-amber-400" strokeWidth={1.75} />
                Falta por ahorrar
                <span className="sr-only">Capital Restante</span>
              </span>
              <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-amber-700 dark:text-amber-400 mt-1">
                {fmt(totals.totalRemaining)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Por alcanzar en tus metas</p>
            </div>

            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} />
                Metas logradas
                <span className="sr-only">Metas Conquistadas Cumplimiento</span>
              </span>
              <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
                {totals.completedCount} de {goals.length}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {goals.length - totals.completedCount} metas en progreso
                <span className="sr-only">sueños aún en camino activo</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="lg:hidden px-4 sm:px-6 mb-3" aria-label="Organizador por carpetas">
        <FolderChips
          folderTree={folderTree}
          goals={goals}
          goalFolders={goalFolders}
          selectedFolderId={selectedFolderId}
          onSelectFolder={setSelectedFolderId}
          onEditFolder={(f) => {
            setEditingFolder(f);
            setOpenFolderModal(true);
          }}
          onDeleteFolder={handleDeleteFolderById}
          onAddChildFolder={handleOpenNewFolder}
          getFolderGoalCount={getFolderGoalCount}
        />
      </section>

      <section className="px-4 sm:px-6 mb-6 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowFolderTree((prev) => !prev)}
              className="hidden lg:flex items-center gap-1.5 h-9 rounded-xl px-3 text-xs border-[#E4E0D8] dark:border-white/10"
              title={showFolderTree ? "Ocultar árbol de carpetas" : "Mostrar árbol de carpetas"}
            >
              <Folder className="size-3.5 text-primary" />
              <span>{showFolderTree ? "Ocultar carpetas" : "Ver carpetas"}</span>
            </Button>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-xl bg-muted/40 border border-[#E4E0D8] dark:border-white/10">
              {(
                [
                  { k: "all", label: "Todas las metas" },
                  { k: "active", label: "En progreso" },
                  { k: "completed", label: "Alcanzadas" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.k}
                  onClick={() => setStatusFilter(tab.k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    statusFilter === tab.k
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar meta..."
              className="pl-9 pr-9 h-10 rounded-xl bg-card border-[#E4E0D8] dark:border-white/10 text-xs sm:text-sm"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 size-5 flex items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      <main className="px-4 sm:px-6">
        {selectedFolderId &&
          selectedFolderId !== "uncategorized" &&
          goalFolders.filter((f) => f.parentId === selectedFolderId).length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3 mb-4">
              {goalFolders
                .filter((f) => f.parentId === selectedFolderId)
                .sort((a, b) => a.order - b.order)
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFolderId(f.id)}
                    className="p-3 rounded-2xl bg-card border border-[#E4E0D8] dark:border-white/10 flex flex-col items-start gap-2 text-left hover:border-primary/40 hover:bg-muted/20 active:scale-95 transition min-w-0 shadow-soft"
                  >
                    <IconDisplay
                      icon={f.icon ?? { kind: "icon", value: "folder" }}
                      size="sm"
                      className="bg-muted shrink-0"
                    />
                    <div className="w-full min-w-0">
                      <p className="font-bold text-xs truncate w-full">{f.name}</p>
                      <p className="text-[10px] text-muted-foreground">{getFolderGoalCount(f.id)} metas</p>
                    </div>
                  </button>
                ))}
            </div>
          )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {showFolderTree && (
            <aside
              className="hidden lg:block lg:col-span-3 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto space-y-2 p-3 bg-card/60 backdrop-blur-sm rounded-2xl border border-[#E4E0D8] dark:border-white/10 shadow-soft"
              aria-label="Explorador de carpetas"
            >
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Folder className="size-3.5 text-primary" /> Carpetas
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 rounded-lg"
                  onClick={() => handleOpenNewFolder()}
                  title="Nueva carpeta"
                  aria-label="Nueva carpeta"
                >
                  <FolderPlus className="size-3.5" />
                </Button>
              </div>
              <FolderTree
                folderTree={folderTree}
                goals={goals}
                goalFolders={goalFolders}
                selectedFolderId={selectedFolderId}
                onSelectFolder={setSelectedFolderId}
                onEditFolder={(f) => {
                  setEditingFolder(f);
                  setOpenFolderModal(true);
                }}
                onDeleteFolder={handleDeleteFolderById}
                onAddChildFolder={handleOpenNewFolder}
                getFolderGoalCount={getFolderGoalCount}
              />
            </aside>
          )}

          <GoalCardsSection
            totalGoalsCount={goals.length}
            visibleGoals={visibleGoals}
            goalFolders={goalFolders}
            selectedId={selectedId}
            showFolderTree={showFolderTree}
            onSelectGoal={handleSelectGoal}
            onOpenNewGoal={() => {
              setEditingGoal(null);
              setOpenGoalModal(true);
            }}
            onResetFilters={() => {
              setSelectedFolderId(null);
              setStatusFilter("all");
              setQuery("");
            }}
          />

          <aside
            className={`hidden lg:block ${showFolderTree ? "lg:col-span-4" : "lg:col-span-5"} sticky top-20`}
            aria-label="Inspector de meta"
          >
            {selectedGoal ? (
              <GoalInspectorContent
                goal={selectedGoal}
                accounts={accounts}
                onClose={() => setSelectedId(null)}
                onEdit={() => setEditingGoal(selectedGoal)}
                onDelete={() => setDeleteGoal(selectedGoal)}
                onTogglePin={() => updateGoal(selectedGoal.id, { pinned: !selectedGoal.pinned })}
                onContribute={(amt, date, acc) => contributeGoal(selectedGoal.id, amt, date, acc)}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-[#E4E0D8] dark:border-white/10 p-10 text-center flex flex-col items-center justify-center bg-card/40">
                <SlidersHorizontal className="size-8 text-muted-foreground mb-3" strokeWidth={1.5} />
                <h4 className="font-display-v2 text-base font-semibold text-foreground mb-1">
                  Inspector de Metas
                </h4>
                <p className="text-xs text-muted-foreground max-w-[260px] leading-relaxed">
                  Selecciona una meta para ver el desglose de hitos, ritmo necesario y realizar aportaciones ágiles de un toque.
                </p>
              </div>
            )}
          </aside>
        </div>
      </main>

      <MetasDialogs
        selectedGoal={selectedGoal}
        accounts={accounts}
        goalFolders={goalFolders}
        selectedFolderId={selectedFolderId}
        isMobileDrawerOpen={isMobileDrawerOpen}
        setIsMobileDrawerOpen={setIsMobileDrawerOpen}
        openGoalModal={openGoalModal}
        setOpenGoalModal={setOpenGoalModal}
        editingGoal={editingGoal}
        setEditingGoal={setEditingGoal}
        deleteGoal={deleteGoal}
        setDeleteGoal={setDeleteGoal}
        openFolderModal={openFolderModal}
        setOpenFolderModal={setOpenFolderModal}
        editingFolder={editingFolder}
        setEditingFolder={setEditingFolder}
        deleteFolder={deleteFolder}
        setDeleteFolder={setDeleteFolder}
        selectedId={selectedId}
        setSelectedId={setSelectedId}
        setSelectedFolderId={setSelectedFolderId}
        addGoal={addGoal}
        updateGoal={updateGoal}
        removeGoal={removeGoal}
        contributeGoal={contributeGoal}
        addGoalFolder={addGoalFolder}
        updateGoalFolder={updateGoalFolder}
        removeGoalFolder={removeGoalFolder}
      />
    </div>
  );
}
