import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useFinanceData } from "@/hooks/useFinanceData";
import { Goal, GoalFolder, Transaction, fmt, getGoalLifecycleState } from "@/lib/finance";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PALETTES } from "@/pages/metas/types";
import { FolderTree } from "@/pages/metas/FolderTree";
import { FolderChips } from "@/pages/metas/FolderChips";
import {
  Coins,
  Folder,
  FolderPlus,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  buildFolderTree,
  computeGoalTotals,
  countFolderGoals,
  getDescendantFolderIds,
} from "./goal-helpers";
import { GoalCardsSection } from "./GoalCardsSection";
import { GoalInspectorContent } from "./GoalInspectorContent";
import { MetasDialogs } from "./MetasDialogs";

function MetasHeader({
  onNewFolder,
  onNewGoal,
}: {
  onNewFolder: () => void;
  onNewGoal: () => void;
}) {
  return (
    <PageHeader
      title="Metas de Ahorro"
      subtitle={
        <span>
          Visualiza tus metas con hitos y ahorro sugerido
          <span className="sr-only">Visualiza tus sueños con hitos y ritmo mensual</span>
        </span>
      }
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
          <Button
            onClick={onNewFolder}
            variant="outline"
            aria-label="Nueva carpeta"
            title="Nueva carpeta"
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 rounded-lg px-2.5 sm:px-3 text-xs sm:text-sm font-medium border-border-subtle gap-1.5 shrink-0"
          >
            <FolderPlus className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Nueva Carpeta</span>
          </Button>
          <Button
            onClick={onNewGoal}
            aria-label="Nueva meta"
            title="Nueva meta"
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 rounded-lg text-xs sm:text-sm px-2.5 sm:px-4 font-medium gap-1.5 shrink-0"
          >
            <Plus className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Nueva Meta</span>
          </Button>
        </div>
      }
    />
  );
}

function MetasSummary({ goals, transactions, accounts }: { goals: Goal[]; transactions: Transaction[]; accounts: import("@/lib/finance").Account[] }) {
  const totals = useMemo(() => computeGoalTotals(goals, transactions, accounts), [goals, transactions, accounts]);
  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-4 mb-6">
      <div className="py-4 border-y border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Coins className="size-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
              Disponible en Metas
              <span className="sr-only">Ahorro Acumulado</span>
            </span>
            <span className="text-[10px] text-muted-foreground font-mono-tabular font-medium">
              Meta global {fmt(totals.totalTarget)}
            </span>
          </div>
          <div className="flex items-baseline gap-3 mt-1 flex-wrap">
            <span className="text-3xl sm:text-4xl font-extrabold font-mono-tabular tracking-tight text-foreground">
              {fmt(totals.totalAvailable)}
            </span>
            <span className="text-xs font-bold font-mono-tabular px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
              {totals.globalPct.toFixed(1)}% avance
            </span>
          </div>
          <div className="w-full max-w-md h-1.5 rounded-full bg-muted overflow-hidden mt-2">
            <div
              style={{ width: `${totals.globalPct}%` }}
              className="h-full rounded-full bg-primary transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 sm:gap-8 pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-border-subtle md:pl-8 shrink-0">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <TrendingUp className="size-3.5 text-warning" strokeWidth={1.75} aria-hidden="true" />
              Falta por ahorrar
              <span className="sr-only">Capital Restante</span>
            </span>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-warning mt-1">
              {fmt(totals.totalRemaining)}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Por alcanzar en tus metas</p>
          </div>

          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-success" strokeWidth={1.75} aria-hidden="true" />
              Metas logradas
              <span className="sr-only">Metas Conquistadas Cumplimiento</span>
            </span>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-success mt-1">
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
  );
}

const STATUS_TABS = [
  { k: "all", label: "Todas" },
  { k: "active", label: "En progreso" },
  { k: "ready", label: "Listas para usar" },
  { k: "finalized", label: "Finalizadas" },
] as const;

type MetasStatusFilter = (typeof STATUS_TABS)[number]["k"];

