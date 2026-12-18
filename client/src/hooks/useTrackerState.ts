import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateTrackerView,
  formatCountdownHMS,
  getItemOwnedQuantityInUnit,
  type AppLanguage,
  type AppSettings,
  type TrackerStatePayload,
} from '@skyblock-tracker/shared';
import { api } from '../api/client';
import { TRANSLATIONS } from '../i18n/translations';
import { playForgeReadyChime, sendDesktopNotification } from '../utils/rarity';

const STATE_CACHE_KEY = 'skyblock_tracker_state_cache_v1';

function loadCachedState(): TrackerStatePayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STATE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TrackerStatePayload> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.items) ||
      !Array.isArray(parsed.goals) ||
      !Array.isArray(parsed.recipes) ||
      !parsed.settings ||
      typeof parsed.settings !== 'object'
    ) {
      return null;
    }
    return parsed as TrackerStatePayload;
  } catch {
    return null;
  }
}

function formatShortTrayDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

export function useTrackerState() {
  const initialCached = useMemo(() => loadCachedState(), []);
  const [state, setState] = useState<TrackerStatePayload | null>(initialCached);
  const [loading, setLoading] = useState<boolean>(() => !initialCached);
  const [error, setError] = useState<string | null>(null);

  // Optional 1-click focus on a single goal
  const [focusedGoalId, setFocusedGoalId] = useState<string | null>(null);
  // Coarse 30s clock for KPI summary metrics + integer readySlotsCount so 1s ticks never re-render the whole app
  const [kpiClockMs, setKpiClockMs] = useState<number>(() => Date.now());
  const [readySlotsCount, setReadySlotsCount] = useState<number>(0);
  const [startupProfileSyncing, setStartupProfileSyncing] = useState(false);

  const stateRef = useRef<TrackerStatePayload | null>(null);
  stateRef.current = state;

  const notifiedSlotIds = useRef<Set<string>>(new Set());
  const notifiedAlertIds = useRef<Set<string>>(new Set());
  const didStartupSyncRef = useRef(false);
  const pendingInvTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastTrayTooltip = useRef<string>('');
  const lastDocTitle = useRef<string>('');

  const syncTrayTooltip = useCallback((currentState: TrackerStatePayload | null, now: number) => {
    if (!currentState || !window.skyblockDesktop?.setTrayTooltip) return;
    const lang: AppLanguage = currentState.settings.language === 'en' ? 'en' : 'de';
    const dict = TRANSLATIONS[lang].app;
    const unlocked = currentState.settings.unlockedForgeSlots;
    const activeSlots = currentState.activeForgeSlots;

    let tooltip: string;
    if (activeSlots.length === 0) {
      tooltip = dict.trayTooltipIdle(unlocked);
    } else {
      const readyCount = activeSlots.filter((s) => s.endsAt <= now).length;
      if (readyCount > 0) {
        tooltip = dict.trayTooltipReady(activeSlots.length, unlocked);
      } else {
        const nextEnd = Math.min(...activeSlots.map((s) => s.endsAt));
        const remSec = Math.max(1, Math.ceil((nextEnd - now) / 1000));
        tooltip = dict.trayTooltipNext(activeSlots.length, unlocked, formatShortTrayDuration(remSec));
      }
    }

    if (tooltip !== lastTrayTooltip.current) {
      lastTrayTooltip.current = tooltip;
      window.skyblockDesktop.setTrayTooltip(tooltip);
    }
  }, []);

  const checkAndNotifyFinishedSlots = useCallback(
    async (currentState: TrackerStatePayload, now: number) => {
      const finishedSlots = currentState.activeForgeSlots.filter(
        (s) => s.endsAt <= now && !s.notified && !notifiedSlotIds.current.has(s.id)
      );
      if (finishedSlots.length === 0) return;

      const ids = finishedSlots.map((s) => s.id);
      for (const id of ids) {
        notifiedSlotIds.current.add(id);
      }

      // Persist notified = 1 in SQLite so offline-expired slots trigger once on restart
      setState((prev) =>
        prev
          ? {
              ...prev,
              activeForgeSlots: prev.activeForgeSlots.map((s) =>
                ids.includes(s.id) ? { ...s, notified: true } : s
              ),
            }
          : prev
      );
      void api.markForgeSlotsNotified(ids).catch(() => {});

      const lang: AppLanguage = currentState.settings.language === 'en' ? 'en' : 'de';
      const dict = TRANSLATIONS[lang].app;

      if (currentState.settings.notificationsEnabled) {
        for (const slot of finishedSlots) {
          const item = currentState.items.find((i) => i.id === slot.itemId);
          const itemName = item?.name ?? slot.itemId;
          await sendDesktopNotification(
            dict.notifyReadyTitle,
            dict.notifyReadyBody(slot.quantity, itemName, slot.slotNumber),
            { silent: currentState.settings.notificationSound }
          );
        }
      }

      if (currentState.settings.notificationSound) {
        playForgeReadyChime(
          currentState.settings.notificationSoundPreset ?? 'chime',
          currentState.settings.notificationSoundVolume ?? 70
        );
      }
    },
    []
  );

  const syncWindowClockEffects = useCallback(
    (currentState: TrackerStatePayload | null, now: number) => {
      const lang: AppLanguage = currentState?.settings.language === 'en' ? 'en' : 'de';
      const dict = TRANSLATIONS[lang].app;

      let nextTitle: string;
      let nextReadyCount = 0;

      if (!currentState) {
        nextTitle = dict.title;
      } else if (currentState.activeForgeSlots.length > 0) {
        nextReadyCount = currentState.activeForgeSlots.filter((s) => s.endsAt <= now).length;
        if (nextReadyCount > 0) {
          nextTitle = dict.docTitleReady(nextReadyCount);
        } else {
          const nextEnd = Math.min(...currentState.activeForgeSlots.map((s) => s.endsAt));
          const remSec = Math.max(1, Math.ceil((nextEnd - now) / 1000));
          nextTitle = `${formatCountdownHMS(remSec, lang)} · ${dict.shortTitle}`;
        }
      } else {
        nextTitle = dict.title;
      }

      if (nextTitle !== lastDocTitle.current) {
        lastDocTitle.current = nextTitle;
        document.title = nextTitle;
      }

      setReadySlotsCount((prev) => (prev === nextReadyCount ? prev : nextReadyCount));

      if (currentState) {
        syncTrayTooltip(currentState, now);
        void checkAndNotifyFinishedSlots(currentState, now);
      }
    },
    [checkAndNotifyFinishedSlots, syncTrayTooltip]
  );

  const checkAndNotifyMaterialAlerts = useCallback(async (currentState: TrackerStatePayload) => {
    const alerts = currentState.materialAlerts ?? [];
    if (alerts.length === 0) return;

    const itemsById = new Map(currentState.items.map((i) => [i.id, i]));
    const recipesById = new Map(currentState.recipes.map((r) => [r.itemId, r]));

    const reached = alerts.filter((alert) => {
      if (alert.notified || notifiedAlertIds.current.has(alert.id)) return false;
      const owned = getItemOwnedQuantityInUnit(alert.itemId, currentState.inventoryPool, itemsById, recipesById);
      const progress = alert.mode === 'delta' ? Math.max(0, owned - alert.baselineQty) : owned;
      return progress >= alert.targetQty - 1e-6;
    });

    if (reached.length === 0) return;

    const ids = reached.map((a) => a.id);
    for (const id of ids) {
      notifiedAlertIds.current.add(id);
    }

    setState((prev) =>
      prev
        ? {
            ...prev,
            materialAlerts: (prev.materialAlerts ?? []).map((a) =>
              ids.includes(a.id) ? { ...a, notified: true } : a
            ),
          }
        : prev
    );
    void api.markMaterialAlertsNotified(ids).catch(() => {});

    const lang: AppLanguage = currentState.settings.language === 'en' ? 'en' : 'de';
    const dict = TRANSLATIONS[lang].alerts;
    const locale = lang === 'en' ? 'en-US' : 'de-DE';

    if (currentState.settings.notificationsEnabled) {
      for (const alert of reached) {
        const item = itemsById.get(alert.itemId);
        const itemName = item?.name ?? alert.itemId;
        const qtyStr = alert.targetQty.toLocaleString(locale, { maximumFractionDigits: 2 });
        await sendDesktopNotification(
          dict.notifyTitle,
          alert.mode === 'delta'
            ? dict.notifyDeltaBody(qtyStr, itemName)
            : dict.notifyTotalBody(qtyStr, itemName),
          { silent: currentState.settings.notificationSound }
        );
      }
    }

    if (currentState.settings.notificationSound) {
      playForgeReadyChime(
        currentState.settings.notificationSoundPreset ?? 'chime',
        currentState.settings.notificationSoundVolume ?? 70
      );
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await api.getState();
      const now = Date.now();
      for (const slot of data.activeForgeSlots) {
        if (slot.notified) {
          notifiedSlotIds.current.add(slot.id);
        }
      }
      for (const alert of data.materialAlerts ?? []) {
        if (alert.notified) {
          notifiedAlertIds.current.add(alert.id);
        } else {
          notifiedAlertIds.current.delete(alert.id);
        }
      }
      setKpiClockMs(now);
      setState(data);
      setError(null);
      try {
        window.localStorage.setItem(STATE_CACHE_KEY, JSON.stringify(data));
      } catch {
        // Ignore storage quota or serialization errors
      }
      setFocusedGoalId((prev) =>
        prev && data.goals.some((g) => g.id === prev && !g.completed) ? prev : null
      );
      syncWindowClockEffects(data, now);
      void checkAndNotifyMaterialAlerts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : TRANSLATIONS.de.app.connectionFailed);
    } finally {
      setLoading(false);
    }
  }, [syncWindowClockEffects, checkAndNotifyMaterialAlerts]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Silent non-blocking SkyBlock profile sync once on app boot when a profile is already linked
  useEffect(() => {
    if (didStartupSyncRef.current) return;
    if (!state?.settings.skyblockUuid || !state?.settings.skyblockProfileId) return;
    didStartupSyncRef.current = true;
    setStartupProfileSyncing(true);
    void api
      .syncSkyBlockProfile()
      .then(() => refresh())
      .catch(() => {
        // Silent background sync on startup: keep offline/cached UI intact on transient failure
      })
      .finally(() => {
        setStartupProfileSyncing(false);
      });
  }, [state?.settings.skyblockUuid, state?.settings.skyblockProfileId, refresh]);

  // SSE push listener: immediately refresh when background profile-sync, mayor-sync, or wiki-sync completes
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let hasConnectedOnce = false;
    const es = new EventSource('/api/events');
    const onConnected = () => {
      if (hasConnectedOnce) {
        void refresh();
      }
      hasConnectedOnce = true;
    };
    const onStateUpdated = () => {
      void refresh();
    };
    es.addEventListener('connected', onConnected);
    es.addEventListener('state-updated', onStateUpdated);
    return () => {
      es.removeEventListener('connected', onConnected);
      es.removeEventListener('state-updated', onStateUpdated);
      es.close();
    };
  }, [refresh]);

  // Immediately re-sync clock & refresh state after PC sleep/standby or window refocus
  useEffect(() => {
    let lastFocusRefreshAt = 0;
    const syncClockAndState = () => {
      const now = Date.now();
      setKpiClockMs(now);
      syncWindowClockEffects(stateRef.current, now);
      if (now - lastFocusRefreshAt >= 5000) {
        lastFocusRefreshAt = now;
        void refresh();
        const curSettings = stateRef.current?.settings;
        if (curSettings?.skyblockAutoSync && curSettings.skyblockUuid && curSettings.skyblockProfileId) {
          void api.checkSkyBlockAutoSync().catch(() => {});
        }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncClockAndState();
    };
    window.addEventListener('focus', syncClockAndState);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', syncClockAndState);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [syncWindowClockEffects, refresh]);

  // Sync language to Electron tray menu
  const currentLang: AppLanguage = state?.settings.language === 'en' ? 'en' : 'de';
  useEffect(() => {
    document.documentElement.lang = currentLang;
    window.skyblockDesktop?.syncDesktopSettings?.({ language: currentLang });
  }, [currentLang]);

  // Decoupled side-effect loop (window title, tray tooltip, finish notifications) WITHOUT top-level React state churn.
  // Ticks every second while visible; in the tray it only wakes every 5 s (notifications arrive ≤ 5 s late).
  useEffect(() => {
    let lastKpiAt = Date.now();
    let lastRunAt = 0;
    const id = setInterval(() => {
      const now = Date.now();
      if (document.hidden && now - lastRunAt < 5000) return;
      lastRunAt = now;
      syncWindowClockEffects(stateRef.current, now);
      if (now - lastKpiAt >= 30_000) {
        lastKpiAt = now;
        setKpiClockMs(now);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [syncWindowClockEffects]);

  // Re-check material alerts whenever local inventoryPool or alerts change
  useEffect(() => {
    if (!state) return;
    void checkAndNotifyMaterialAlerts(state);
  }, [state?.inventoryPool, state?.materialAlerts, checkAndNotifyMaterialAlerts, state]);

  const setPoolQuantityOptimistic = useCallback((itemId: string, quantityBase: number) => {
    const clamped = Math.max(0, Math.round(quantityBase * 1000) / 1000);
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        inventoryPool: {
          ...prev.inventoryPool,
          [itemId]: clamped,
        },
      };
    });

    const existingTimer = pendingInvTimers.current.get(itemId);
    if (existingTimer) clearTimeout(existingTimer);

    const timer = setTimeout(() => {
      pendingInvTimers.current.delete(itemId);
      void api.setInventory(itemId, clamped);
    }, 160);
    pendingInvTimers.current.set(itemId, timer);
  }, []);

  const visibleGoals = useMemo(() => {
    if (!state) return [];
    if (focusedGoalId) {
      const target = state.goals.find((g) => g.id === focusedGoalId && !g.completed);
      if (target) {
        return [{ ...target, active: true }];
      }
    }
    return state.goals;
  }, [state, focusedGoalId]);

  const calculation = useMemo(() => {
    if (!state) return null;
    return calculateTrackerView({
      goals: visibleGoals,
      items: state.items,
      recipes: state.recipes,
      inventoryPool: state.inventoryPool,
      activeForgeSlots: state.activeForgeSlots,
      settings: state.settings,
      nowMs: kpiClockMs,
    });
  }, [state, visibleGoals, kpiClockMs]);

  const updateSettingsOptimistic = useCallback(async (patch: Partial<AppSettings>) => {
    setState((prev) => (prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev));
    const updated = await api.updateSettings(patch);
    setState((prev) => (prev ? { ...prev, settings: updated } : prev));
  }, []);

  return {
    state,
    loading,
    error,
    readySlotsCount,
    startupProfileSyncing,
    focusedGoalId,
    setFocusedGoalId,
    visibleGoals,
    calculation,
    refresh,
    setPoolQuantityOptimistic,
    updateSettingsOptimistic,
  };
}
