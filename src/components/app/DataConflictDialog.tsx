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
import { Account } from "@/lib/finance";

interface Props {
  onUpload: () => void;
  onDownload: () => void;
}

export function DataConflictDialog({ onUpload, onDownload }: Props) {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [loading, setLoading] = useState<"upload" | "download" | null>(null);
  const set = useFinance.setState;

  const handleUpload = () => {
    onUpload();
    navigate("/migracion");
  };

  const handleDownload = async () => {
    if (!session?.user?.id) return;
    setLoading("download");
    
    // Safety timeout - force resolve after 15 seconds
    const timeoutId = setTimeout(() => {
      console.warn('[DataConflictDialog] Download timeout - forcing resolve');
      setLoading(null);
      onDownload();
    }, 15000);

    try {
      const userId = session.user.id;

      try {
        // Clear any pending local mutations so they don't overwrite cloud data
        useSyncStore.getState().clearQueue();
      } catch (e) {
        console.warn('Could not clear sync queue:', e);
      }
      const [accountsRes, txRes, fixedRes, goalsRes, debtsRes, foldersRes] = await Promise.all([
        supabase.from("accounts").select("*").eq("user_id", userId),
        supabase.from("transactions").select("*").eq("user_id", userId).order("date", { ascending: false }),
        supabase.from("fixed_items").select("*").eq("user_id", userId),
        supabase.from("goals").select("*").eq("user_id", userId),
        supabase.from("debts").select("*, payments:debt_payments(*)").eq("user_id", userId),
        supabase.from("goal_folders").select("*").eq("user_id", userId).order('"order"', { ascending: true }),
      ]);

      if (accountsRes.error) throw accountsRes.error;
      if (txRes.error) throw txRes.error;
      if (fixedRes.error) throw fixedRes.error;
      if (goalsRes.error) throw goalsRes.error;
      if (debtsRes.error) throw debtsRes.error;
      if (foldersRes.error) throw foldersRes.error;

      const mapAccount = (r: any): Account => ({
        id: r.id, name: r.name, type: r.type,
        initialBalance: Number(r.initial_balance ?? 0),
        currency: r.currency, denominations: r.denominations ?? [],
        clabe: r.clabe, bank: r.bank, holderName: r.holder_name,
      });

      const mapTx = (r: any) => ({
        id: r.id, type: r.type, category: r.category, concept: r.concept,
        amount: Number(r.amount), date: r.date, note: r.note ?? undefined,
        icon: r.icon ?? undefined, paymentMethod: r.payment_method ?? undefined, fixedId: r.fixed_id ?? undefined,
        accountId: r.account_id ?? undefined, transferToAccountId: r.transfer_to_account_id ?? undefined,
        externalPayee: r.external_payee ?? undefined, receipt: r.receipt ?? undefined,
      });

      const mapFixed = (r: any) => ({
        id: r.id, type: r.type, category: r.category, concept: r.concept,
        amount: Number(r.amount),
        frequency: (r.frequency === "annual" ? "yearly" : r.frequency),
        active: r.active,
        note: r.note ?? undefined, startDate: r.start_date, endDate: r.end_date,
        priority: r.priority, payDay: r.pay_day ?? undefined, payWeekDay: r.pay_week_day ?? undefined,
        icon: r.icon ?? undefined, paymentMethod: r.payment_method ?? undefined, accountId: r.account_id ?? undefined,
      });

      const mapGoal = (r: any) => ({
        id: r.id, name: r.name, description: r.description ?? undefined,
        target: Number(r.target), saved: Number(r.saved ?? 0),
        emoji: r.emoji, color: r.color, deadline: r.deadline ?? undefined,
        icon: r.icon ?? undefined, purchaseUrl: r.purchase_url ?? undefined,
        contributions: r.contributions ?? [], pinned: r.pinned ?? undefined,
        folderId: r.folder_id ?? undefined, createdAt: r.created_at,
      });

      const mapFolder = (r: any) => ({
        id: r.id, name: r.name, color: r.color, icon: r.icon,
        parentId: r.parent_id, order: r.order ?? 0, createdAt: r.created_at,
      });

      const mapDebt = (r: any) => ({
        id: r.id, person: r.person, concept: r.concept, amount: Number(r.amount),
        date: r.date, dueDate: r.due_date, note: r.note, icon: r.icon,
        accountId: r.account_id,
        payments: (r.payments ?? []).map((p: any) => ({
          id: p.id, amount: Number(p.amount), date: p.date, note: p.note,
          paymentMethod: p.payment_method, accountId: p.account_id,
        })),
      });

      // Ensure default accounts exist if cloud has none
      let accounts: Account[] = (accountsRes.data ?? []).map(mapAccount);
      if (accounts.length === 0) {
        const generateSecureId = () => crypto.randomUUID();
        accounts = [
          { id: generateSecureId(), name: "Efectivo", type: "cash", initialBalance: 0, denominations: [] },
          { id: generateSecureId(), name: "Cuenta 1", type: "bank", initialBalance: 0 },
        ];
        // Create in Supabase
        if (session?.user?.id) {
          await supabase.from('accounts').insert(accounts.map(a => ({
            id: a.id,
            name: a.name,
            type: a.type,
            initial_balance: a.initialBalance,
            currency: 'MXN',
            user_id: session.user.id
          })));
        }
      }

      set({
        accounts,
        transactions: (txRes.data ?? []).map(mapTx),
        fixedItems: (fixedRes.data ?? []).map(mapFixed),
        goals: (goalsRes.data ?? []).map(mapGoal),
        goalFolders: (foldersRes.data ?? []).map(mapFolder),
        debts: (debtsRes.data ?? []).map(mapDebt),
      });

      toast.success("Datos de la nube descargados correctamente");
    } catch (e: any) {
      console.error("Download error:", e);
      toast.error("Error al descargar datos: " + (e?.message ?? ""));
    } finally {
      clearTimeout(timeoutId);
      setLoading(null);
      onDownload();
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
          txs: state.transactions.length,
          items: state.fixedItems.length + state.goals.length + state.debts.length
        });
        
        const userId = session.user.id;
        const [txRes, fixedRes, goalsRes, debtsRes] = await Promise.all([
          supabase.from("transactions").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("fixed_items").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("goals").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("debts").select("id", { count: "exact", head: true }).eq("user_id", userId),
        ]);
        
        setCloudStats({
          txs: txRes.count ?? 0,
          items: (fixedRes.count ?? 0) + (goalsRes.count ?? 0) + (debtsRes.count ?? 0)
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
        className="max-w-sm w-full rounded-3xl bg-card border border-border shadow-2xl p-5 sm:p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <div className="text-center space-y-1.5">
          <div className="mx-auto size-12 sm:size-14 rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
            <AlertTriangle className="size-6 sm:size-7 text-amber-600 dark:text-amber-500" />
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
            className="w-full h-auto min-h-14 py-2.5 px-3 rounded-2xl gradient-primary text-primary-foreground border-0 shadow-glow font-bold flex items-center gap-3 text-left whitespace-normal"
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
            className="w-full h-auto min-h-14 py-2.5 px-3 rounded-2xl border-border font-bold flex items-center gap-3 text-left whitespace-normal"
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
          
          <Button
            onClick={() => {
              // Intelligent Merge: upload without clearing cloud data (merge)
              handleUpload();
            }}
            disabled={!!loading}
            variant="outline"
            className="w-full h-auto min-h-14 py-2.5 px-3 rounded-2xl border border-primary/30 bg-primary/5 text-primary font-bold flex items-center gap-3 text-left whitespace-normal"
          >
            <CloudUpload className="size-5 shrink-0" />
            <div className="text-left min-w-0">
              <p className="text-sm leading-tight">Fusionar datos</p>
              <p className="text-micro opacity-80 font-normal mt-0.5">Sincroniza y combina todo</p>
            </div>
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
