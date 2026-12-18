import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { api } from './api/client';
import { CoopView } from './components/CoopView';
import { ForgeView } from './components/ForgeView';
import { GoalsBar } from './components/GoalsBar';
import {
  isSameDrawerSelection,
  ItemDetailDrawer,
  type DrawerSelection,
} from './components/ItemDetailDrawer';
import { KpiBar } from './components/KpiBar';
import { InventoryApiNotice } from './components/InventoryApiNotice';
import { MaterialListView } from './components/MaterialListView';
import { CompactView } from './components/CompactView';
import { useCompactMode } from './hooks/useCompactMode';
import { OnboardingWizard } from './components/OnboardingWizard';
import { PoolView } from './components/PoolView';
import { ToastContainer, type ToastItem } from './components/ToastContainer';
import { TopNav, type MainNavTab } from './components/TopNav';
import { UpdateBanner } from './components/UpdateBanner';
import { AddGoalModal } from './components/modals/AddGoalModal';
import { CommandMenuModal } from './components/modals/CommandMenuModal';
import { CompleteGoalModal } from './components/modals/CompleteGoalModal';
import { MaterialAlertsModal } from './components/modals/MaterialAlertsModal';
import { RecipeEditorModal } from './components/modals/RecipeEditorModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { ShortcutsOverlay } from './components/modals/ShortcutsOverlay';
import type { DesktopUpdateState } from './global';
import { useTrackerState } from './hooks/useTrackerState';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { useTheme } from './theme';

const TAB_ZOOM_STORAGE_KEY = 'skyblock_tab_zoom_v1';
const ZOOM_MIN = 0.75;
const ZOOM_MAX = 1.3;
const ZOOM_STEP = 0.05;
const DEFAULT_TAB_ZOOM: Record<MainNavTab, number> = {
  goals: 1,
  forge: 1,
  pool: 1,
  coop: 1,
};

function clampTabZoom(value: number): number {
  return Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value)) * 100) / 100;
}

function loadSavedTabZoom(): Record<MainNavTab, number> {
  try {
    const raw = window.localStorage.getItem(TAB_ZOOM_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TAB_ZOOM };
    const parsed = JSON.parse(raw) as Partial<Record<MainNavTab, unknown>>;
    const readNum = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? clampTabZoom(v) : 1;
    return {
      goals: readNum(parsed.goals),
      forge: readNum(parsed.forge),
      pool: readNum(parsed.pool),
      coop: readNum(parsed.coop),
    };
  } catch {
    return { ...DEFAULT_TAB_ZOOM };
  }
}

