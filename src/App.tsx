import React, { Suspense, lazy, useEffect, useRef } from "react";
import { queryClient } from "@/lib/queryClient";
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "@/lib/framer";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppShell } from "@/components/app/AppShell";
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { DataConflictDialog } from '@/components/app/DataConflictDialog';
import { UpdateNotification } from '@/components/app/UpdateNotification';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Movimientos = lazy(() => import("./pages/Movimientos"));
const Metas = lazy(() => import("./pages/Metas"));
const Anual = lazy(() => import("./pages/Anual"));
const Ajustes = lazy(() => import("./pages/Ajustes"));
const Deudas = lazy(() => import("./pages/Deudas"));
const Historial = lazy(() => import("./pages/Historial"));
const Presupuestos = lazy(() => import("./pages/Presupuestos"));
const Cuentas = lazy(() => import("./pages/Cuentas"));
const Fijos = lazy(() => import("./pages/Fijos"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const Login = lazy(() => import("./pages/Login"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const MigracionNube = lazy(() => import("./pages/MigracionNube"));

import { AuthProvider, PASSWORD_RECOVERY_STORAGE_KEY, useAuth } from '@/context/AuthContext';
import { isValidRedirectUri } from '@/pages/login/auth-helpers';
import { isSupabaseEnabled, supabase } from '@/lib/supabase';
import { setupSyncListener } from '@/lib/sync-engine';
import { useFinance, useFinanceHydrated } from '@/store/finance-store';
import { useNavigationTransition } from '@/store/ui-navigation-store';
import { useSessionManager } from '@/hooks/useSessionManager';
import { useCloudSyncMutations } from '@/hooks/mutations/useCloudSyncMutations';
import { useRealtimeCloudSync } from '@/hooks/useRealtimeCloudSync';
import { hasRemoteDataForUser } from '@/services/cloudSync.service';
import { handleError } from '@/lib/app-error';
import { migrateReceiptsToEncrypted } from '@/lib/encrypted-storage';
import { encryptedQueryStorage } from '@/lib/query-cache-storage';
import { consumePendingWidgetDeepLink, handleIncomingWidgetUrl } from '@/lib/widgets/deep-links';
import { useQuickTxModal } from '@/store/ui-quick-tx-store';

const persister = createAsyncStoragePersister({
  storage: encryptedQueryStorage,
});

const CLOUD_LINKED_UID_KEY = 'fp_cloud_linked_uid';

function readLinkedCloudUid(): string | null {
  try {
    return localStorage.getItem(CLOUD_LINKED_UID_KEY);
  } catch {
    return null;
  }
}

function writeLinkedCloudUid(uid: string): void {
  try {
    localStorage.setItem(CLOUD_LINKED_UID_KEY, uid);
  } catch {
    // Ignore storage quota errors in restricted contexts.
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const a11yReduced = document.documentElement.classList.contains('a11y-reduce-motion');
    const mediaReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return a11yReduced || mediaReduced;
  });

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const a11yReduced = document.documentElement.classList.contains('a11y-reduce-motion');
      setReduced(a11yReduced || mq.matches);
    };
    mq.addEventListener?.('change', sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      mq.removeEventListener?.('change', sync);
      observer.disconnect();
    };
  }, []);

  return reduced;
}

