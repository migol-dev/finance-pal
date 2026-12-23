import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase, isSupabaseEnabled } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { processSyncQueue } from '@/lib/sync-engine';
import { Capacitor } from '@capacitor/core';
import { scheduleLocalNotification } from '@/lib/notifications';
import { useFinance } from '@/store/finance-store';
import { isValidUUID } from "@/lib/sanitizers";

const DEVICE_ID_KEY = 'finance-pal-device-id';
const POLL_INTERVAL = 30000;
const STALE_TIMEOUT_MS = 90000;

export interface TakeoverRequestPayload {
  targetDeviceId: string;
  requesterId: string;
  claimedSessionId: string;
}

export interface TakeoverReadyPayload {
  sourceDeviceId: string;
  requesterId: string;
}

export interface NewLoginPayload {
  sourceDeviceId: string;
  deviceName: string;
}

type RealtimeChannelHandle = ReturnType<typeof supabase.channel>;

function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id || !isValidUUID(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function getDeviceName(): string {
  const platform = Capacitor.isNativePlatform() ? 'Nativa' : 'Web';
  const ua = navigator.userAgent;
  let browser = 'Desconocido';
  if (/android/i.test(ua)) browser = 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) browser = 'iOS';
  if (/chrome/i.test(ua)) browser = 'Chrome';
  if (/edge/i.test(ua)) browser = 'Edge';
  if (/firefox/i.test(ua)) browser = 'Firefox';
  if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
  
  return `${browser} (${platform})`;
}

export type SessionState = 
  | 'active'
  | 'pendingTakeover' // Asking user if they want to takeover another device
  | 'takingOver'      // Waiting for the other device to sync
  | 'syncingAndClosing' // Old device is syncing before closing
  | 'paused';         // Session terminated / paused

