import { useState, useEffect } from "react";
import { motion } from "@/lib/framer";
import { Button } from "@/components/ui/button";
import { CloudUpload, Download, AlertTriangle, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useFinance } from "@/store/finance-store";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { useSyncStore } from "@/store/sync-store";
import { downloadAllFromCloud } from "@/services/cloudSync.service";
import { applyCloudSnapshotToStore } from "@/hooks/mutations/useCloudSyncMutations";

interface Props {
  onUpload: () => void;
  onDownload: () => void;
}

export function DataConflictDialog({ onUpload, onDownload }: Props) {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [loading, setLoading] = useState<"upload" | "download" | null>(null);

  const handleUpload = () => {
    onUpload();
    navigate("/migracion");
  };

  const handleDownload = async () => {
    if (!session?.user?.id || loading) return;
    setLoading("download");
    try {
      const snapshot = await downloadAllFromCloud(session.user.id);
      applyCloudSnapshotToStore(snapshot);
      try {
        // Clear pending local mutations only after a verified full download.
        useSyncStore.getState().clearQueue();
      } catch (e) {
        console.warn("Could not clear sync queue:", e);
      }
      toast.success("Datos de la nube descargados correctamente");
      onDownload();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "";
      console.error("Download error:", e);
      toast.error("Error al descargar datos" + (message ? `: ${message}` : ""));
    } finally {
      setLoading(null);
    }
  };

  const [localStats, setLocalStats] = useState({ txs: 0, items: 0 });
  const [cloudStats, setCloudStats] = useState({ txs: 0, items: 0 });
  const [hasStats, setHasStats] = useState(false);

  // Load counts for summary
  useEffect(() => {
    if (!session?.user?.id) return;
    const loadStats = async () => {
      try {
        const state = useFinance.getState();
        setLocalStats({
          txs: (state.transactions ?? []).length,
          items:
            (state.fixedItems ?? []).length +
            (state.goals ?? []).length +
            (state.debts ?? []).length +
            (state.goalFolders ?? []).length +
            (state.budgets ?? []).length,
        });

        const userId = session.user.id;
        const [txRes, fixedRes, goalsRes, debtsRes, foldersRes, budgetsRes] = await Promise.all([
          supabase.from("transactions").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("fixed_items").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("goals").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("debts").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("goal_folders").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("budgets").select("id", { count: "exact", head: true }).eq("user_id", userId),
        ]);

        setCloudStats({
          txs: txRes.count ?? 0,
          items:
            (fixedRes.count ?? 0) +
            (goalsRes.count ?? 0) +
            (debtsRes.count ?? 0) +
            (foldersRes.count ?? 0) +
            (budgetsRes.count ?? 0),
        });
        setHasStats(true);
      } catch (e) {
        console.error("Error loading stats", e);
      }
    };
    loadStats();
  }, [session?.user?.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-sm w-full rounded-xl bg-card border border-border shadow-2xl p-5 sm:p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <div className="text-center space-y-1.5">
          <div className="mx-auto size-12 rounded-xl bg-warning/15 flex items-center justify-center">
            <AlertTriangle className="size-6 text-warning" strokeWidth={1.75} />
          </div>
          <h2 className="text-base sm:text-lg font-extrabold">Datos en conflicto</h2>
          <p className="text-xs text-muted-foreground">
            Este navegador tiene datos guardados localmente, pero tu cuenta en la nube también tiene datos. 
          </p>
        </div>

        {hasStats && (
          <div className="grid grid-cols-2 gap-2 text-xs border border-border rounded-xl p-3 bg-muted/30">
            <div className="space-y-0.5 text-center">
              <p className="font-bold text-foreground">Local</p>
              <p className="text-muted-foreground text-[11px]">{localStats.txs} movs, {localStats.items} items</p>
            </div>
            <div className="space-y-0.5 text-center border-l border-border">
              <p className="font-bold text-foreground">Nube</p>
              <p className="text-muted-foreground text-[11px]">{cloudStats.txs} movs, {cloudStats.items} items</p>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <Button
            onClick={handleUpload}
            disabled={!!loading}
            className="w-full h-auto min-h-14 py-2.5 px-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold flex items-center gap-3 text-left whitespace-normal"
          >
            {loading === "upload" ? (
              <Loader2 className="size-5 animate-spin shrink-0" />
            ) : (
              <CloudUpload className="size-5 shrink-0" />
            )}
            <div className="text-left min-w-0">
              <p className="text-sm leading-tight">Sobrescribir nube</p>
              <p className="text-micro opacity-80 font-normal mt-0.5">Sube datos locales (migración)</p>
            </div>
          </Button>

          <Button
            onClick={handleDownload}
            disabled={!!loading}
            variant="outline"
            className="w-full h-auto min-h-14 py-2.5 px-3 rounded-xl border-border font-semibold flex items-center gap-3 text-left whitespace-normal"
          >
            {loading === "download" ? (
              <Loader2 className="size-5 animate-spin shrink-0" />
            ) : (
              <Download className="size-5 shrink-0" />
            )}
            <div className="text-left min-w-0">
              <p className="text-sm leading-tight">Usar datos de la nube</p>
              <p className="text-micro text-muted-foreground font-normal mt-0.5">Reemplaza datos locales</p>
            </div>
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