function DirectionalPageTransition({ children }: { children: React.ReactNode }) {
  const direction = useNavigationTransition((s) => s.direction);
  const reducedMotion = usePrefersReducedMotion();
  const offsetX = reducedMotion || direction === 0 ? 0 : direction * 24;
  const exitX = reducedMotion || direction === 0 ? 0 : direction * -16;

  return (
    <motion.div
      initial={{ opacity: 0, x: offsetX }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: exitX, transition: { duration: reducedMotion ? 0.08 : 0.11, ease: [0.22, 1, 0.36, 1] } }}
      transition={{ duration: reducedMotion ? 0.12 : 0.19, ease: [0.22, 1, 0.36, 1] }}
      style={{ willChange: reducedMotion ? undefined : 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
}

import { PageSkeleton } from '@/components/app/PageSkeleton';

const OAuthConsent = lazy(() => import("./pages/OAuthConsent"));

const APP_ROUTES = [
  "/",
  "/movimientos",
  "/metas",
  "/deudas",
  "/presupuestos",
  "/cuentas",
  "/fijos",
  "/anual",
  "/historial",
  "/ajustes",
  "/migracion",
] as const;

function AnimatedRoutes() {
  const location = useLocation();

  if (location.pathname === "/auth/callback") {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Routes location={location}>
          <Route path="/auth/callback" element={<AuthCallback />} />
        </Routes>
      </Suspense>
    );
  }

  if (location.pathname === "/oauth/consent") {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Routes location={location}>
          <Route path="/oauth/consent" element={<OAuthConsent />} />
        </Routes>
      </Suspense>
    );
  }

  if (location.pathname === "/404" || !(APP_ROUTES as readonly string[]).includes(location.pathname)) {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Routes location={location}>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <AppShell>
      <AnimatePresence mode="popLayout" initial={false}>
        <Suspense fallback={<PageSkeleton />}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<DirectionalPageTransition><Dashboard /></DirectionalPageTransition>} />
            <Route path="/movimientos" element={<DirectionalPageTransition><Movimientos /></DirectionalPageTransition>} />
            <Route path="/metas" element={<DirectionalPageTransition><Metas /></DirectionalPageTransition>} />
            <Route path="/deudas" element={<DirectionalPageTransition><Deudas /></DirectionalPageTransition>} />
            <Route path="/presupuestos" element={<DirectionalPageTransition><Presupuestos /></DirectionalPageTransition>} />
            <Route path="/cuentas" element={<DirectionalPageTransition><Cuentas /></DirectionalPageTransition>} />
            <Route path="/fijos" element={<DirectionalPageTransition><Fijos /></DirectionalPageTransition>} />
            <Route path="/anual" element={<DirectionalPageTransition><Anual /></DirectionalPageTransition>} />
            <Route path="/historial" element={<DirectionalPageTransition><Historial /></DirectionalPageTransition>} />
            <Route path="/ajustes" element={<DirectionalPageTransition><Ajustes /></DirectionalPageTransition>} />
            <Route path="/migracion" element={<DirectionalPageTransition><MigracionNube /></DirectionalPageTransition>} />
          </Routes>
        </Suspense>
      </AnimatePresence>
    </AppShell>
  );
}

interface SessionModalProps {
  icon: React.ReactNode;
  title: string;
  tone?: "default" | "danger";
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
}