function AppInner(
  props: ReturnType<typeof useTrackerState> & {
    toasts: ToastItem[];
    pushToast: (toast: Omit<ToastItem, 'id' | 'leaving'>) => void;
    dismissToast: (id: string) => void;
  }
) {
  const {
    state,
    loading,
    error,
    readySlotsCount,
    startupProfileSyncing,
    focusedGoalId,
    setFocusedGoalId,
    calculation,
    refresh,
    setPoolQuantityOptimistic,
    updateSettingsOptimistic,
    toasts,
    pushToast,
    dismissToast,
  } = props;

  const { t } = useI18n();
  const [navState, setNavState] = useState<{
    stack: Array<{ tab: MainNavTab; drawer: DrawerSelection | null }>;
    index: number;
  }>({
    stack: [{ tab: 'goals', drawer: null }],
    index: 0,
  });

  const currentNav = navState.stack[navState.index] ?? { tab: 'goals' as MainNavTab, drawer: null };
  const activeTab = currentNav.tab;
  const drawerSelection = currentNav.drawer;

  const pushNavState = useCallback((next: { tab: MainNavTab; drawer: DrawerSelection | null }) => {
    setNavState((prev) => {
      const idx = Math.min(prev.index, prev.stack.length - 1);
      const cur = prev.stack[idx];
      if (cur && cur.tab === next.tab && isSameDrawerSelection(cur.drawer, next.drawer)) {
        return prev;
      }
      const trimmed = prev.stack.slice(0, idx + 1);
      const updated = [...trimmed, next].slice(-50);
      return { stack: updated, index: updated.length - 1 };
    });
  }, []);

  const navigateToTab = useCallback(
    (tab: MainNavTab) => {
      if (tab === activeTab && !drawerSelection) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      pushNavState({ tab, drawer: null });
    },
    [pushNavState, activeTab, drawerSelection]
  );

  const navigateToDrawer = useCallback(
    (drawer: DrawerSelection | null) => {
      pushNavState({ tab: activeTab, drawer });
    },
    [pushNavState, activeTab]
  );

  const handleGoBack = useCallback(() => {
    setNavState((prev) => ({
      ...prev,
      index: Math.max(0, prev.index - 1),
    }));
  }, []);

  const handleGoForward = useCallback(() => {
    setNavState((prev) => ({
      ...prev,
      index: Math.min(prev.stack.length - 1, prev.index + 1),
    }));
  }, []);

  const [addGoalOpen, setAddGoalOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [completeGoalId, setCompleteGoalId] = useState<string | null>(null);
  const [editRecipeItemId, setEditRecipeItemId] = useState<string | null>(null);
  const [profileSyncing, setProfileSyncing] = useState(false);
  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [tabZoom, setTabZoom] = useState<Record<MainNavTab, number>>(loadSavedTabZoom);
  const theme = useTheme();
  const [compactMode, setCompactMode] = useCompactMode();

  const coopMembersCount = state?.coopMembers?.length ?? 0;
  const effectiveTab: MainNavTab = activeTab === 'coop' && coopMembersCount === 0 ? 'goals' : activeTab;
  const activeZoom = tabZoom[effectiveTab] ?? 1;
  const anyModalOpen =
    settingsOpen ||
    addGoalOpen ||
    alertsOpen ||
    Boolean(completeGoalId) ||
    Boolean(editRecipeItemId) ||
    shortcutsOpen ||
    commandMenuOpen;
  const isAppInteractive = Boolean(!loading && !error && state && calculation && state.settings.onboardingCompleted);

  useEffect(() => {
    try {
      window.localStorage.setItem(TAB_ZOOM_STORAGE_KEY, JSON.stringify(tabZoom));
    } catch {
      // Ignore storage errors
    }
  }, [tabZoom]);

  useEffect(() => {
    const focusActiveTabSearch = () => {
      const input = document.querySelector<HTMLInputElement>('[data-tab-search="true"]');
      if (input) {
        input.focus();
        input.select();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && shortcutsOpen) {
        e.preventDefault();
        setShortcutsOpen(false);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        if (!isAppInteractive) return;
        if (commandMenuOpen) {
          e.preventDefault();
          setCommandMenuOpen(false);
          return;
        }
        if (!anyModalOpen) {
          e.preventDefault();
          setCommandMenuOpen(true);
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleGoBack();
        return;
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleGoForward();
        return;
      }

      if (!isAppInteractive || anyModalOpen) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (e.key === '0') {
          e.preventDefault();
          setTabZoom((prev) => ({ ...prev, [effectiveTab]: 1 }));
        }
        return;
      }

      if (e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        focusActiveTabSearch();
      } else if (e.key === '1') {
        e.preventDefault();
        navigateToTab('goals');
      } else if (e.key === '2') {
        e.preventDefault();
        navigateToTab('forge');
      } else if (e.key === '3') {
        e.preventDefault();
        navigateToTab('pool');
      } else if (e.key === '4' && coopMembersCount > 0) {
        e.preventDefault();
        navigateToTab('coop');
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setAddGoalOpen(true);
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        handleGoBack();
      } else if (e.button === 4) {
        e.preventDefault();
        handleGoForward();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || !isAppInteractive || anyModalOpen) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="dialog"]')) return;
      if (e.deltaY === 0) return;

      e.preventDefault();
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      setTabZoom((prev) => ({
        ...prev,
        [effectiveTab]: clampTabZoom((prev[effectiveTab] ?? 1) + delta),
      }));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [
    handleGoBack,
    handleGoForward,
    navigateToTab,
    effectiveTab,
    coopMembersCount,
    isAppInteractive,
    anyModalOpen,
    shortcutsOpen,
    commandMenuOpen,
  ]);

  useEffect(() => {
    const bridge = window.skyblockDesktop;
    if (!bridge?.isElectron) return;
    void bridge.getUpdateStatus?.().then((initial) => {
      if (initial) setUpdateState(initial);
    });
    const unsubscribe = bridge.onUpdateStatus?.((next) => {
      setUpdateState(next);
      if (next.status === 'downloaded') {
        setUpdateBannerDismissed(false);
      }
    });
    return () => unsubscribe?.();
  }, []);

  const handlePoolChange = useCallback(
    (itemId: string, nextQty: number, undoPrev?: number, itemLabel?: string) => {
      setPoolQuantityOptimistic(itemId, nextQty);
      if (undoPrev !== undefined && Math.abs(undoPrev - nextQty) > 0.001) {
        pushToast({
          type: 'info',
          text: t.app.adjusted(itemLabel ?? itemId),
          undoLabel: t.app.undo,
          onUndo: () => setPoolQuantityOptimistic(itemId, undoPrev),
        });
      }
    },
    [setPoolQuantityOptimistic, pushToast, t.app]
  );

  const handleOpenGoalInDrawer = useCallback(
    (itemId: string, tierId?: string | null) => {
      const isForge =
        calculation?.forgeSteps.some((s) => s.itemId === itemId) ||
        state?.recipes.find((r) => r.itemId === itemId)?.recipeType === 'forge';
      navigateToDrawer({ kind: isForge ? 'forge' : 'pool', itemId, tierId: tierId ?? null });
    },
    [calculation?.forgeSteps, state?.recipes, navigateToDrawer]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-sky-bg text-slate-100" role="status" aria-live="polite">
        <span className="sr-only">{t.app.loading}</span>
        <div className="sticky top-0 z-30 h-14 bg-sky-surface px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-sky-elevated/70 animate-pulse" />
            <div className="h-4 w-32 rounded bg-sky-elevated/70 animate-pulse hidden min-[1080px]:block" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-20 rounded-xl bg-sky-elevated/70 animate-pulse" />
            <div className="h-8 w-24 rounded-xl bg-sky-elevated/70 animate-pulse" />
            <div className="h-8 w-20 rounded-xl bg-sky-elevated/70 animate-pulse" />
          </div>
          <div className="h-9 w-9 rounded-xl bg-sky-elevated/70 animate-pulse" />
        </div>

        <main
        className="w-full max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1660px] min-[1850px]:max-w-[1820px] mx-auto px-5 sm:px-8 py-7 space-y-8"
        style={activeZoom !== 1 ? ({ zoom: activeZoom } as CSSProperties) : undefined}
      >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="rounded-xl bg-sky-surface border border-sky-border px-5 py-3.5 space-y-2.5">
                <div className="h-3.5 w-24 rounded bg-sky-elevated/70 animate-pulse" />
                <div className="h-7 w-20 rounded bg-sky-elevated/70 animate-pulse" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
            <div className="xl:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-7 w-28 rounded bg-sky-elevated/70 animate-pulse" />
                <div className="h-9 w-32 rounded-xl bg-sky-elevated/70 animate-pulse" />
              </div>
              <div className="rounded-xl bg-sky-surface border border-sky-border divide-y divide-sky-border/70">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-sky-elevated/70 animate-pulse" />
                      <div className="h-4 w-36 rounded bg-sky-elevated/70 animate-pulse" />
                    </div>
                    <div className="h-8 w-28 rounded-lg bg-sky-elevated/70 animate-pulse" />
                  </div>
                ))}
              </div>
            </div>

            <div className="xl:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-7 w-36 rounded bg-sky-elevated/70 animate-pulse" />
                <div className="h-9 w-56 rounded-xl bg-sky-elevated/70 animate-pulse" />
              </div>
              <div className="rounded-xl bg-sky-surface border border-sky-border divide-y divide-sky-border/70">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="px-5 py-4 min-h-[70px] flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="h-10 w-10 rounded-lg bg-sky-elevated/70 animate-pulse" />
                      <div className="h-4 w-44 rounded bg-sky-elevated/70 animate-pulse" />
                    </div>
                    <div className="h-2 w-32 rounded-full bg-sky-elevated/70 animate-pulse hidden md:block" />
                    <div className="h-4 w-24 rounded bg-sky-elevated/70 animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (error || !state || !calculation) {
    return (
      <div className="min-h-screen bg-sky-bg flex flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-xl font-semibold text-rose-400">{t.app.backendUnreachable}</div>
        <div className="text-base text-slate-400">{error ?? t.app.unknownError}</div>
        <button
          onClick={() => void refresh()}
          className="btn-primary"
        >
          {t.app.retry}
        </button>
      </div>
    );
  }

  const coopMembers = state.coopMembers ?? [];
  const isProfileLinked = Boolean(state.settings.skyblockUuid && state.settings.skyblockProfileId);
  const inventoryApiOff = isProfileLinked && state.profileSyncStatus?.inventoryApiEnabled === false;
  const linkedProfileName = isProfileLinked
    ? state.settings.skyblockProfileName || state.settings.skyblockUsername || 'SkyBlock'
    : null;

  if (!state.settings.onboardingCompleted) {
    return (
      <OnboardingWizard
        theme={theme}
        settings={state.settings}
        profileSyncStatus={state.profileSyncStatus}
        onUpdateSettings={updateSettingsOptimistic}
        onRefreshState={refresh}
        onComplete={async () => {
          await updateSettingsOptimistic({ onboardingCompleted: true });
          await refresh();
        }}
      />
    );
  }

  const handleQuickSyncProfile = async () => {
    if (!linkedProfileName || profileSyncing) return;
    setProfileSyncing(true);
    try {
      const res = await api.syncSkyBlockProfile();
      await refresh();
      if (res.lastProfileSyncStatus === 'error') {
        pushToast({ type: 'err', text: res.lastProfileSyncMessage || t.app.profileSyncError });
      } else {
        pushToast({ type: 'ok', text: t.app.profileSynced(linkedProfileName) });
      }
    } catch (err) {
      pushToast({
        type: 'err',
        text: err instanceof Error ? err.message : t.app.profileSyncError,
      });
    } finally {
      setProfileSyncing(false);
    }
  };

  return (
    <div className="min-h-screen bg-sky-bg text-slate-100 isolate">
      <div className="app-backdrop" aria-hidden="true" />
      <TopNav
        compact={compactMode}
        activeTab={effectiveTab}
        activeSlotsCount={calculation.kpis.activeSlotsCount}
        unlockedSlotsCount={calculation.kpis.unlockedSlotsCount}
        readySlotsCount={readySlotsCount}
        coopMembersCount={coopMembers.length}
        onSelectTab={navigateToTab}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenCommandMenu={() => setCommandMenuOpen(true)}
        linkedProfileName={linkedProfileName}
        profileSyncStatus={state.profileSyncStatus ?? null}
        profileSyncing={profileSyncing || startupProfileSyncing}
        autoSyncMode={state.profileSyncStatus?.autoSyncMode ?? (state.settings.skyblockAutoSync ? 'active_1m' : 'off')}
        minecraftRunning={state.profileSyncStatus?.minecraftRunning ?? null}
        adaptiveAutoSync={state.settings.skyblockAdaptiveAutoSync !== false}
        onQuickSyncProfile={() => void handleQuickSyncProfile()}
        linkedUsername={state.settings.skyblockUsername || null}
      />

      <main
        className={`w-full mx-auto pt-6 pb-12 space-y-6 overflow-x-clip ${
          compactMode
            ? 'max-w-[640px] px-4'
            : 'max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1660px] min-[1850px]:max-w-[1820px] px-5 sm:px-8'
        }`}
        style={!compactMode && activeZoom !== 1 ? ({ zoom: activeZoom } as CSSProperties) : undefined}
      >
        {compactMode ? (
          <CompactView
            calculation={calculation}
            items={state.items}
            slots={state.activeForgeSlots}
            unlockedSlots={state.settings.unlockedForgeSlots}
            history={focusedGoalId ? undefined : state.history}
            onOpenAddGoal={() => setAddGoalOpen(true)}
          />
        ) : (
        <>
        {effectiveTab !== 'pool' && effectiveTab !== 'coop' && (
          <KpiBar
            kpis={calculation.kpis}
            onJumpToForge={() => navigateToTab('forge')}
            history={focusedGoalId ? undefined : state.history}
          />
        )}

        <div key={effectiveTab} className="animate-tab-enter">
          {/* TAB 1: Liste */}
          {effectiveTab === 'goals' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
              <div className="xl:col-span-5 xl:sticky xl:top-[76px] min-w-0">
                <GoalsBar
                  goals={state.goals}
                  items={state.items}
                  recipes={state.recipes}
                  focusedGoalId={focusedGoalId}
                  activeAlertsCount={(state.materialAlerts ?? []).filter((a) => !a.notified).length}
                  onToggleFocus={setFocusedGoalId}
                  onOpenAddGoal={() => setAddGoalOpen(true)}
                  onOpenMaterialAlerts={() => setAlertsOpen(true)}
                  onOpenItemDrawer={handleOpenGoalInDrawer}
                  onUpdateGoal={async (id, patch) => {
                    await api.updateGoal(id, patch);
                    await refresh();
                  }}
                  onDeleteGoal={async (goal) => {
                    const goalName = state.items.find((i) => i.id === goal.itemId)?.name ?? goal.itemId;
                    await api.deleteGoal(goal.id);
                    await refresh();
                    pushToast({
                      type: 'info',
                      text: t.app.goalRemovedNamed(goalName),
                      undoLabel: t.app.undo,
                      onUndo: () => {
                        void (async () => {
                          const recreated = await api.addGoalDirect({
                            itemId: goal.itemId,
                            quantity: goal.quantity,
                            upgradeOnly: goal.upgradeOnly,
                            targetRarity: goal.targetRarity ?? null,
                            katFromRarity: goal.katFromRarity ?? null,
                          });
                          if (goal.active === false || goal.completed) {
                            await api.updateGoal(recreated.id, {
                              active: goal.active,
                              completed: goal.completed,
                            });
                          }
                          await refresh();
                        })();
                      },
                    });
                  }}
                  onOpenCompleteModal={(goalId) => setCompleteGoalId(goalId)}
                />
              </div>

              <div className="xl:col-span-7 min-w-0 space-y-3">
                {inventoryApiOff && (
                  <InventoryApiNotice
                    variant="line"
                    rechecking={profileSyncing}
                    onRecheck={() => void handleQuickSyncProfile()}
                  />
                )}
                <MaterialListView
                  items={state.items}
                  rawMaterials={calculation.rawMaterials}
                  forgeSteps={calculation.forgeSteps}
                  selectedItem={drawerSelection}
                  onSelectItem={navigateToDrawer}
                />
              </div>
            </div>
          )}

          {/* TAB 2: The Forge */}
          {effectiveTab === 'forge' && (
            <ForgeView
              slots={state.activeForgeSlots}
              unlockedSlots={state.settings.unlockedForgeSlots}
              moltenForgeActive={state.settings.moltenForgeActive}
              moltenForgeManualOverride={state.settings.moltenForgeManualOverride ?? null}
              mayorStatus={state.mayorStatus}
              isProfileLinked={isProfileLinked}
              items={state.items}
              recommendations={calculation.recommendations}
              selectedItem={drawerSelection}
              onSelectItem={navigateToDrawer}
              onStartForge={async (itemId) => {
                await api.startForgeSlot(itemId, 1);
                await refresh();
                const itemName = state.items.find((i) => i.id === itemId)?.name ?? itemId;
                pushToast({ type: 'ok', text: t.app.forgeStarted(itemName) });
              }}
              onClaimSlot={async (slotId) => {
                const res = await api.claimForgeSlot(slotId);
                await refresh();
                const itemName = state.items.find((i) => i.id === res.claimedItemId)?.name ?? res.claimedItemId;
                pushToast({ type: 'ok', text: t.app.slotClaimed(res.quantity, itemName) });
              }}
              onClaimAllReady={async () => {
                const res = await api.claimReadyForgeSlots();
                await refresh();
                if (res.claimedCount > 0) {
                  pushToast({ type: 'ok', text: t.app.slotsClaimed(res.claimedCount) });
                }
              }}
              onCancelSlot={async (slotId, refund) => {
                await api.cancelForgeSlot(slotId, refund);
                await refresh();
                pushToast({ type: 'info', text: t.app.forgeCancelled });
              }}
              onToggleMoltenForge={async (active) => {
                await updateSettingsOptimistic({ moltenForgeActive: active });
                pushToast({
                  type: 'info',
                  text: active ? t.app.coleActive : t.app.coleInactive,
                });
              }}
              onResetMoltenForgeAuto={async () => {
                await updateSettingsOptimistic({ moltenForgeManualOverride: null });
                pushToast({ type: 'info', text: t.forge.coleAutoResetToast });
              }}
              onSyncNow={() => void handleQuickSyncProfile()}
            />
          )}

          {/* TAB 3: Lager */}
          {effectiveTab === 'pool' && inventoryApiOff && (
            <InventoryApiNotice
              variant="full"
              rechecking={profileSyncing}
              onRecheck={() => void handleQuickSyncProfile()}
            />
          )}
          {effectiveTab === 'pool' && (
            <PoolView
              items={state.items}
              recipes={state.recipes}
              inventoryPool={state.inventoryPool}
              wardrobeSets={state.wardrobeSets ?? []}
              syncedDrills={state.syncedDrills ?? []}
              miningProfile={state.miningProfile ?? null}
              isProfileLinked={isProfileLinked}
              selectedItem={drawerSelection}
              onSelectItem={navigateToDrawer}
              onSyncNow={() => void handleQuickSyncProfile()}
            />
          )}

          {/* TAB 4: Co-op (visible only when Co-op profile has other members) */}
          {effectiveTab === 'coop' && (
            <CoopView
              members={coopMembers}
              selfMember={{
                username: state.settings.skyblockUsername || t.coop.youLabel,
                inventoryPool: state.inventoryPool,
                activeForgeSlots: state.activeForgeSlots,
              }}
              items={state.items}
              recipes={state.recipes}
              selectedItem={drawerSelection}
              onSelectItem={navigateToDrawer}
            />
          )}
        </div>
        </>
        )}
      </main>

      {/* Right Side-Drawer */}
      <ItemDetailDrawer
        selection={drawerSelection}
        items={state.items}
        recipes={state.recipes}
        inventoryPool={state.inventoryPool}
        poolBreakdown={state.poolBreakdown}
        rawMaterials={calculation.rawMaterials}
        forgeSteps={calculation.forgeSteps}
        activeForgeSlots={state.activeForgeSlots}
        coopMembers={coopMembers}
        activeSlotsCount={calculation.kpis.activeSlotsCount}
        unlockedSlotsCount={calculation.kpis.unlockedSlotsCount}
        readOnlyMode={isProfileLinked}
        escDisabled={anyModalOpen}
        onClose={() => navigateToDrawer(null)}
        onSelectItem={navigateToDrawer}
        onChangePoolQuantity={handlePoolChange}
        onStartForge={async (itemId, elapsedSec) => {
          await api.startForgeSlot(itemId, 1, { elapsedSec });
          await refresh();
          const itemName = state.items.find((i) => i.id === itemId)?.name ?? itemId;
          pushToast({ type: 'ok', text: t.app.forgeStarted(itemName) });
        }}
        onOpenRecipeEditor={(itemId) => setEditRecipeItemId(itemId)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      {activeZoom !== 1 && (
        <button
          type="button"
          onClick={() => setTabZoom((prev) => ({ ...prev, [effectiveTab]: 1 }))}
          title={t.shortcuts.zoomResetBtnTitle}
          className={`fixed ${
            updateState?.status === 'downloaded' && !updateBannerDismissed ? 'bottom-16' : 'bottom-4'
          } left-4 z-30 px-2.5 py-1 rounded-lg bg-sky-surface/95 border border-sky-border hover:border-sky-border-strong text-xs font-semibold text-slate-300 hover:text-white tabular-nums shadow-lg transition-colors`}
        >
          {Math.round(activeZoom * 100)}%
        </button>
      )}
      <UpdateBanner
        updateState={updateState}
        dismissed={updateBannerDismissed}
        onDismiss={() => setUpdateBannerDismissed(true)}
        onRestartNow={() => void window.skyblockDesktop?.quitAndInstall?.()}
      />

      <AddGoalModal
        open={addGoalOpen}
        items={state.items}
        recipes={state.recipes}
        onClose={() => setAddGoalOpen(false)}
        onAdded={async (label, viaWiki) => {
          await refresh();
          pushToast({
            type: 'ok',
            text: viaWiki ? t.app.wikiImported(label) : t.app.goalAdded(label),
          });
        }}
      />

      <MaterialAlertsModal
        open={alertsOpen}
        alerts={state.materialAlerts ?? []}
        items={state.items}
        recipes={state.recipes}
        inventoryPool={state.inventoryPool}
        onCreateAlert={async (body) => {
          await api.createMaterialAlert(body);
          await refresh();
        }}
        onDeleteAlert={async (id) => {
          await api.deleteMaterialAlert(id);
          await refresh();
        }}
        onResetAlert={async (id) => {
          await api.resetMaterialAlert(id);
          await refresh();
        }}
        onClose={() => setAlertsOpen(false)}
      />

      <CompleteGoalModal
        goalId={completeGoalId}
        onClose={() => setCompleteGoalId(null)}
        onCompleted={async () => {
          await refresh();
          pushToast({ type: 'ok', text: t.app.goalCompleted });
        }}
      />

      <RecipeEditorModal
        itemId={editRecipeItemId}
        items={state.items}
        recipes={state.recipes}
        onClose={() => setEditRecipeItemId(null)}
        onSaved={async () => {
          await refresh();
          pushToast({ type: 'ok', text: t.app.recipeSaved });
        }}
      />

      <SettingsModal
        open={settingsOpen}
        settings={state.settings}
        syncStatus={state.syncStatus}
        profileSyncStatus={state.profileSyncStatus}
        updateState={updateState}
        onCheckForUpdates={async () => {
          const res = await window.skyblockDesktop?.checkForUpdates?.();
          if (res) setUpdateState(res);
        }}
        onQuitAndInstall={() => void window.skyblockDesktop?.quitAndInstall?.()}
        onUpdateSettings={updateSettingsOptimistic}
        onRefreshState={refresh}
        theme={theme}
        compactMode={compactMode}
        onCompactModeChange={setCompactMode}
        onClose={() => setSettingsOpen(false)}
      />

      <ShortcutsOverlay open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <CommandMenuModal
        open={commandMenuOpen}
        onClose={() => setCommandMenuOpen(false)}
        items={state.items}
        recipes={state.recipes}
        coopMembersCount={coopMembers.length}
        isProfileLinked={isProfileLinked}
        onNavigateTab={navigateToTab}
        onOpenItem={navigateToDrawer}
        onOpenAddGoal={() => setAddGoalOpen(true)}
        onOpenAlerts={() => setAlertsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onQuickSyncProfile={() => void handleQuickSyncProfile()}
      />
    </div>
  );
}

export function App() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id' | 'leaving'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id, leaving: false }]);
    setTimeout(() => {
      setToasts((prev) => prev.map((tItem) => (tItem.id === id ? { ...tItem, leaving: true } : tItem)));
    }, 4700);
    setTimeout(() => {
      setToasts((prev) => prev.filter((tItem) => tItem.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((tItem) => tItem.id !== id));
  }, []);

  const tracker = useTrackerState();
  const lang = tracker.state?.settings.language === 'en' ? 'en' : 'de';

  return (
    <I18nProvider lang={lang}>
      <AppInner {...tracker} toasts={toasts} pushToast={pushToast} dismissToast={dismissToast} />
    </I18nProvider>
  );
}

export default App;
