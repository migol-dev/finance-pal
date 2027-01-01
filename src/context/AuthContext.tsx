import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { supabase, isSupabaseEnabled } from '@/lib/supabase';
import { toast } from 'sonner';
import { ErrorCodes, logger } from '@/lib/app-error';
import { audit, clearAuditLogs } from '@/lib/audit-logger';
import { useFinance } from '@/store/finance-store';
import { useSyncStore } from '@/store/sync-store';
import { purgeAllEncryptedStorage } from '@/lib/encrypted-storage';
import { DEFAULT_ACCESSIBILITY_SETTINGS, DEFAULT_NOTIFICATION_PREFS } from '@/lib/finance';
import { queryClient } from '@/lib/queryClient';

export const PASSWORD_RECOVERY_STORAGE_KEY = 'fp_password_recovery';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  loading: boolean;
  mfaRequired: boolean;
  isPasswordRecovery: boolean;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  checkMfaStatus: () => Promise<boolean>;
  markPasswordRecovery: () => void;
  clearPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  loading: true,
  mfaRequired: false,
  isPasswordRecovery: false,
  signOut: async () => {},
  refreshSession: async () => {},
  checkMfaStatus: async () => false,
  markPasswordRecovery: () => {},
  clearPasswordRecovery: () => {},
});

const TERMINAL_REFRESH_ERROR_RE =
  /invalid_grant|refresh_token_not_found|refresh_token_already_used|session_not_found|invalid_refresh_token/i;

function isTerminalRefreshError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'object') {
    const record = error as {
      status?: unknown;
      statusCode?: unknown;
      code?: unknown;
      message?: unknown;
    };
    const status =
      typeof record.status === 'number'
        ? record.status
        : typeof record.statusCode === 'number'
          ? record.statusCode
          : undefined;
    const text = [
      typeof record.code === 'string' ? record.code : '',
      typeof record.message === 'string' ? record.message : '',
    ].join(' ');
    if (TERMINAL_REFRESH_ERROR_RE.test(text)) return true;
    if (status !== undefined) {
      return status >= 400 && status < 500 && status !== 408 && status !== 429;
    }
    return false;
  }
  return typeof error === 'string' && TERMINAL_REFRESH_ERROR_RE.test(error);
}