export function useSessionManager() {
  const { session, loading, mfaRequired } = useAuth();
  const [sessionState, setSessionState] = useState<SessionState>('active');
  const [otherDevice, setOtherDevice] = useState<{ id: string, name: string } | null>(null);
  const deviceId = getDeviceId();
  const sessionIdRef = useRef<string | null>(null);
  const channelRef = useRef<RealtimeChannelHandle | null>(null);
  const takeoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionStateRef = useRef<SessionState>('active');
  const otherDeviceRef = useRef<{ id: string; name: string } | null>(null);
  const hasAnnouncedRef = useRef(false);

  sessionStateRef.current = sessionState;
  otherDeviceRef.current = otherDevice;

  const resume = useCallback(() => {
    setSessionState('active');
    window.location.reload();
  }, []);

  const requestTakeover = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId || mfaRequired) return;
    if (!channelRef.current || !otherDevice) return;
    if (!isValidUUID(deviceId) || !isValidUUID(otherDevice.id)) return;

    try {
      const mfaApi = supabase.auth?.mfa;
      if (typeof mfaApi?.getAuthenticatorAssuranceLevel === "function") {
        const { data, error } = await mfaApi.getAuthenticatorAssuranceLevel();
        if (error) return;
        if (data?.nextLevel === "aal2" && data?.currentLevel !== "aal2") {
          return;
        }
      }

      const { data: inserted, error: insertError } = await supabase
        .from('user_sessions')
        .insert({
          user_id: userId,
          device_id: deviceId,
          device_name: getDeviceName(),
          last_seen_at: new Date().toISOString(),
        })
        .select('id')
        .maybeSingle();

      const claimedSessionId =
        !insertError && inserted && typeof inserted.id === "string" ? inserted.id : null;
      if (!claimedSessionId || !isValidUUID(claimedSessionId)) return;

      sessionIdRef.current = claimedSessionId;
      setSessionState('takingOver');

      // Broadcast takeover request
      channelRef.current.send({
        type: 'broadcast',
        event: 'takeover_request',
        payload: {
          targetDeviceId: otherDevice.id,
          requesterId: deviceId,
          claimedSessionId,
        },
      });

      // Timeout: if other device doesn't respond in 15 seconds, force takeover
      takeoverTimeoutRef.current = setTimeout(async () => {
        console.warn('[SessionManager] Takeover timeout reached, forcing start.');
        try {
          await supabase
            .from('user_sessions')
            .delete()
            .eq('user_id', userId)
            .eq('device_id', otherDevice.id);
        } catch (e) {
          console.error('Failed to force delete old session:', e);
        }
        setSessionState('active');
        window.location.reload(); // Reload to start fresh
      }, 15000);
    } catch {
      return;
    }
  }, [otherDevice, deviceId, session?.user?.id, mfaRequired]);

  useEffect(() => {
    if (!isSupabaseEnabled || loading || !session?.user?.id || mfaRequired) return;
    if (!isValidUUID(deviceId)) return;

    const userId = session.user.id;
    const deviceName = getDeviceName();
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    hasAnnouncedRef.current = false;

    // Realtime subscription (lives across sessionState transitions to avoid breaking takeover)
    const channel = supabase.channel(`user_sessions:${userId}`);
    channelRef.current = channel;

    channel
      .on<TakeoverRequestPayload>('broadcast', { event: 'takeover_request' }, async (message) => {
        const payload = message?.payload;
        if (!payload) return;
        const { targetDeviceId, requesterId, claimedSessionId } = payload;

        if (targetDeviceId !== deviceId) return;
        if (requesterId === deviceId) return;
        if (!isValidUUID(deviceId) || !isValidUUID(requesterId) || !isValidUUID(claimedSessionId)) {
          return;
        }

        try {
          const { data: verifiedRow, error: verifyError } = await supabase
            .from('user_sessions')
            .select('id, created_at')
            .eq('id', claimedSessionId)
            .eq('user_id', userId)
            .eq('device_id', requesterId)
            .maybeSingle();

          if (verifyError || !verifiedRow) {
            return;
          }
          // SEC-M01-05: reject stale claimed session rows (> 2 minutes old).
          if (typeof verifiedRow.created_at === 'string') {
            const ageMs = Date.now() - Date.parse(verifiedRow.created_at);
            if (!Number.isFinite(ageMs) || ageMs > 120_000) {
              return;
            }
          }
        } catch {
          return;
        }

        // This device was asked to yield
        setSessionState('syncingAndClosing');
        try {
          await processSyncQueue();
        } catch (e) {
          console.error('[SessionManager] Error during closing sync:', e);
        } finally {
          // Signal ready
          channel.send({
            type: 'broadcast',
            event: 'takeover_ready',
            payload: { sourceDeviceId: deviceId, requesterId } satisfies TakeoverReadyPayload,
          });
          // Delete our session
          if (sessionIdRef.current && isValidUUID(sessionIdRef.current)) {
            await supabase
              .from('user_sessions')
              .delete()
              .eq('id', sessionIdRef.current)
              .eq('user_id', userId);
          }
          setSessionState('paused');
        }
      })
      .on<TakeoverReadyPayload>('broadcast', { event: 'takeover_ready' }, (message) => {
        const payload = message?.payload;
        if (!payload) return;
        // SEC-M01-05: accept takeover_ready only while actively takingOver from the expected device.
        if (sessionStateRef.current !== 'takingOver') return;
        if (payload.requesterId !== deviceId) return;
        if (otherDeviceRef.current && payload.sourceDeviceId !== otherDeviceRef.current.id) return;
        if (!isValidUUID(payload.requesterId) || !isValidUUID(payload.sourceDeviceId)) return;

        // The other device finished syncing
        if (takeoverTimeoutRef.current) clearTimeout(takeoverTimeoutRef.current);
        setSessionState('active');
        window.location.reload(); // Reload to load fresh synced data
      })
      .on<NewLoginPayload>('broadcast', { event: 'new_login' }, async (message) => {
        const payload = message?.payload;
        if (!payload) return;
        if (!isValidUUID(payload.sourceDeviceId)) return;
        if (payload.sourceDeviceId === deviceId) return;

        // Inform the user someone just logged in (if notifications are already permitted & enabled)
        try {
          const prefs = useFinance.getState()?.appSettings?.notifications;
          if (prefs && !prefs.enabled) return;
          const safeDeviceName =
            typeof payload.deviceName === "string" && payload.deviceName.trim().length > 0
              ? payload.deviceName
              : "Dispositivo desconocido";
          await scheduleLocalNotification({
            id: `new_login_${payload.sourceDeviceId}`,
            type: 'new_login',
            entityId: payload.sourceDeviceId,
            title: 'Nuevo inicio de sesión detectado',
            body: `Se ha iniciado sesión desde ${safeDeviceName}.`,
            scheduledAt: new Date(Date.now() + 1000)
          }, prefs);
        } catch (e) {
          console.warn('Failed to notify new login', e);
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && !hasAnnouncedRef.current) {
          hasAnnouncedRef.current = true;
          // Notify others of new login once per mounted session
          channel.send({
            type: 'broadcast',
            event: 'new_login',
            payload: { sourceDeviceId: deviceId, deviceName } satisfies NewLoginPayload,
          });
        }
      });

    const register = async (): Promise<string | null> => {
      try {
        const now = new Date().toISOString();
        const staleCutoff = new Date(Date.now() - STALE_TIMEOUT_MS).toISOString();
        
        // Don't auto-delete other sessions yet, just clean up clearly stale ones
        await supabase
          .from('user_sessions')
          .delete()
          .eq('user_id', userId)
          .lt('last_seen_at', staleCutoff);

        // Check if there are active sessions BEFORE registering our new one
        const { data: activeSessions } = await supabase
          .from('user_sessions')
          .select('id, device_id, device_name, created_at')
          .eq('user_id', userId)
          .neq('device_id', deviceId)
          .gte('last_seen_at', staleCutoff)
          .order('created_at', { ascending: false });

        if (activeSessions && activeSessions.length > 0) {
          const other = activeSessions[0];
          setOtherDevice({ id: other.device_id, name: other.device_name ?? 'Dispositivo desconocido' });
          setSessionState('pendingTakeover');
          return null; // Don't register yet
        }

        // Delete our old sessions to prevent duplicates
        await supabase
          .from('user_sessions')
          .delete()
          .eq('user_id', userId)
          .eq('device_id', deviceId);

        // Register new session
        const { data, error } = await supabase
          .from('user_sessions')
          .insert({
            user_id: userId,
            device_id: deviceId,
            device_name: deviceName,
            last_seen_at: now,
          })
          .select('id')
          .maybeSingle();

        if (!error && data?.id && isValidUUID(data.id)) return data.id;
        return null;
      } catch {
        return null;
      }
    };

    const heartbeat = async () => {
      if (!sessionIdRef.current || !isValidUUID(sessionIdRef.current) || sessionStateRef.current !== 'active') return;
      try {
        await supabase
          .from('user_sessions')
          .update({ last_seen_at: new Date().toISOString() })
          .eq('id', sessionIdRef.current)
          .eq('user_id', userId);
      } catch {
        // Silently fail
      }
    };

    (async () => {
      if (sessionStateRef.current === 'active') {
        const sid = await register();
        if (sid) sessionIdRef.current = sid;
      }
    })();

    heartbeatTimer = setInterval(heartbeat, POLL_INTERVAL);

    return () => {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (takeoverTimeoutRef.current) clearTimeout(takeoverTimeoutRef.current);
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [loading, session?.user?.id, mfaRequired, deviceId]);

  return { sessionState, otherDevice, resume, requestTakeover };
}
