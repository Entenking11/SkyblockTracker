import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Pickaxe, RefreshCw, Volume2 } from 'lucide-react';
import type { AppSettings, ProfileSyncStatus, SkyBlockProfileSummary } from '@skyblock-tracker/shared';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import type { ThemeControls } from '../theme';
import { playForgeReadyChime, sendDesktopNotification } from '../utils/rarity';
import { AppearancePicker } from './AppearancePicker';

interface OnboardingWizardProps {
  theme: ThemeControls;
  settings: AppSettings;
  profileSyncStatus?: ProfileSyncStatus;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRefreshState: () => Promise<void>;
  onComplete: () => Promise<void>;
}

type WizardStepId = 'language' | 'look' | 'profile' | 'forge' | 'app';

const INPUT_CLASS =
  'h-10 px-3 rounded-lg bg-sky-bg text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/60';

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  children,
}: {
  label: React.ReactNode;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="text-sm text-slate-200">{label}</div>
        {hint && <div className="text-xs text-slate-400">{hint}</div>}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        {children}
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="w-4 h-4 accent-teal-500 cursor-pointer"
        />
      </div>
    </div>
  );
}

export function OnboardingWizard({
  theme,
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
  const shouldSkipForgeStep = isProfileLinked && syncedQuickForge !== null && settings.unlockedForgeSlots >= 7;

  const visibleSteps: WizardStepId[] = shouldSkipForgeStep
    ? ['language', 'look', 'profile', 'app']
    : ['language', 'look', 'profile', 'forge', 'app'];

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
      const status = await api.syncSkyBlockProfile({ ...override, syncMode: settings.skyblockSyncMode });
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

  const linkProfile = async (uuid: string, username: string, profile: SkyBlockProfileSummary) => {
    await onUpdateSettings({
      skyblockUsername: username,
      skyblockUuid: uuid,
      skyblockProfileId: profile.profileId,
      skyblockProfileName: profile.profileName,
      skyblockProfileGameMode: profile.gameMode ?? '',
      skyblockAutoSync: true,
    });
    void runProfileSync({
      uuid,
      username,
      profileId: profile.profileId,
      profileName: profile.profileName,
      profileGameMode: profile.gameMode ?? '',
    });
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
      if (preferred) await linkProfile(res.uuid, res.username, preferred);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : t.app.profileSyncError);
    } finally {
      setLoadingProfiles(false);
    }
  };

  const handleSelectProfile = async (profileId: string) => {
    const picked = loadedProfiles.find((p) => p.profileId === profileId);
    if (!picked) return;
    await linkProfile(loadedUuid || settings.skyblockUuid, mcUsername.trim() || settings.skyblockUsername, picked);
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
      if (settings.notificationSound) playForgeReadyChime(settings.notificationSoundPreset, settings.notificationSoundVolume);
      setNotifyFeedback(t.settings.notifyTestSuccess);
    } else {
      setNotifyFeedback(res.reason === 'denied' ? t.settings.notifyDenied : t.settings.notifyUnsupported);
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

  const stepLabel: Record<WizardStepId, string> = {
    language: t.onboarding.steps.language,
    look: t.onboarding.steps.look,
    profile: t.onboarding.steps.profile,
    forge: t.onboarding.steps.forge,
    app: t.onboarding.steps.app,
  };

  const heading = (title: string, subtitle?: string) => (
    <div className="mb-5">
      <h2 className="text-2xl font-semibold text-slate-100">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-slate-400 max-w-prose">{subtitle}</p>}
    </div>
  );

  return (
    <div className="min-h-screen bg-sky-bg text-slate-100 flex flex-col isolate">
      <div className="app-backdrop" style={isElectron ? undefined : { top: 0 }} aria-hidden="true" />
      {isElectron && <div className="h-[56px] shrink-0 bg-sky-surface electron-drag" />}

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10">
        <div className="panel w-full max-w-3xl shadow-2xl flex flex-col">
          {/* Header: who we are, where you are */}
          <div className="px-6 pt-6 pb-5 lg:px-8 lg:pt-7">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-lg bg-teal-500/15 inline-flex items-center justify-center shrink-0">
                <Pickaxe className="w-5 h-5 text-teal-300" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg font-semibold text-slate-100">{t.onboarding.welcomeTitle}</h1>
                <p className="text-sm text-slate-400">
                  {t.onboarding.stepOf(safeIdx + 1, visibleSteps.length)} · {stepLabel[currentStep]}
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${visibleSteps.length}, minmax(0, 1fr))` }}>
              {visibleSteps.map((sId, idx) => (
                <button
                  key={sId}
                  type="button"
                  disabled={idx > safeIdx}
                  onClick={() => setStepIndex(idx)}
                  aria-label={stepLabel[sId]}
                  aria-current={idx === safeIdx ? 'step' : undefined}
                  title={stepLabel[sId]}
                  className="py-1.5 group disabled:cursor-default"
                >
                  <span
                    className={`block h-1 rounded-full transition-colors duration-200 ${
                      idx <= safeIdx ? 'bg-teal-400' : 'bg-sky-hover'
                    } ${idx < safeIdx ? 'group-hover:bg-teal-300' : ''}`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Step content */}
          <div className="px-6 pb-6 lg:px-8 min-h-[320px]">
            {currentStep === 'language' && (
              <>
                {heading(t.onboarding.languageTitle, t.onboarding.languageSubtitle)}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {([
                    ['de', t.settings.langDe, t.onboarding.langDeDesc],
                    ['en', t.settings.langEn, t.onboarding.langEnDesc],
                  ] as const).map(([code, title, desc]) => {
                    const selected = lang === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => void onUpdateSettings({ language: code })}
                        className={`p-4 rounded-lg text-left transition-colors duration-150 ring-1 ${
                          selected ? 'bg-sky-selected ring-teal-400/70' : 'bg-sky-elevated ring-transparent hover:bg-sky-hover'
                        }`}
                      >
                        <span className="flex items-center justify-between">
                          <span className="text-base font-semibold text-slate-100">{title}</span>
                          {selected && <Check className="w-4 h-4 text-teal-300" aria-hidden="true" />}
                        </span>
                        <span className="mt-1 block text-sm text-slate-400">{desc}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {currentStep === 'look' && (
              <>
                {heading(t.onboarding.lookTitle, t.onboarding.lookSubtitle)}
                <AppearancePicker theme={theme} large />
              </>
            )}

            {currentStep === 'profile' && (
              <>
                {heading(t.onboarding.profileTitle, t.onboarding.profileSubtitle)}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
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
                      aria-label={t.settings.profileUsernamePlaceholder}
                      className={`flex-1 ${INPUT_CLASS}`}
                    />
                    <button
                      type="button"
                      disabled={loadingProfiles || !mcUsername.trim()}
                      onClick={() => void handleLoadProfiles()}
                      className="btn-primary h-10"
                    >
                      {loadingProfiles && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                      {loadingProfiles ? t.settings.profileLoadingBtn : t.settings.profileLoadBtn}
                    </button>
                  </div>

                  {loadedProfiles.length > 0 && (
                    <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-sky-elevated">
                      <span className="text-sm text-slate-300">{t.settings.profileSelectLabel}</span>
                      <select
                        value={settings.skyblockProfileId}
                        onChange={(e) => void handleSelectProfile(e.target.value)}
                        className="h-9 px-3 rounded-lg bg-sky-bg text-sm text-slate-100 min-w-[200px] focus:outline-none focus:ring-2 focus:ring-teal-500/60"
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
                    <div className="flex items-center gap-2 text-sm px-4 py-2.5 rounded-lg bg-teal-500/10 text-teal-200">
                      <RefreshCw className={`w-4 h-4 ${syncingProfile ? 'animate-spin' : ''}`} aria-hidden="true" />
                      {syncingProfile
                        ? t.onboarding.profileSyncingNote
                        : t.onboarding.profileSyncedNote(
                            `${settings.skyblockUsername || mcUsername} · ${settings.skyblockProfileName || 'SkyBlock'}`
                          )}
                    </div>
                  )}

                  {profileError && (
                    <div className="text-sm px-4 py-2.5 rounded-lg bg-rose-500/10 text-rose-200">{profileError}</div>
                  )}

                  <button type="button" onClick={() => void handleSkipAccount()} className="btn-ghost -ml-2.5">
                    {t.onboarding.continueWithoutAccount}
                  </button>
                </div>
              </>
            )}

            {currentStep === 'forge' && (
              <>
                {heading(
                  t.onboarding.forgeTitle,
                  isProfileLinked && syncedQuickForge !== null
                    ? t.onboarding.forgeSubtitleSynced(syncedQuickForge)
                    : t.onboarding.forgeSubtitleManual
                )}
                <div className="rounded-lg bg-sky-elevated px-4 divide-y divide-sky-border/70">
                  <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="text-sm text-slate-200">{t.settings.unlockedSlotsLabel}</span>
                    <div className="inline-flex p-0.5 rounded-lg bg-sky-bg" role="radiogroup" aria-label={t.settings.unlockedSlotsLabel}>
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => {
                        const active = settings.unlockedForgeSlots === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => void onUpdateSettings({ unlockedForgeSlots: n })}
                            className={`w-9 h-8 rounded-md text-sm font-semibold tabular-nums transition-colors duration-150 ${
                              active ? 'bg-accent text-accent-on' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {(!isProfileLinked || syncedQuickForge === null) && (
                    <div className="py-3 space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-200">{t.settings.quickForgeLabel}</span>
                        <span className="font-semibold text-teal-300 tabular-nums">
                          {t.settings.quickForgeLevel(settings.quickForgeLevel, formatQfPct(settings.quickForgeLevel))}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={20}
                        value={settings.quickForgeLevel}
                        onChange={(e) => void onUpdateSettings({ quickForgeLevel: Number(e.target.value) })}
                        aria-label={t.settings.quickForgeLabel}
                        className="w-full sky-slider"
                      />
                    </div>
                  )}
                </div>
              </>
            )}

            {currentStep === 'app' && (
              <>
                {heading(t.onboarding.appTitle, t.onboarding.appSubtitle)}
                <div className="rounded-lg bg-sky-elevated px-4 divide-y divide-sky-border/70">
                  <ToggleRow
                    label={t.settings.notificationsRowLabel}
                    checked={settings.notificationsEnabled}
                    onChange={(v) => void onUpdateSettings({ notificationsEnabled: v })}
                  >
                    <button type="button" onClick={() => void handleTestNotification()} className="btn-ghost h-8 min-h-0">
                      {t.settings.testNotificationBtn}
                    </button>
                  </ToggleRow>
                  <ToggleRow
                    label={
                      <span className="inline-flex items-center gap-1.5">
                        {t.settings.soundLabel}
                        <button
                          type="button"
                          onClick={() => playForgeReadyChime(settings.notificationSoundPreset, settings.notificationSoundVolume)}
                          title={t.settings.previewSoundTitle}
                          aria-label={t.settings.previewSoundTitle}
                          className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-sky-hover"
                        >
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </span>
                    }
                    checked={settings.notificationSound}
                    onChange={(v) => void onUpdateSettings({ notificationSound: v })}
                  />
                  {isElectron && (
                    <ToggleRow
                      label={t.settings.minimizeToTrayLabel}
                      hint={t.settings.minimizeToTrayHint}
                      checked={settings.minimizeToTrayOnClose}
                      onChange={(v) => void onUpdateSettings({ minimizeToTrayOnClose: v })}
                    />
                  )}
                  {isProfileLinked && (
                    <ToggleRow
                      label={t.settings.profileAutoSyncLabel}
                      checked={Boolean(settings.skyblockAutoSync)}
                      onChange={(v) => void onUpdateSettings({ skyblockAutoSync: v })}
                    />
                  )}
                </div>
                {notifyFeedback && <p className="mt-3 text-sm text-teal-200" role="status">{notifyFeedback}</p>}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 lg:px-8 border-t border-sky-border/70 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={isFirstStep || finishing}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className={`btn-ghost ${isFirstStep ? 'invisible' : ''}`}
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              {t.onboarding.backBtn}
            </button>
            {isLastStep ? (
              <button type="button" disabled={finishing} onClick={() => void handleFinish()} className="btn-primary h-10 px-5">
                {finishing ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="w-4 h-4" aria-hidden="true" />
                )}
                {finishing ? t.onboarding.finishingBtn : t.onboarding.finishBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(visibleSteps.length - 1, i + 1))}
                className="btn-primary h-10 px-5"
              >
                {t.onboarding.nextBtn}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