// Session timeout: 30 minutes of inactivity
const INACTIVITY_TIMEOUT = 30 * 60 * 1000;
// Token refresh: 5 minutes before expiry
const REFRESH_THRESHOLD = 5 * 60 * 1000;

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(PASSWORD_RECOVERY_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const markPasswordRecovery = useCallback(() => {
    try {
      sessionStorage.setItem(PASSWORD_RECOVERY_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access errors.
    }
    setIsPasswordRecovery(true);
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    try {
      sessionStorage.removeItem(PASSWORD_RECOVERY_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
    setIsPasswordRecovery(false);
  }, []);
  
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshRetryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshOnlineHandler = useRef<(() => void) | null>(null);
  const isRefreshing = useRef(false);
  const isPurging = useRef(false);
  const sessionRef = useRef<Session | null>(null);

  const clearRefreshRetry = useCallback(() => {
    if (refreshRetryTimer.current) {
      clearTimeout(refreshRetryTimer.current);
      refreshRetryTimer.current = null;
    }
    if (refreshOnlineHandler.current && typeof window !== 'undefined') {
      window.removeEventListener('online', refreshOnlineHandler.current);
      refreshOnlineHandler.current = null;
    }
  }, []);
  
  // Use refs for callbacks to avoid circular dependencies
  const signOutRef = useRef<() => Promise<void>>();
  const refreshSessionRef = useRef<() => Promise<void>>();
  const resetInactivityTimerRef = useRef<() => void>();
  const scheduleTokenRefreshRef = useRef<(targetSession?: Session | null) => void>();

  const purgeLocalUserSession = useCallback(async (userId?: string) => {
    if (isPurging.current) return;
    isPurging.current = true;
    try {
      // SEC-015 / SEC-M01-03: reset every user-scoped slice in memory first.
      useFinance.setState({
        fixedItems: [],
        transactions: [],
        goals: [],
        debts: [],
        goalFolders: [],
        budgets: [],
        changeLog: [],
        accounts: [],
        profile: { name: '', currency: 'MXN' },
        theme: 'system',
        appSettings: {
          accentColor: 'emerald',
          compactMode: false,
          glassEffect: true,
          conflictResolved: false,
          notifications: DEFAULT_NOTIFICATION_PREFS,
          accessibility: DEFAULT_ACCESSIBILITY_SETTINGS,
          customCategories: [],
        },
      });
      useSyncStore.getState().clearQueue();

      // SEC-015 / F4-D: no encrypted payload, receipt, salt or pepper survives logout.
      await purgeAllEncryptedStorage(userId);
      await clearAuditLogs();

      try {
        localStorage.removeItem('finance-pal-client-id');
        localStorage.removeItem('finance-pal-device-id');
        localStorage.removeItem('fp-theme-pref');
        localStorage.removeItem('fp_cloud_linked_uid');
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key?.startsWith('sb-')) {
            localStorage.removeItem(key);
          }
        }
      } catch {
        // Ignore storage access errors during logout.
      }

      try {
        sessionStorage.clear();
      } catch {
        // Ignore storage access errors during logout.
      }

      queryClient.clear();
      sessionRef.current = null;
      setSession(null);
      setUser(null);
      setMfaRequired(false);
      setIsPasswordRecovery(false);
    } finally {
      isPurging.current = false;
    }
  }, []);

  const checkMfaStatus = useCallback(async (): Promise<boolean> => {
    if (!isSupabaseEnabled) return false;
    try {
      const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error) throw error;
      if (data) {
        const needsMfa = data.currentLevel === 'aal1' && data.nextLevel === 'aal2';
        setMfaRequired(needsMfa);
        return needsMfa;
      }
    } catch (e) {
      console.warn('[AuthContext] Failed to get MFA assurance level:', e);
    }
    setMfaRequired(false);
    return false;
  }, []);

  const signOut = useCallback(async () => {
    const userId = sessionRef.current?.user?.id ?? session?.user?.id;
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    clearRefreshRetry();

    // LOG-M01-04 / SEC-015: skip writing a local audit.logout entry right before
    // clearAuditLogs() wipes the entire local audit store on device sign-out.
    if (isSupabaseEnabled) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        logger.error('Sign out failed', ErrorCodes.AUTH_SIGNOUT_FAILED, { error: e });
      }
    }

    await purgeLocalUserSession(userId);
  }, [session, clearRefreshRetry, purgeLocalUserSession]);

  // Set refs after defining functions
  signOutRef.current = signOut;

  const refreshSession = useCallback(async () => {
    if (isRefreshing.current || !isSupabaseEnabled) return;

    isRefreshing.current = true;
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error) throw error;
      if (data.session) {
        clearRefreshRetry();
        await checkMfaStatus();
        sessionRef.current = data.session;
        setSession(data.session);
        setUser(data.session.user);
        scheduleTokenRefreshRef.current?.(data.session);
      }
    } catch (e) {
      if (isTerminalRefreshError(e)) {
        clearRefreshRetry();
        logger.error('Token refresh failed', ErrorCodes.AUTH_TOKEN_REFRESH_FAILED, { error: e });
        // Only explicit auth failures invalidate the session and purge local data.
        await signOutRef.current?.();
      } else {
        // Offline/5xx/timeout: preserve session, local data and pending sync queue.
        logger.warn('Token refresh failed temporarily; session preserved', { error: e });
        if (!refreshRetryTimer.current) {
          refreshRetryTimer.current = setTimeout(() => {
            refreshRetryTimer.current = null;
            void refreshSessionRef.current?.();
          }, 30_000);
        }
        if (!refreshOnlineHandler.current && typeof window !== 'undefined') {
          const onlineHandler = () => {
            clearRefreshRetry();
            void refreshSessionRef.current?.();
          };
          refreshOnlineHandler.current = onlineHandler;
          window.addEventListener('online', onlineHandler);
        }
      }
    } finally {
      isRefreshing.current = false;
    }
  }, [checkMfaStatus, clearRefreshRetry]);

  refreshSessionRef.current = refreshSession;

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    // On native mobile apps (Android/iOS), device-level biometric/PIN lock protects the app;
    // firing a 30-min inactivity logout when a widget wakes the shared process wipes local
    // state and causes false cloud migration prompts.
    if (Capacitor.isNativePlatform()) return;
    inactivityTimer.current = setTimeout(() => {
      if (sessionRef.current && isSupabaseEnabled) {
        signOutRef.current?.();
        toast.warning('Sesión cerrada por inactividad', {
          description: 'Tu sesión ha expirado por 30 minutos de inactividad',
        });
      }
    }, INACTIVITY_TIMEOUT);
  }, []);

  resetInactivityTimerRef.current = resetInactivityTimer;

  const scheduleTokenRefresh = useCallback((targetSession?: Session | null) => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    const active = targetSession !== undefined ? targetSession : sessionRef.current;
    if (!active?.expires_at) return;
    
    const expiresAt = active.expires_at * 1000; // Convert to ms
    const now = Date.now();
    const timeUntilExpiry = expiresAt - now;
    const refreshIn = Math.max(0, timeUntilExpiry - REFRESH_THRESHOLD);
    
    if (refreshIn > 0 && refreshIn < 24 * 60 * 60 * 1000) { // Only if expires within 24h
      refreshTimer.current = setTimeout(async () => {
        if (!isRefreshing.current && isSupabaseEnabled) {
          await refreshSessionRef.current?.();
        }
      }, refreshIn);
    }
  }, []);

  scheduleTokenRefreshRef.current = scheduleTokenRefresh;

  useEffect(() => {
    if (!isSupabaseEnabled) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      sessionRef.current = session;
      if (session) {
        await checkMfaStatus();
        resetInactivityTimerRef.current?.();
        scheduleTokenRefreshRef.current?.(session);
      } else {
        setMfaRequired(false);
      }
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    }).catch((e) => {
      logger.error('Failed to get session', ErrorCodes.AUTH_SESSION_EXPIRED, { error: e });
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      let storedRecovery = false;
      try {
        storedRecovery = sessionStorage.getItem(PASSWORD_RECOVERY_STORAGE_KEY) === '1';
      } catch {
        // Ignore storage access errors.
      }
      const isRecoveryEvent = event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && storedRecovery);
      const isNewSession = event === 'SIGNED_IN' && session && !storedRecovery;
      const isSignOut = event === 'SIGNED_OUT';

      if (isRecoveryEvent) {
        try {
          sessionStorage.setItem(PASSWORD_RECOVERY_STORAGE_KEY, '1');
        } catch {
          // Ignore storage access errors.
        }
        sessionRef.current = session;
        setIsPasswordRecovery(true);
        setSession(session);
        setUser(session?.user ?? null);
      } else if (isNewSession) {
        // Evaluate MFA requirement BEFORE publishing session into state so AuthGuard
        // and useSessionManager never see an AAL1 session with mfaRequired === false.
        const needsMfa = await checkMfaStatus();
        sessionRef.current = session;
        setSession(session);
        setUser(session?.user ?? null);
        resetInactivityTimerRef.current?.();
        scheduleTokenRefreshRef.current?.(session);
        
        // Audit log: user login only if 2FA is not pending and session is aal1
        // (aal2 logins are audited via Login.tsx handleMfaSubmit with audit.mfaVerified + audit.login)
        if (session?.user?.id && !needsMfa) {
          const aal = (session.user.app_metadata?.aal as string) || 'aal1';
          if (aal === 'aal1') {
            audit.login(session.user.id, { provider: session.user.app_metadata?.provider ?? 'email', aal: 'aal1' });
          }
        }
      } else if (isSignOut) {
        const previousUserId = sessionRef.current?.user?.id;
        if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
        if (refreshTimer.current) clearTimeout(refreshTimer.current);
        clearRefreshRetry();
        await purgeLocalUserSession(previousUserId);
      } else {
        sessionRef.current = session;
        setSession(session);
        setUser(session?.user ?? null);
      }
    });

    // Track user activity (lightweight throttle via timer reset check)
    const activityEvents = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    const handleActivity = () => resetInactivityTimerRef.current?.();
    
    activityEvents.forEach(event => {
      window.addEventListener(event, handleActivity, { passive: true });
    });

    return () => {
      subscription.unsubscribe();
      if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      clearRefreshRetry();
      activityEvents.forEach(event => {
        window.removeEventListener(event, handleActivity);
      });
    };
  }, [checkMfaStatus, clearRefreshRetry, purgeLocalUserSession]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        loading,
        mfaRequired,
        isPasswordRecovery,
        signOut,
        refreshSession,
        checkMfaStatus,
        markPasswordRecovery,
        clearPasswordRecovery,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