function SessionModal({
  icon,
  title,
  tone = "default",
  actionLabel,
  onAction,
  children,
}: SessionModalProps) {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-[100] flex items-center justify-center px-4 backdrop-blur-md ${
        tone === "danger" ? "bg-destructive/80" : "bg-background/90"
      }`}
    >
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-center shadow-lg">
        <div
          className={`mx-auto size-12 rounded-lg border border-border-subtle bg-surface-subtle flex items-center justify-center ${
            tone === "danger" ? "text-destructive" : "text-primary"
          }`}
        >
          {icon}
        </div>
        <h2 className="mt-4 text-lg font-bold text-foreground">{title}</h2>
        <div className="mt-2 space-y-2 text-sm text-muted-foreground">{children}</div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-5 w-full min-h-[48px] rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 active:scale-[0.98] transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function AuthGuard() {
  const { session, loading, mfaRequired, isPasswordRecovery } = useAuth();
  const isStoreHydrated = useFinanceHydrated();
  const { hasLocalData, appSettings, setConflictResolved } = useFinance();
  const cloudSync = useCloudSyncMutations();
  const [resolved, setResolved] = React.useState(appSettings.conflictResolved ?? false);
  const linkedUid = session?.user?.id ? readLinkedCloudUid() : null;
  const isLinkedSameUser = Boolean(session?.user?.id && linkedUid === session.user.id);
  // Synchronous derivation prevents the 1-frame DataConflictDialog warning flash during hydration
  const isConflictResolved = resolved || Boolean(appSettings.conflictResolved) || isLinkedSameUser;

  React.useEffect(() => {
    if ((appSettings.conflictResolved || isLinkedSameUser) && !resolved) {
      setResolved(true);
    }
  }, [appSettings.conflictResolved, isLinkedSameUser, resolved]);
  const [cloudHasData, setCloudHasData] = React.useState<boolean | null>(null);
  const { sessionState, otherDevice, resume, requestTakeover } = useSessionManager();
  useRealtimeCloudSync(session?.user?.id, !mfaRequired);
  const navigate = useNavigate();
  const checkingCloudRef = useRef(false);
  const resolveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset checkingCloudRef when session changes or when mfaRequired is true
  React.useEffect(() => {
    if (!session?.user?.id || mfaRequired || isPasswordRecovery) {
      checkingCloudRef.current = false;
      setCloudHasData(null);
    }
  }, [session?.user?.id, mfaRequired, isPasswordRecovery]);

  // Safety timeout to prevent infinite loading
  React.useEffect(() => {
    if (!isStoreHydrated || mfaRequired || isPasswordRecovery || !session?.user?.id) return;
    if (!isConflictResolved && cloudHasData === null && hasLocalData()) {
      resolveTimeoutRef.current = setTimeout(() => {
        console.warn('[AuthGuard] Cloud data check timed out - keeping conflict protection');
        // Never assume the cloud is empty on slow/offline networks.
        setCloudHasData((prev) => (prev === null ? true : prev));
      }, 8000); // 8 seconds max
    }
    return () => {
      if (resolveTimeoutRef.current) clearTimeout(resolveTimeoutRef.current);
    };
  }, [isStoreHydrated, isConflictResolved, hasLocalData, cloudHasData, mfaRequired, isPasswordRecovery, session?.user?.id]);

  React.useEffect(() => {
    if (!isStoreHydrated || !session?.user?.id || mfaRequired || isPasswordRecovery) return;
    // Skip blocking 7 COUNT requests when this device is already linked & conflict-resolved for this user
    if (isConflictResolved) {
      writeLinkedCloudUid(session.user.id);
      return;
    }
    if (checkingCloudRef.current) return;
    checkingCloudRef.current = true;
    // Check if cloud has data across ALL entity types (includes goal_folders and budgets)
    hasRemoteDataForUser(session.user.id)
      .then(({ hasData, error }) => {
        if (error) {
          console.error('[AuthGuard] Error checking cloud data:', error);
          setCloudHasData(true);
          return;
        }
        setCloudHasData(hasData);
      })
      .catch((err) => {
        console.error('[AuthGuard] Error checking cloud data:', err);
        // If the query fails (e.g. network error), don't falsely assume cloud is empty.
        setCloudHasData(true);
      });
  }, [isStoreHydrated, isConflictResolved, session?.user?.id, mfaRequired, isPasswordRecovery]);

  // Auto-resolve conflict when we know cloud state
  React.useEffect(() => {
    if (!isStoreHydrated || !session?.user?.id || mfaRequired || isPasswordRecovery || cloudHasData === null || isConflictResolved) return;
    if (hasLocalData() && !cloudHasData) {
      // Only local data exists → auto-upload
      setConflictResolved();
      writeLinkedCloudUid(session.user.id);
      setResolved(true);
      if (localStorage.getItem('finance-pal-migration-skipped') !== 'true') {
        navigate('/migracion');
      }
    } else if (!hasLocalData() && cloudHasData) {
      // Only cloud data exists → auto-download
      const downloadCloud = async () => {
        try {
          await cloudSync.downloadFromCloud.mutateAsync();
        } catch (e) {
          handleError(e, 'Auto-download');
        } finally {
          setConflictResolved();
          writeLinkedCloudUid(session.user.id);
          setResolved(true);
        }
      };
      downloadCloud();
    } else if (!hasLocalData() && !cloudHasData) {
      // Neither has data → nothing to resolve
      setConflictResolved();
      writeLinkedCloudUid(session.user.id);
      setResolved(true);
    }
    // Both have data → dialog will show (no action needed)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- cloudSync mutations recreate each render
  }, [isStoreHydrated, session?.user?.id, mfaRequired, isPasswordRecovery, cloudHasData, hasLocalData, isConflictResolved, navigate]);

  useEffect(() => {
    if (!isSupabaseEnabled || !session || mfaRequired || isPasswordRecovery) return;
    try {
      const returnTo = sessionStorage.getItem('fp_oauth_return_to');
      if (returnTo && returnTo.startsWith('/oauth/consent')) {
        sessionStorage.removeItem('fp_oauth_return_to');
        const current = `${window.location.pathname}${window.location.search}`;
        if (current !== returnTo) {
          navigate(returnTo, { replace: true });
        }
      }
    } catch {
      // Ignore storage errors in private contexts.
    }
  }, [session, mfaRequired, isPasswordRecovery, navigate]);

  const isReadyForWidgetDeepLink =
    !isSupabaseEnabled || (!loading && Boolean(session) && !mfaRequired && !isPasswordRecovery);

  useEffect(() => {
    if (!isReadyForWidgetDeepLink) return;
    const applyTarget = (target: { to: string; quickTx?: 'expense' | 'income' | 'transfer' }) => {
      navigate(target.to);
      if (target.quickTx) {
        useQuickTxModal.getState().openQuickTx(target.quickTx);
      }
    };
    const pending = consumePendingWidgetDeepLink();
    if (pending) {
      applyTarget(pending);
    }
    const handleWidgetRoute = (evt: Event) => {
      const detail = (evt as CustomEvent<{ to: string; quickTx?: 'expense' | 'income' | 'transfer' }>).detail;
      const target = consumePendingWidgetDeepLink() ?? detail;
      if (!target?.to) return;
      applyTarget(target);
    };
    window.addEventListener('fp:widget-deeplink', handleWidgetRoute);
    return () => window.removeEventListener('fp:widget-deeplink', handleWidgetRoute);
  }, [isReadyForWidgetDeepLink, navigate]);

  if (isSupabaseEnabled) {
    if (loading) {
      return session ? (
        <AppShell>
          <PageSkeleton />
        </AppShell>
      ) : (
        <PageSkeleton />
      );
    }
    if (session && !isStoreHydrated) {
      return (
        <AppShell>
          <PageSkeleton />
        </AppShell>
      );
    }
    if (!session || mfaRequired || isPasswordRecovery) {
      if (typeof window !== 'undefined' && window.location.pathname === '/oauth/consent') {
        try {
          sessionStorage.setItem(
            'fp_oauth_return_to',
            `${window.location.pathname}${window.location.search}`,
          );
        } catch {
          // Ignore storage errors in private contexts.
        }
      }
      return (
        <Suspense fallback={<PageSkeleton />}>
          <Login />
        </Suspense>
      );
    }
    // Show conflict dialog ONLY when store is hydrated, unresolved, and BOTH local and cloud have data
    if (isStoreHydrated && !isConflictResolved && hasLocalData() && cloudHasData === true) {
      return (
        <DataConflictDialog
          onUpload={() => {
            setConflictResolved();
            writeLinkedCloudUid(session.user.id);
            setResolved(true);
            navigate('/migracion');
          }}
          onDownload={() => {
            // Snapshot already applied from cloud; never wipe it here.
            setConflictResolved();
            writeLinkedCloudUid(session.user.id);
            setResolved(true);
          }}
        />
      );
    }
    // While checking cloud data for an unlinked device, keep skeleton inside AppShell frame
    if (!isConflictResolved && cloudHasData === null && hasLocalData()) {
      return (
        <AppShell>
          <PageSkeleton />
        </AppShell>
      );
    }
  }

  return (
    <>
      {sessionState === 'paused' && (
        <SessionModal
          title="Sesión Terminada"
          actionLabel="Volver a entrar aquí"
          onAction={resume}
          icon={
            <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m0 0v2m0-2h2m-2 0H10m9.364-7.364A9 9 0 1112 3a9 9 0 017.364 4.636z" />
            </svg>
          }
        >
          <p>
            Tu cuenta está siendo usada en otro dispositivo. Se guardaron tus datos y esta sesión se ha cerrado.
          </p>
        </SessionModal>
      )}

      {sessionState === 'pendingTakeover' && (
        <SessionModal
          title="Sesión Activa"
          actionLabel="Sí, iniciar sesión aquí"
          onAction={requestTakeover}
          icon={
            <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        >
          <p>
            Tienes una sesión activa en <strong className="text-foreground">{otherDevice?.name}</strong>. ¿Deseas iniciar sesión aquí y cerrar la otra?
          </p>
        </SessionModal>
      )}

      {sessionState === 'takingOver' && (
        <SessionModal
          title="Sincronizando..."
          icon={
            <svg className="size-6 motion-safe:animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
          }
        >
          <p>Esperando a que el otro dispositivo guarde sus cambios para no perder información...</p>
        </SessionModal>
      )}

      {sessionState === 'syncingAndClosing' && (
        <SessionModal
          title="¡Aviso Importante!"
          tone="danger"
          icon={
            <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          }
        >
          <p>
            Se ha iniciado sesión en otro dispositivo. Estamos subiendo tus últimos cambios a la nube para evitar perder información.
          </p>
          <p className="font-semibold text-primary">Por favor, no cierres esta ventana.</p>
        </SessionModal>
      )}

      <AnimatedRoutes />
    </>
  );
}

function extractParamFromUrl(url: string, param: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.searchParams.get(param);
  } catch {
    const queryStart = url.indexOf('?');
    if (queryStart !== -1) {
      return new URLSearchParams(url.substring(queryStart)).get(param);
    }
    return null;
  }
}

function isAllowedAuthCallbackUrl(url: string): boolean {
  return isValidRedirectUri(url);
}

function containsImplicitTokens(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hash = parsed.hash.replace(/^#/, '');
    return (
      parsed.searchParams.has('access_token') ||
      parsed.searchParams.has('refresh_token') ||
      new URLSearchParams(hash).has('access_token') ||
      new URLSearchParams(hash).has('refresh_token')
    );
  } catch {
    return true;
  }
}

const App = () => {
  useEffect(() => {
    if (isSupabaseEnabled) {
      setupSyncListener();
    }
    // Migrate any unencrypted receipts in IndexedDB to encrypted storage
    migrateReceiptsToEncrypted().catch((e) => console.warn('Receipt migration failed:', e));
  }, []);

  // Handle OAuth deep links on native (Android)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let handle: { remove: () => Promise<void> } | undefined;
    CapApp.getLaunchUrl()
      .then((launch) => {
        if (launch?.url) handleIncomingWidgetUrl(launch.url);
      })
      .catch(() => {
        // Ignore unavailable launch URL.
      });

    CapApp.addListener('appUrlOpen', async (event) => {
      const url = event.url;
      if (handleIncomingWidgetUrl(url)) {
        return;
      }
      if (!isAllowedAuthCallbackUrl(url) || containsImplicitTokens(url)) {
        if (containsImplicitTokens(url)) {
          console.error('[Auth] Rejected implicit OAuth callback with tokens');
        }
        return;
      }

      // PKCE flow only: exchange the authorization code.
      const code = extractParamFromUrl(url, 'code');
      const isRecovery = extractParamFromUrl(url, 'type') === 'recovery';
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          console.error('[Auth] PKCE exchange error:', error.message);
        } else if (isRecovery) {
          try {
            sessionStorage.setItem(PASSWORD_RECOVERY_STORAGE_KEY, '1');
          } catch {
            // Ignore storage access errors.
          }
        }
      }
    }).then(h => { handle = h; });

    return () => { handle?.remove(); };
  }, []);

  return (
    <ErrorBoundary>
      <PersistQueryClientProvider client={queryClient} persistOptions={{ persister }}>
        <TooltipProvider>
          <AuthProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <AuthGuard />
              {/* Update notification - non-intrusive, checks GitHub releases on Android */}
              <UpdateNotification />
            </BrowserRouter>
          </AuthProvider>
        </TooltipProvider>
      </PersistQueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