function MetasControls({
  showFolderTree,
  statusFilter,
  query,
  onToggleFolderTree,
  onStatusFilterChange,
  onQueryChange,
}: {
  showFolderTree: boolean;
  statusFilter: MetasStatusFilter;
  query: string;
  onToggleFolderTree: () => void;
  onStatusFilterChange: (value: MetasStatusFilter) => void;
  onQueryChange: (value: string) => void;
}) {
  return (
    <section className="px-4 sm:px-6 lg:px-0 mb-6 space-y-3">
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleFolderTree}
            className="hidden lg:flex items-center gap-1.5 h-9 rounded-lg px-3 text-xs border-border-subtle"
            title={showFolderTree ? "Ocultar árbol de carpetas" : "Mostrar árbol de carpetas"}
          >
            <Folder className="size-3.5 text-primary" aria-hidden="true" />
            <span>{showFolderTree ? "Ocultar carpetas" : "Ver carpetas"}</span>
          </Button>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 rounded-xl bg-muted/40 border border-border-subtle max-w-full">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.k}
                type="button"
                onClick={() => onStatusFilterChange(tab.k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[44px] sm:min-h-[36px] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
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
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Buscar meta..."
            className="pl-9 pr-9 h-10 rounded-lg bg-card border-border-subtle text-xs sm:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              aria-label="Limpiar búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 size-5 flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function MetasSubfolders({
  selectedFolderId,
  goalFolders,
  getFolderGoalCount,
  onSelectFolder,
}: {
  selectedFolderId: string | null;
  goalFolders: GoalFolder[];
  getFolderGoalCount: (folderId: string) => number;
  onSelectFolder: (id: string) => void;
}) {
  if (!selectedFolderId || selectedFolderId === "uncategorized") return null;
  const children = goalFolders.filter((f) => f.parentId === selectedFolderId);
  if (children.length === 0) return null;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3 mb-4">
      {children
        .sort((a, b) => a.order - b.order)
        .map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelectFolder(f.id)}
            className="p-3 rounded-xl bg-card border border-border-subtle flex flex-col items-start gap-2 text-left hover:border-primary/40 hover:bg-muted/20 active:scale-[0.98] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none min-w-0 shadow-soft"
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
  );
}

function MetasFolderTreeAside({
  folderTree,
  goals,
  goalFolders,
  selectedFolderId,
  onSelectFolder,
  onEditFolder,
  onDeleteFolder,
  onAddChildFolder,
  getFolderGoalCount,
}: {
  folderTree: ReturnType<typeof buildFolderTree>;
  goals: Goal[];
  goalFolders: GoalFolder[];
  selectedFolderId: string | null;
  onSelectFolder: (id: string | null) => void;
  onEditFolder: (f: GoalFolder) => void;
  onDeleteFolder: (id: string) => void;
  onAddChildFolder: (parentId?: string) => void;
  getFolderGoalCount: (folderId: string) => number;
}) {
  return (
    <aside
      className="hidden lg:block lg:col-span-3 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto space-y-2 p-2.5 bg-card/60 rounded-xl border border-border-subtle shadow-soft"
      aria-label="Explorador de carpetas"
    >
      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <Folder className="size-3.5 text-primary" aria-hidden="true" /> Carpetas
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 rounded-lg"
          onClick={() => onAddChildFolder()}
          title="Nueva carpeta"
          aria-label="Nueva carpeta"
        >
          <FolderPlus className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
      <FolderTree
        folderTree={folderTree}
        goals={goals}
        goalFolders={goalFolders}
        selectedFolderId={selectedFolderId}
        onSelectFolder={onSelectFolder}
        onEditFolder={onEditFolder}
        onDeleteFolder={onDeleteFolder}
        onAddChildFolder={onAddChildFolder}
        getFolderGoalCount={getFolderGoalCount}
      />
    </aside>
  );
}

export function MetasV2() {
  const {
    goals,
    goalFolders,
    transactions = [],
    addGoal,
    updateGoal,
    removeGoal,
    contributeGoal,
    spendFromGoal,
    finalizeGoal,
    reopenGoal,
    uploadReceipt,
    accounts,
    addGoalFolder,
    updateGoalFolder,
    removeGoalFolder,
  } = useFinanceData();

  const [params] = useSearchParams();

  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<MetasStatusFilter>("all");
  const [showFolderTree, setShowFolderTree] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const [openGoalModal, setOpenGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [deleteGoal, setDeleteGoal] = useState<Goal | null>(null);
  const [spendGoal, setSpendGoal] = useState<Goal | null>(null);
  const [finalizeGoalTarget, setFinalizeGoalTarget] = useState<Goal | null>(null);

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

  const getFolderGoalCount = useCallback(
    (folderId: string) => countFolderGoals(goals, goalFolders, folderId),
    [goals, goalFolders],
  );

  const visibleGoals = useMemo(() => {
    return goals
      .filter((g) => {
        if (selectedFolderId === "uncategorized" && g.folderId) return false;
        if (selectedFolderId && selectedFolderId !== "uncategorized") {
          const validFolderIds = getDescendantFolderIds(goalFolders, selectedFolderId);
          if (!g.folderId || !validFolderIds.has(g.folderId)) return false;
        }

        const lifecycle = getGoalLifecycleState(g);
        if (statusFilter === "active" && lifecycle !== "active") return false;
        if (statusFilter === "ready" && lifecycle !== "ready") return false;
        if (statusFilter === "finalized" && lifecycle !== "finalized") return false;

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

  const selectedGoal = useMemo(
    () => goals.find((g) => g.id === selectedId) || null,
    [goals, selectedId],
  );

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

  const openNewGoal = () => {
    setEditingGoal(null);
    setOpenGoalModal(true);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] pb-24 text-foreground">
      <MetasHeader onNewFolder={() => handleOpenNewFolder()} onNewGoal={openNewGoal} />

      <div className="pt-4">
        <MetasSummary goals={goals} transactions={transactions} accounts={accounts} />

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

        <MetasControls
          showFolderTree={showFolderTree}
          statusFilter={statusFilter}
          query={query}
          onToggleFolderTree={() => setShowFolderTree((prev) => !prev)}
          onStatusFilterChange={setStatusFilter}
          onQueryChange={setQuery}
        />
      </div>

      <section className="px-4 sm:px-6 lg:px-0" aria-label="Metas y panel de detalle">
        <MetasSubfolders
          selectedFolderId={selectedFolderId}
          goalFolders={goalFolders}
          getFolderGoalCount={getFolderGoalCount}
          onSelectFolder={setSelectedFolderId}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {showFolderTree && (
            <MetasFolderTreeAside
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
          )}

          <GoalCardsSection
            totalGoalsCount={goals.length}
            visibleGoals={visibleGoals}
            goalFolders={goalFolders}
            transactions={transactions}
            accounts={accounts}
            selectedId={selectedId}
            showFolderTree={showFolderTree}
            onSelectGoal={handleSelectGoal}
            onOpenNewGoal={openNewGoal}
            onQuickSpend={(g) => setSpendGoal(g)}
            onQuickFinalize={(g) => setFinalizeGoalTarget(g)}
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
                key={selectedGoal.id}
                goal={selectedGoal}
                goals={goals}
                accounts={accounts}
                transactions={transactions}
                onClose={() => setSelectedId(null)}
                onEdit={() => setEditingGoal(selectedGoal)}
                onDelete={() => setDeleteGoal(selectedGoal)}
                onTogglePin={() => updateGoal(selectedGoal.id, { pinned: !selectedGoal.pinned })}
                onContribute={(amt, date, acc) => contributeGoal(selectedGoal.id, amt, date, acc)}
                onOpenSpend={() => setSpendGoal(selectedGoal)}
                onOpenFinalize={() => setFinalizeGoalTarget(selectedGoal)}
                onReopen={async () => {
                  await reopenGoal(selectedGoal.id);
                  toast.success("Meta reabierta");
                }}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-border-subtle p-10 text-center flex flex-col items-center justify-center bg-card/40">
                <SlidersHorizontal
                  className="size-8 text-muted-foreground mb-3"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <h4 className="text-base font-semibold text-foreground mb-1">Inspector de Metas</h4>
                <p className="text-xs text-muted-foreground max-w-[260px] leading-relaxed">
                  Selecciona una meta para ver el desglose de hitos, ritmo necesario y realizar
                  aportaciones ágiles de un toque.
                </p>
              </div>
            )}
          </aside>
        </div>
      </section>

      <MetasDialogs
        selectedGoal={selectedGoal}
        goals={goals}
        transactions={transactions}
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
        spendGoal={spendGoal}
        setSpendGoal={setSpendGoal}
        finalizeGoalTarget={finalizeGoalTarget}
        setFinalizeGoalTarget={setFinalizeGoalTarget}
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
        spendFromGoal={spendFromGoal}
        finalizeGoal={finalizeGoal}
        reopenGoal={reopenGoal}
        uploadReceipt={uploadReceipt}
        addGoalFolder={addGoalFolder}
        updateGoalFolder={updateGoalFolder}
        removeGoalFolder={removeGoalFolder}
      />
    </div>
  );
}
