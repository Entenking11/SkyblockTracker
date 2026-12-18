import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  Flame,
  Globe,
  Loader2,
  Pickaxe,
  RefreshCw,
  UserCheck,
  Volume2,
} from 'lucide-react';
import type {
  AppSettings,
  ProfileSyncStatus,
  SkyBlockProfileSummary,
} from '@skyblock-tracker/shared';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { playForgeReadyChime, sendDesktopNotification } from '../utils/rarity';

interface OnboardingWizardProps {
  settings: AppSettings;
  profileSyncStatus?: ProfileSyncStatus;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRefreshState: () => Promise<void>;
  onComplete: () => Promise<void>;
}

type WizardStepId = 'language' | 'profile' | 'forge' | 'app';

export function OnboardingWizard({
  settings,
  profileSyncStatus,
  onUpdateSettings,
  onRefreshState,
  onComplete,
}: OnboardingWizardProps) {
  const { lang, t, formatQfPct } = useI18n();
  const isElectron = Boolean(window.skyblockDesktop?.isElectron);

  const [stepIndex, setStepIndex] = useState(0);
  const [mcUsername, setMcUsername] = useState(settings.skyblockUsername || '');
  const [loadedUuid, setLoadedUuid] = useState(settings.skyblockUuid || '');
  const [loadedProfiles, setLoadedProfiles] = useState<SkyBlockProfileSummary[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [notifyFeedback, setNotifyFeedback] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const isProfileLinked = Boolean(settings.skyblockUuid && settings.skyblockProfileId);
  const syncedQuickForge = profileSyncStatus?.syncedQuickForgeLevel ?? null;
  const shouldSkipForgeStep =
    isProfileLinked && syncedQuickForge !== null && settings.unlockedForgeSlots >= 7;

  const visibleSteps: WizardStepId[] = shouldSkipForgeStep
    ? ['language', 'profile', 'app']
    : ['language', 'profile', 'forge', 'app'];

  const safeIdx = Math.min(stepIndex, visibleSteps.length - 1);
  const currentStep = visibleSteps[safeIdx];
  const isFirstStep = safeIdx === 0;
  const isLastStep = safeIdx === visibleSteps.length - 1;

  useEffect(() => {
    if (!notifyFeedback) return;
    const timer = setTimeout(() => setNotifyFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [notifyFeedback]);

  const runProfileSync = async (override: {
    uuid: string;
    username: string;
    profileId: string;
    profileName: string;
    profileGameMode: string;
  }) => {
    setSyncingProfile(true);
    setProfileError(null);
    try {
      const status = await api.syncSkyBlockProfile({
        uuid: override.uuid,
        username: override.username,
        profileId: override.profileId,
        profileName: override.profileName,
        profileGameMode: override.profileGameMode,
        syncMode: settings.skyblockSyncMode,
      });
      await onRefreshState();
      if (status.lastProfileSyncStatus === 'error' && status.lastProfileSyncMessage) {
        setProfileError(status.lastProfileSyncMessage);
      }
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : t.app.profileSyncError);
    } finally {
      setSyncingProfile(false);
    }
  };

  const handleLoadProfiles = async () => {
    if (!mcUsername.trim()) return;
    setLoadingProfiles(true);
    setProfileError(null);
    try {
      const res = await api.lookupSkyBlockProfiles(mcUsername);
      setMcUsername(res.username);
      setLoadedUuid(res.uuid);
      setLoadedProfiles(res.profiles);
      const preferred = res.profiles.find((p) => p.selected) ?? res.profiles[0];
      if (preferred) {
        await onUpdateSettings({
          skyblockUsername: res.username,
          skyblockUuid: res.uuid,
          skyblockProfileId: preferred.profileId,
          skyblockProfileName: preferred.profileName,
          skyblockProfileGameMode: preferred.gameMode ?? '',
          skyblockAutoSync: true,
        });
        void runProfileSync({
          uuid: res.uuid,
          username: res.username,
          profileId: preferred.profileId,
          profileName: preferred.profileName,
          profileGameMode: preferred.gameMode ?? '',
        });
      }
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : t.app.profileSyncError);
    } finally {
      setLoadingProfiles(false);
    }
  };

  const handleSelectProfile = async (profileId: string) => {
    const picked = loadedProfiles.find((p) => p.profileId === profileId);
    if (!picked) return;
    const uuid = loadedUuid || settings.skyblockUuid;
    const username = mcUsername.trim() || settings.skyblockUsername;
    await onUpdateSettings({
      skyblockUsername: username,
      skyblockUuid: uuid,
      skyblockProfileId: picked.profileId,
      skyblockProfileName: picked.profileName,
      skyblockProfileGameMode: picked.gameMode ?? '',
      skyblockAutoSync: true,
    });
    void runProfileSync({
      uuid,
      username,
      profileId: picked.profileId,
      profileName: picked.profileName,
      profileGameMode: picked.gameMode ?? '',
    });
  };

  const handleSkipAccount = async () => {
    if (isProfileLinked) {
      await onUpdateSettings({
        skyblockUuid: '',
        skyblockProfileId: '',
        skyblockProfileName: '',
        skyblockProfileGameMode: '',
        skyblockAutoSync: false,
      });
    }
    setLoadedProfiles([]);
    setProfileError(null);
    setStepIndex(Math.min(visibleSteps.length - 1, safeIdx + 1));
  };

  const handleTestNotification = async () => {
    const res = await sendDesktopNotification(t.settings.notifyTestTitle, t.settings.notifyTestSentBody, {
      silent: settings.notificationSound,
    });
    if (res.ok) {
      if (settings.notificationSound) {
        playForgeReadyChime(settings.notificationSoundPreset, settings.notificationSoundVolume);
      }
      setNotifyFeedback(t.settings.notifyTestSuccess);
    } else if (res.reason === 'denied') {
      setNotifyFeedback(t.settings.notifyDenied);
    } else {
      setNotifyFeedback(t.settings.notifyUnsupported);
    }
  };

  const handleFinish = async () => {
    setFinishing(true);
    try {
      await onComplete();
    } finally {
      setFinishing(false);
    }
  };

  const stepMeta: Record<WizardStepId, { label: string; icon: typeof Globe }> = {
    language: { label: t.onboarding.steps.language, icon: Globe },
    profile: { label: t.onboarding.steps.profile, icon: UserCheck },
    forge: { label: t.onboarding.steps.forge, icon: Flame },
    app: { label: t.onboarding.steps.app, icon: Bell },
  };

  return (
    <div className="min-h-screen bg-sky-bg text-slate-100 flex flex-col">
      {isElectron && (
        <div className="h-[56px] px-4 flex items-center bg-sky-surface border-b border-sky-border electron-drag shrink-0" />
      )}

      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10">
        <div className="w-full max-w-2xl lg:max-w-3xl xl:max-w-4xl rounded-2xl border border-sky-border bg-sky-surface shadow-2xl overflow-hidden flex flex-col">
          {/* Wizard Header + Step Indicator */}
          <div className="px-6 pt-5 pb-4 lg:px-8 lg:pt-7 lg:pb-6 border-b border-sky-border bg-sky-surface space-y-4 lg:space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 lg:gap-4">
                <div className="w-9 h-9 lg:w-12 lg:h-12 rounded-xl bg-teal-500/15 border border-teal-500/35 flex items-center justify-center shrink-0">
                  <Pickaxe className="w-5 h-5 lg:w-6 lg:h-6 text-teal-400" />
                </div>
                <div>
                  <h1 className="text-lg lg:text-2xl font-bold text-slate-100">{t.onboarding.welcomeTitle}</h1>
                  <p className="text-xs lg:text-sm text-slate-400">
                    {t.onboarding.stepOf(safeIdx + 1, visibleSteps.length)}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-2 lg:gap-3" style={{ gridTemplateColumns: `repeat(${visibleSteps.length}, minmax(0, 1fr))` }}>
              {visibleSteps.map((sId, idx) => {
                const Icon = stepMeta[sId].icon;
                const isCurrent = idx === safeIdx;
                const isDone = idx < safeIdx;
                return (
                  <button
                    key={sId}
                    type="button"
                    onClick={() => idx <= safeIdx && setStepIndex(idx)}
                    disabled={idx > safeIdx}
                    className={`flex items-center gap-2 lg:gap-2.5 px-3 py-2 lg:px-4 lg:py-2.5 rounded-xl border text-left transition ${
                      isCurrent
                        ? 'bg-teal-500/15 border-teal-500/50 text-teal-200'
                        : isDone
                          ? 'bg-sky-bg border-emerald-500/35 text-emerald-300 hover:border-emerald-500/55 cursor-pointer'
                          : 'bg-sky-bg/60 border-sky-border text-slate-500 cursor-default'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 lg:w-6 lg:h-6 rounded-full flex items-center justify-center text-[11px] lg:text-xs font-bold shrink-0 ${
                        isCurrent
                          ? 'bg-teal-500 text-slate-950'
                          : isDone
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'bg-white/[0.06] text-slate-400'
                      }`}
                    >
                      {isDone ? <Check className="w-3 h-3 lg:w-3.5 lg:h-3.5" /> : idx + 1}
                    </span>
                    <Icon className="w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0 hidden sm:inline" />
                    <span className="text-xs lg:text-sm font-semibold truncate">{stepMeta[sId].label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step Content */}
          <div className="p-6 lg:p-8 space-y-5 lg:space-y-6 min-h-[270px] lg:min-h-[340px]">
            {currentStep === 'language' && (
              <div className="space-y-4 lg:space-y-5">
                <div>
                  <h2 className="text-xl lg:text-2xl xl:text-[26px] font-bold text-slate-100">{t.onboarding.languageTitle}</h2>
                  <p className="text-sm lg:text-base text-slate-400 mt-1">{t.onboarding.languageSubtitle}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:gap-4 pt-1">
                  {([
                    ['de', t.settings.langDe, t.onboarding.langDeDesc],
                    ['en', t.settings.langEn, t.onboarding.langEnDesc],
                  ] as const).map(([code, title, desc]) => {
                    const selected = lang === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => void onUpdateSettings({ language: code })}
                        className={`p-4 lg:p-6 rounded-xl border text-left transition space-y-1.5 lg:space-y-2 ${
                          selected
                            ? 'bg-teal-500/15 border-teal-500/60'
                            : 'bg-sky-bg border-sky-border hover:border-sky-border-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-base lg:text-lg font-bold text-slate-100">{title}</span>
                          {selected && <Check className="w-4 h-4 lg:w-5 lg:h-5 text-teal-400" />}
                        </div>
                        <p className="text-xs lg:text-sm text-slate-400 leading-relaxed">{desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {currentStep === 'profile' && (
              <div className="space-y-4 lg:space-y-5">
                <div>
                  <h2 className="text-xl lg:text-2xl xl:text-[26px] font-bold text-slate-100">{t.onboarding.profileTitle}</h2>
                  <p className="text-sm lg:text-base text-slate-400 mt-1">{t.onboarding.profileSubtitle}</p>
                </div>

                <div className="space-y-3 lg:space-y-4">
                  <div className="flex items-center gap-2 lg:gap-3">
                    <input
                      autoFocus
                      type="text"
                      value={mcUsername}
                      onChange={(e) => setMcUsername(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleLoadProfiles();
                        }
                      }}
                      placeholder={t.settings.profileUsernamePlaceholder}
                      className="flex-1 px-3.5 py-2.5 lg:px-4 lg:py-3 rounded-xl bg-sky-bg border border-sky-border text-base lg:text-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                    />
                    <button
                      type="button"
                      disabled={loadingProfiles || !mcUsername.trim()}
                      onClick={() => void handleLoadProfiles()}
                      className="px-4 py-2.5 lg:px-5 lg:py-3 rounded-xl text-sm lg:text-base font-semibold bg-teal-600 hover:bg-teal-500 text-accent-on disabled:opacity-45 transition shrink-0 inline-flex items-center gap-2"
                    >
                      {loadingProfiles && <Loader2 className="w-4 h-4 animate-spin" />}
                      {loadingProfiles ? t.settings.profileLoadingBtn : t.settings.profileLoadBtn}
                    </button>
                  </div>

                  {loadedProfiles.length > 0 && (
                    <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5 lg:py-3.5 rounded-xl bg-sky-bg border border-sky-border">
                      <span className="text-sm lg:text-base font-medium text-slate-300">{t.settings.profileSelectLabel}</span>
                      <select
                        value={settings.skyblockProfileId}
                        onChange={(e) => void handleSelectProfile(e.target.value)}
                        className="px-3 py-1.5 lg:px-3.5 lg:py-2 rounded-lg bg-sky-surface border border-sky-border text-sm lg:text-base text-slate-100 min-w-[200px] lg:min-w-[240px]"
                      >
                        {loadedProfiles.map((p) => (
                          <option key={p.profileId} value={p.profileId}>
                            {p.profileName}
                            {p.gameMode ? ` (${p.gameMode})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {(syncingProfile || isProfileLinked) && (
                    <div className="flex items-center gap-2 text-xs lg:text-sm px-3.5 py-2.5 lg:px-4 lg:py-3 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-200">
                      <RefreshCw className={`w-3.5 h-3.5 lg:w-4 lg:h-4 ${syncingProfile ? 'animate-spin' : ''}`} />
                      <span>
                        {syncingProfile
                          ? t.onboarding.profileSyncingNote
                          : t.onboarding.profileSyncedNote(
                              `${settings.skyblockUsername || mcUsername} · ${settings.skyblockProfileName || 'SkyBlock'}`
                            )}
                      </span>
                    </div>
                  )}

                  {profileError && (
                    <div className="text-xs lg:text-sm px-3.5 py-2.5 lg:px-4 lg:py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200">
                      {profileError}
                    </div>
                  )}
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => void handleSkipAccount()}
                    className="text-xs lg:text-sm text-slate-400 hover:text-slate-200 underline underline-offset-4 transition"
                  >
                    {t.onboarding.continueWithoutAccount}
                  </button>
                </div>
              </div>
            )}

            {currentStep === 'forge' && (
              <div className="space-y-5 lg:space-y-6">
                <div>
                  <h2 className="text-xl lg:text-2xl xl:text-[26px] font-bold text-slate-100">{t.onboarding.forgeTitle}</h2>
                  <p className="text-sm lg:text-base text-slate-400 mt-1">
                    {isProfileLinked && syncedQuickForge !== null
                      ? t.onboarding.forgeSubtitleSynced(syncedQuickForge)
                      : t.onboarding.forgeSubtitleManual}
                  </p>
                </div>

                <div className="rounded-xl bg-sky-bg border border-sky-border p-4 lg:p-6 space-y-4 lg:space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm lg:text-base font-medium text-slate-200">{t.settings.unlockedSlotsLabel}</span>
                    <div className="flex items-center gap-1.5 lg:gap-2">
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => void onUpdateSettings({ unlockedForgeSlots: n })}
                          className={`w-8 h-8 lg:w-10 lg:h-10 rounded-lg text-sm lg:text-base font-semibold border transition ${
                            settings.unlockedForgeSlots === n
                              ? 'bg-teal-600 text-accent-on border-teal-500'
                              : 'bg-sky-surface text-slate-300 border-sky-border hover:border-slate-500'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(!isProfileLinked || syncedQuickForge === null) && (
                    <div className="pt-3 lg:pt-4 border-t border-sky-border space-y-2 lg:space-y-3">
                      <div className="flex items-center justify-between text-sm lg:text-base">
                        <span className="font-medium text-slate-200">{t.settings.quickForgeLabel}</span>
                        <span className="font-semibold text-teal-300 tabular-nums text-xs lg:text-sm">
                          {t.settings.quickForgeLevel(
                            settings.quickForgeLevel,
                            formatQfPct(settings.quickForgeLevel)
                          )}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={20}
                        value={settings.quickForgeLevel}
                        onChange={(e) => void onUpdateSettings({ quickForgeLevel: Number(e.target.value) })}
                        className="w-full sky-slider"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {currentStep === 'app' && (
              <div className="space-y-4 lg:space-y-5">
                <div>
                  <h2 className="text-xl lg:text-2xl xl:text-[26px] font-bold text-slate-100">{t.onboarding.appTitle}</h2>
                  <p className="text-sm lg:text-base text-slate-400 mt-1">{t.onboarding.appSubtitle}</p>
                </div>

                {notifyFeedback && (
                  <div className="text-xs lg:text-sm text-teal-200 bg-teal-500/10 border border-teal-500/30 rounded-lg px-3 py-1.5 lg:px-4 lg:py-2">
                    {notifyFeedback}
                  </div>
                )}

                <div className="rounded-xl bg-sky-bg border border-sky-border px-4 lg:px-6 py-2 divide-y divide-sky-border/70">
                  <div className="flex items-center justify-between gap-3 py-3 lg:py-4">
                    <span className="flex items-center gap-2 lg:gap-2.5 text-sm lg:text-base text-slate-200">
                      <Bell className="w-4 h-4 lg:w-5 lg:h-5 text-amber-400" />
                      {t.settings.notificationsRowLabel}
                    </span>
                    <div className="flex items-center gap-2.5 lg:gap-3">
                      <button
                        type="button"
                        onClick={() => void handleTestNotification()}
                        className="px-2.5 py-1 lg:px-3.5 lg:py-1.5 rounded-md text-xs lg:text-sm bg-sky-elevated hover:bg-sky-hover text-teal-200 border border-teal-500/35 transition"
                      >
                        {t.settings.testNotificationBtn}
                      </button>
                      <input
                        type="checkbox"
                        checked={settings.notificationsEnabled}
                        onChange={(e) => void onUpdateSettings({ notificationsEnabled: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-3 lg:py-4">
                    <div className="flex items-center gap-1.5 lg:gap-2 text-sm lg:text-base text-slate-200">
                      <button
                        type="button"
                        onClick={() =>
                          playForgeReadyChime(settings.notificationSoundPreset, settings.notificationSoundVolume)
                        }
                        title={t.settings.previewSoundTitle}
                        aria-label={t.settings.previewSoundTitle}
                        className="p-1 -ml-1 rounded-md text-teal-400 hover:text-teal-200 hover:bg-teal-500/15 transition"
                      >
                        <Volume2 className="w-4 h-4 lg:w-5 lg:h-5" />
                      </button>
                      <span>{t.settings.soundLabel}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.notificationSound}
                      onChange={(e) => void onUpdateSettings({ notificationSound: e.target.checked })}
                      className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                    />
                  </div>

                  <label className="flex items-center justify-between gap-3 py-3 lg:py-4 cursor-pointer">
                    <div>
                      <div className="text-sm lg:text-base text-slate-200">{t.settings.minimizeToTrayLabel}</div>
                      <div className="text-xs lg:text-sm text-slate-400">{t.settings.minimizeToTrayHint}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.minimizeToTrayOnClose}
                      onChange={(e) => void onUpdateSettings({ minimizeToTrayOnClose: e.target.checked })}
                      className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                    />
                  </label>

                  {isProfileLinked && (
                    <label className="flex items-center justify-between gap-3 py-3 lg:py-4 cursor-pointer">
                      <span className="text-sm lg:text-base text-slate-200">{t.settings.profileAutoSyncLabel}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(settings.skyblockAutoSync)}
                        onChange={(e) => void onUpdateSettings({ skyblockAutoSync: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Wizard Footer */}
          <div className="px-6 py-4 lg:px-8 lg:py-5 border-t border-sky-border bg-sky-surface flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={isFirstStep || finishing}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className={`inline-flex items-center gap-1.5 px-4 py-2 lg:px-5 lg:py-2.5 rounded-xl text-sm lg:text-base font-medium border transition ${
                isFirstStep
                  ? 'opacity-0 pointer-events-none border-transparent'
                  : 'bg-sky-elevated hover:bg-sky-hover border-sky-border text-slate-200'
              }`}
            >
              <ArrowLeft className="w-4 h-4 lg:w-5 lg:h-5" />
              {t.onboarding.backBtn}
            </button>

            {isLastStep ? (
              <button
                type="button"
                disabled={finishing}
                onClick={() => void handleFinish()}
                className="inline-flex items-center gap-2 px-5 py-2.5 lg:px-6 lg:py-3 rounded-xl text-sm lg:text-base font-semibold bg-emerald-600 hover:bg-emerald-500 text-accent-on disabled:opacity-50 transition"
              >
                {finishing ? <Loader2 className="w-4 h-4 lg:w-5 lg:h-5 animate-spin" /> : <Check className="w-4 h-4 lg:w-5 lg:h-5" />}
                {finishing ? t.onboarding.finishingBtn : t.onboarding.finishBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(visibleSteps.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 lg:px-6 lg:py-3 rounded-xl text-sm lg:text-base font-semibold bg-teal-600 hover:bg-teal-500 text-accent-on transition"
              >
                <span>{t.onboarding.nextBtn}</span>
                <ArrowRight className="w-4 h-4 lg:w-5 lg:h-5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
