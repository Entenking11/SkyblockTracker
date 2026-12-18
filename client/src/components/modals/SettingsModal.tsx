import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bell, ChevronRight, Download, Globe, RefreshCw, SunMoon, Trash2, Upload, UserCheck, Volume2, X } from 'lucide-react';
import type {
  AppSettings,
  BackupPayload,
  NotificationSoundPreset,
  ProfileSyncMode,
  ProfileSyncStatus,
  SkyBlockProfileSummary,
  SyncStatus,
  WikiSyncInterval,
} from '@skyblock-tracker/shared';
import { api } from '../../api/client';
import type { DesktopUpdateState } from '../../global';
import { useI18n } from '../../i18n/I18nContext';
import { playForgeReadyChime, sendDesktopNotification } from '../../utils/rarity';
import { ACCENT_OPTIONS, ACCENT_SWATCH, type AccentPreference, type ThemePreference } from '../../theme';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  syncStatus: SyncStatus;
  profileSyncStatus?: ProfileSyncStatus;
  updateState?: DesktopUpdateState | null;
  onCheckForUpdates?: () => Promise<void>;
  onQuitAndInstall?: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRefreshState: () => Promise<void>;
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  accent: AccentPreference;
  onChangeAccent: (accent: AccentPreference) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  settings,
  syncStatus,
  profileSyncStatus,
  updateState,
  onCheckForUpdates,
  onQuitAndInstall,
  onUpdateSettings,
  onRefreshState,
  themePreference,
  onChangeTheme,
  accent,
  onChangeAccent,
  onClose,
}: SettingsModalProps) {
  const { lang, t, formatQfPct, formatTotalQfPct } = useI18n();
  const isElectron = Boolean(window.skyblockDesktop?.isElectron);
  const [syncing, setSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmResetPool, setConfirmResetPool] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [manualUpdateChecked, setManualUpdateChecked] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // SkyBlock profile sync local form state (NO API key needed)
  const [mcUsername, setMcUsername] = useState(settings.skyblockUsername || '');
  const [loadedUuid, setLoadedUuid] = useState(settings.skyblockUuid || '');
  const [loadedProfiles, setLoadedProfiles] = useState<SkyBlockProfileSummary[]>(() =>
    settings.skyblockProfileId
      ? [
          {
            profileId: settings.skyblockProfileId,
            profileName: settings.skyblockProfileName || 'SkyBlock',
            gameMode: null,
            selected: true,
          },
        ]
      : []
  );
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [profileSyncing, setProfileSyncing] = useState(false);
  const [profileLookupError, setProfileLookupError] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = setTimeout(() => setStatusMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [statusMessage]);

  useEffect(() => {
    if (!open) return;
    setEditingProfile(false);
    setManualUpdateChecked(false);
    setMcUsername(settings.skyblockUsername || '');
    setLoadedUuid(settings.skyblockUuid || '');
    setProfileLookupError(null);
    if (settings.skyblockProfileId) {
      setLoadedProfiles((prev) =>
        prev.some((p) => p.profileId === settings.skyblockProfileId)
          ? prev
          : [
              {
                profileId: settings.skyblockProfileId,
                profileName: settings.skyblockProfileName || 'SkyBlock',
                gameMode: settings.skyblockProfileGameMode || null,
                selected: true,
              },
            ]
      );
    }
  }, [
    open,
    settings.skyblockUsername,
    settings.skyblockUuid,
    settings.skyblockProfileId,
    settings.skyblockProfileName,
    settings.skyblockProfileGameMode,
  ]);

  useEffect(() => {
    if (!open || confirmResetPool || Boolean(pendingBackup)) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, confirmResetPool, pendingBackup, onClose]);

  if (!open) return null;

  const handleSyncNow = async () => {
    setSyncing(true);
    setStatusMessage(null);
    try {
      const res = await api.syncWikiNow();
      await onRefreshState();
      setStatusMessage(res.lastWikiSyncMessage ?? t.settings.syncDoneFallback);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : t.settings.syncFailedFallback);
    } finally {
      setSyncing(false);
    }
  };

  const handleRequestNotifications = async () => {
    const res = await sendDesktopNotification(t.settings.notifyTestTitle, t.settings.notifyTestBody, { silent: false });
    if (res.ok) {
      await onUpdateSettings({ notificationsEnabled: true });
      setStatusMessage(t.settings.notifyTestSuccess);
    } else if (res.reason === 'denied') {
      setStatusMessage(t.settings.notifyDenied);
    } else {
      setStatusMessage(t.settings.notifyUnsupported);
    }
  };

  const handleTestNotification = async () => {
    const res = await sendDesktopNotification(t.settings.notifyTestTitle, t.settings.notifyTestSentBody, {
      silent: settings.notificationSound,
    });
    if (res.ok) {
      if (settings.notificationSound) {
        playForgeReadyChime(settings.notificationSoundPreset, settings.notificationSoundVolume);
      }
      setStatusMessage(t.settings.notifyTestSuccess);
    } else if (res.reason === 'denied') {
      setStatusMessage(t.settings.notifyDenied);
    } else {
      setStatusMessage(t.settings.notifyUnsupported);
    }
  };

  const handlePreviewSound = (preset = settings.notificationSoundPreset, volume = settings.notificationSoundVolume) => {
    playForgeReadyChime(preset, volume);
  };

  const handleSyncProfileNow = async (override?: {
    uuid?: string;
    username?: string;
    profileId?: string;
    profileName?: string;
    profileGameMode?: string;
  }) => {
    const activeUuid = override?.uuid ?? (loadedUuid || settings.skyblockUuid);
    const activeProfileId = override?.profileId ?? settings.skyblockProfileId;
    if (!activeUuid || !activeProfileId) return;
    setProfileSyncing(true);
    setProfileLookupError(null);
    try {
      const status = await api.syncSkyBlockProfile({
        uuid: activeUuid,
        username: override?.username ?? (mcUsername.trim() || settings.skyblockUsername),
        profileId: activeProfileId,
        profileName: override?.profileName ?? settings.skyblockProfileName,
        profileGameMode: override?.profileGameMode ?? settings.skyblockProfileGameMode,
        syncMode: settings.skyblockSyncMode,
      });
      await onRefreshState();
      if (status.lastProfileSyncStatus === 'error' && status.lastProfileSyncMessage) {
        setProfileLookupError(status.lastProfileSyncMessage);
      }
    } catch (err) {
      setProfileLookupError(err instanceof Error ? err.message : t.app.profileSyncError);
    } finally {
      setProfileSyncing(false);
    }
  };

  const handleLoadProfiles = async () => {
    if (!mcUsername.trim()) return;
    setLoadingProfiles(true);
    setProfileLookupError(null);
    try {
      const res = await api.lookupSkyBlockProfiles(mcUsername);
      setMcUsername(res.username);
      setLoadedUuid(res.uuid);
      setLoadedProfiles(res.profiles);
      const preferred =
        res.profiles.find((p) => p.profileId === settings.skyblockProfileId) ??
        res.profiles.find((p) => p.selected) ??
        res.profiles[0];
      if (preferred) {
        await onUpdateSettings({
          skyblockUsername: res.username,
          skyblockUuid: res.uuid,
          skyblockProfileId: preferred.profileId,
          skyblockProfileName: preferred.profileName,
          skyblockProfileGameMode: preferred.gameMode ?? '',
          skyblockAutoSync: true,
        });
        if (res.profiles.length === 1) {
          setEditingProfile(false);
        }
        // Automatically sync the resolved/primary profile immediately after loading player name
        void handleSyncProfileNow({
          uuid: res.uuid,
          username: res.username,
          profileId: preferred.profileId,
          profileName: preferred.profileName,
          profileGameMode: preferred.gameMode ?? '',
        });
      }
    } catch (err) {
      setProfileLookupError(err instanceof Error ? err.message : t.app.profileSyncError);
    } finally {
      setLoadingProfiles(false);
    }
  };

  const handleUnlinkProfile = async () => {
    setLoadedProfiles([]);
    setLoadedUuid('');
    setProfileLookupError(null);
    setEditingProfile(false);
    await onUpdateSettings({
      skyblockUuid: '',
      skyblockProfileId: '',
      skyblockProfileName: '',
      skyblockProfileGameMode: '',
      skyblockAutoSync: false,
    });
  };

  const handleExport = async () => {
    const payload = await api.exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skyblock-mining-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      setPendingBackup(parsed);
    } catch {
      setStatusMessage(t.settings.invalidBackupFile);
    }
  };

  const isProfileLinked = Boolean(settings.skyblockUuid && settings.skyblockProfileId);
  const lastSyncDate = profileSyncStatus?.lastProfileSyncAt ? new Date(profileSyncStatus.lastProfileSyncAt) : null;
  const lastSyncCompact = lastSyncDate
    ? lastSyncDate.toLocaleTimeString(lang === 'en' ? 'en-US' : 'de-DE', {
        hour: lang === 'en' ? 'numeric' : '2-digit',
        minute: '2-digit',
      })
    : t.settings.never;
  const lastSyncFull = lastSyncDate
    ? lastSyncDate.toLocaleString(lang === 'en' ? 'en-US' : 'de-DE')
    : t.settings.never;

  return (
    <>
      <div
        className={`fixed inset-x-0 bottom-0 ${isElectron ? 'top-[56px]' : 'top-0'} z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 electron-no-drag`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.settings.title}
          className="w-full max-w-xl max-h-full flex flex-col rounded-2xl bg-sky-surface shadow-2xl overflow-hidden electron-no-drag"
        >
          <div className="flex items-center justify-between pl-5 pr-3 pt-4 pb-1 shrink-0 electron-no-drag">
            <h3 className="text-lg font-semibold text-slate-100">{t.settings.title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.confirm.closeAria}
              className="btn-icon electron-no-drag"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 pb-4 pt-2 space-y-3 flex-1 min-h-0 overflow-y-auto">
            {statusMessage && (
              <div className="text-xs text-teal-200 bg-teal-500/10 border border-teal-500/30 rounded-lg px-3 py-1.5">
                {statusMessage}
              </div>
            )}

            {/* Allgemein & Desktop */}
            <section className="px-4 py-1.5 rounded-xl bg-sky-elevated">
              <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                <span className="flex items-center gap-2 text-sm text-slate-200">
                  <Globe className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  {t.settings.languageLabel}
                </span>
                <div className="inline-flex rounded-lg bg-sky-surface p-0.5">
                  {([
                    ['de', t.settings.langDe],
                    ['en', t.settings.langEn],
                  ] as const).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => void onUpdateSettings({ language: code })}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                        lang === code ? 'bg-sky-hover text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                <span className="flex items-center gap-2 text-sm text-slate-200">
                  <SunMoon className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  {t.settings.themeLabel}
                </span>
                <div className="inline-flex rounded-lg bg-sky-surface p-0.5" role="radiogroup" aria-label={t.settings.themeLabel}>
                  {(['system', 'dark', 'light'] as const).map((pref) => (
                    <button
                      key={pref}
                      type="button"
                      role="radio"
                      aria-checked={themePreference === pref}
                      onClick={() => onChangeTheme(pref)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors duration-150 ${
                        themePreference === pref ? 'bg-sky-hover text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t.settings.themeOptions[pref]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                <span className="text-sm text-slate-200 pl-6">{t.settings.accentLabel}</span>
                <div className="flex items-center gap-1" role="radiogroup" aria-label={t.settings.accentLabel}>
                  {ACCENT_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={accent === opt}
                      aria-label={t.settings.accentOptions[opt]}
                      title={t.settings.accentOptions[opt]}
                      onClick={() => onChangeAccent(opt)}
                      className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors duration-150 ${
                        accent === opt ? 'bg-sky-hover' : 'hover:bg-sky-hover'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full ${accent === opt ? 'ring-2 ring-offset-2 ring-offset-sky-hover ring-slate-300' : ''}`}
                        style={{ background: ACCENT_SWATCH[opt] }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label className="grid grid-cols-[1fr_auto] items-center gap-3 py-2 cursor-pointer">
                <div>
                  <div className="text-sm text-slate-200">{t.settings.minimizeToTrayLabel}</div>
                  <div className="text-[11px] text-slate-500">{t.settings.minimizeToTrayHint}</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.minimizeToTrayOnClose}
                  onChange={(e) => void onUpdateSettings({ minimizeToTrayOnClose: e.target.checked })}
                  className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                />
              </label>
            </section>

            {/* The Forge: only manual when no profile is linked (otherwise synced from HotM + mayor) */}
            {!settings.skyblockProfileId && (
            <section className="px-4 py-1.5 rounded-xl bg-sky-elevated">
              <div className="py-2 space-y-1.5">
                <div className="grid grid-cols-[1fr_auto] items-center gap-3 text-sm">
                  <span className="text-slate-200">{t.settings.quickForgeLabel}</span>
                  <span className="font-semibold text-teal-300 tabular-nums text-xs">
                    {t.settings.quickForgeLevel(settings.quickForgeLevel, formatQfPct(settings.quickForgeLevel))}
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

              <label className="grid grid-cols-[1fr_auto] items-center gap-3 py-2 cursor-pointer">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-200">{t.settings.coleLabel}</span>
                  <span className="text-[11px] text-teal-300 font-semibold tabular-nums">
                    ({t.settings.totalReductionPrefix} −{formatTotalQfPct(settings.quickForgeLevel, settings.moltenForgeActive)})
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.moltenForgeActive}
                  onChange={(e) => void onUpdateSettings({ moltenForgeActive: e.target.checked })}
                  className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                />
              </label>

              <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                <span className="text-sm text-slate-200">{t.settings.unlockedSlotsLabel}</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => void onUpdateSettings({ unlockedForgeSlots: n })}
                      className={`w-7 h-7 rounded-md text-xs font-semibold border transition ${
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
            </section>
            )}

            {/* Benachrichtigungen */}
            <section className="px-4 py-1.5 rounded-xl bg-sky-elevated">
              <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                <span className="flex items-center gap-2 text-sm text-slate-200">
                  <Bell className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  {t.settings.notificationsRowLabel}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTestNotification()}
                    className="px-2.5 py-1 rounded-md text-xs bg-sky-elevated hover:bg-sky-hover text-teal-200 border border-teal-500/35 transition"
                  >
                    {t.settings.testNotificationBtn}
                  </button>
                  {!isElectron && (
                    <button
                      type="button"
                      onClick={() => void handleRequestNotifications()}
                      className="px-2.5 py-1 rounded-md text-xs bg-sky-elevated hover:bg-sky-hover text-slate-200 border border-sky-border-strong"
                    >
                      {t.settings.permissionBtn}
                    </button>
                  )}
                  <input
                    type="checkbox"
                    checked={settings.notificationsEnabled}
                    onChange={(e) => void onUpdateSettings({ notificationsEnabled: e.target.checked })}
                    className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                <div className="flex items-center gap-1.5 text-sm text-slate-200">
                  <button
                    type="button"
                    onClick={() => handlePreviewSound()}
                    title={t.settings.previewSoundTitle}
                    aria-label={t.settings.previewSoundTitle}
                    className="p-1 -ml-1 rounded-md text-teal-400 hover:text-teal-200 hover:bg-teal-500/15 transition"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <label htmlFor="settings-sound-toggle" className="cursor-pointer select-none">
                    {t.settings.soundLabel}
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-md bg-sky-surface border border-sky-border p-0.5">
                    {(['chime', 'bell', 'anvil'] as NotificationSoundPreset[]).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          void onUpdateSettings({ notificationSoundPreset: preset });
                          handlePreviewSound(preset, settings.notificationSoundVolume);
                        }}
                        className={`px-2 py-0.5 rounded text-xs font-medium transition ${
                          settings.notificationSoundPreset === preset
                            ? 'bg-teal-500/25 text-teal-200'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {t.settings.soundPresets[preset]}
                      </button>
                    ))}
                  </div>
                  <input
                    id="settings-sound-toggle"
                    type="checkbox"
                    checked={settings.notificationSound}
                    onChange={(e) => void onUpdateSettings({ notificationSound: e.target.checked })}
                    className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 py-2">
                <span className="text-xs text-slate-400">{t.settings.soundVolumeLabel}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={settings.notificationSoundVolume}
                  onChange={(e) => void onUpdateSettings({ notificationSoundVolume: Number(e.target.value) })}
                  onPointerUp={(e) =>
                    handlePreviewSound(
                      settings.notificationSoundPreset,
                      Number((e.currentTarget as HTMLInputElement).value)
                    )
                  }
                  className="w-full sky-slider"
                />
                <span className="text-xs font-semibold text-teal-300 tabular-nums w-9 text-right">
                  {settings.notificationSoundVolume}%
                </span>
              </div>
            </section>

            {/* SkyBlock-Profil */}
            <section className="px-4 py-3 rounded-xl bg-sky-elevated space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  {t.settings.profileSyncSection}
                </h4>
                {settings.skyblockProfileId && !editingProfile && (
                  <span title={lastSyncFull} className="text-[11px] text-slate-500 tabular-nums">
                    {t.settings.lastSyncedLabel} {lastSyncCompact}
                  </span>
                )}
              </div>

              {settings.skyblockProfileId && !editingProfile ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-100 truncate">
                      {settings.skyblockUsername || 'SkyBlock'} · {settings.skyblockProfileName || 'SkyBlock'}
                      {settings.skyblockProfileGameMode ? ` (${settings.skyblockProfileGameMode})` : ''}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={profileSyncing}
                        onClick={() => void handleSyncProfileNow()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-accent-on disabled:opacity-45 transition"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${profileSyncing ? 'animate-spin' : ''}`} />
                        {profileSyncing ? t.settings.profileSyncingBtn : t.settings.profileSyncShortBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProfile(true)}
                        className="px-2 py-1 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-sky-surface border border-sky-border transition"
                      >
                        {t.settings.profileChangeBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUnlinkProfile()}
                        className="px-2 py-1 rounded-md text-xs text-slate-400 hover:text-rose-300 transition"
                      >
                        {t.settings.profileUnlinkBtn}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-0.5">
                    <label className="flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(settings.skyblockAutoSync)}
                        onChange={(e) => void onUpdateSettings({ skyblockAutoSync: e.target.checked })}
                        className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                      />
                      <span>{t.settings.profileAutoSyncSimpleLabel}</span>
                    </label>

                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-medium border ${
                        !settings.skyblockAutoSync || profileSyncStatus?.autoSyncMode === 'off'
                          ? 'bg-sky-surface border-sky-border text-slate-400'
                          : profileSyncStatus?.autoSyncMode === 'standby_5m'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      }`}
                    >
                      {!settings.skyblockAutoSync || profileSyncStatus?.autoSyncMode === 'off'
                        ? t.settings.profileStatusOff
                        : profileSyncStatus?.autoSyncMode === 'standby_5m'
                          ? t.settings.profileStatusStandby
                          : t.settings.profileStatusActive}
                    </span>
                  </div>

                  <details className="group pt-1.5 border-t border-sky-border/60">
                    <summary className="list-none cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 select-none">
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 transition-transform group-open:rotate-90" />
                      <span>{t.settings.profileAdvancedLabel}</span>
                    </summary>

                    <div className="mt-2.5 space-y-2.5 pl-1">
                      <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.skyblockAdaptiveAutoSync !== false}
                          disabled={!settings.skyblockAutoSync}
                          onChange={(e) =>
                            void onUpdateSettings({ skyblockAdaptiveAutoSync: e.target.checked })
                          }
                          className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500 disabled:opacity-45"
                        />
                        <span className={!settings.skyblockAutoSync ? 'opacity-50' : ''}>
                          {t.settings.profileAdaptiveAutoSyncLabel}
                        </span>
                      </label>

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-400">{t.settings.profileSyncModeLabel}</span>
                        <div className="inline-flex rounded-md bg-sky-surface border border-sky-border p-0.5">
                          {(['replace', 'max'] as ProfileSyncMode[]).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => void onUpdateSettings({ skyblockSyncMode: mode })}
                              className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                                settings.skyblockSyncMode === mode
                                  ? 'bg-teal-600 text-accent-on'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {t.settings.profileModesShort[mode]}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </details>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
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
                      className="flex-1 px-3 py-1.5 rounded-lg bg-sky-surface border border-sky-border text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                    />
                    <button
                      type="button"
                      disabled={loadingProfiles || !mcUsername.trim()}
                      onClick={() => void handleLoadProfiles()}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-elevated hover:bg-sky-hover text-teal-200 border border-teal-500/40 disabled:opacity-45 transition shrink-0"
                    >
                      {loadingProfiles ? t.settings.profileLoadingBtn : t.settings.profileLoadBtn}
                    </button>
                    {settings.skyblockProfileId && (
                      <button
                        type="button"
                        onClick={() => setEditingProfile(false)}
                        className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 bg-sky-surface border border-sky-border"
                      >
                        {t.settings.profileCancelEditBtn}
                      </button>
                    )}
                  </div>

                  {loadedProfiles.length > 0 && (
                    <div className="grid grid-cols-[1fr_auto] items-center gap-2">
                      <span className="text-xs text-slate-400">{t.settings.profileSelectLabel}</span>
                      <select
                        value={settings.skyblockProfileId}
                        onChange={(e) => {
                          const picked = loadedProfiles.find((p) => p.profileId === e.target.value);
                          if (picked) {
                            void onUpdateSettings({
                              skyblockUsername: mcUsername.trim() || settings.skyblockUsername,
                              skyblockUuid: loadedUuid || settings.skyblockUuid,
                              skyblockProfileId: picked.profileId,
                              skyblockProfileName: picked.profileName,
                              skyblockProfileGameMode: picked.gameMode ?? '',
                            });
                            setEditingProfile(false);
                            void handleSyncProfileNow({
                              uuid: loadedUuid || settings.skyblockUuid,
                              username: mcUsername.trim() || settings.skyblockUsername,
                              profileId: picked.profileId,
                              profileName: picked.profileName,
                              profileGameMode: picked.gameMode ?? '',
                            });
                          }
                        }}
                        className="px-3 py-1 rounded-lg bg-sky-surface border border-sky-border text-xs text-slate-100 min-w-[180px]"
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
                </div>
              )}

              {(profileLookupError ||
                profileSyncStatus?.lastProfileSyncStatus === 'error' ||
                profileSyncStatus?.inventoryApiEnabled === false) && (
                <div
                  role="alert"
                  className={`flex items-start gap-2 text-xs rounded-lg px-3 py-2 border ${
                    profileLookupError || profileSyncStatus?.lastProfileSyncStatus === 'error'
                      ? 'text-rose-200 bg-rose-500/10 border-rose-500/35'
                      : 'text-amber-200 bg-amber-500/10 border-amber-500/35'
                  }`}
                >
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      profileLookupError || profileSyncStatus?.lastProfileSyncStatus === 'error'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  />
                  <span>{profileLookupError || profileSyncStatus?.lastProfileSyncMessage}</span>
                </div>
              )}
            </section>

            {/* Wiki-Sync & Backup */}
            <section className="px-4 py-1.5 rounded-xl bg-sky-elevated">
              <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                <div>
                  <div className="text-sm text-slate-200">{t.settings.wikiSyncSection}</div>
                  <div className="text-[11px] text-slate-500">
                    {t.settings.lastSyncedLabel}{' '}
                    {syncStatus.lastWikiSyncAt
                      ? new Date(syncStatus.lastWikiSyncAt).toLocaleString(lang === 'en' ? 'en-US' : 'de-DE')
                      : t.settings.never}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={settings.wikiSyncInterval}
                    onChange={(e) => void onUpdateSettings({ wikiSyncInterval: e.target.value as WikiSyncInterval })}
                    className="px-2.5 py-1 rounded-md bg-sky-surface border border-sky-border text-xs text-slate-100"
                  >
                    <option value="weekly">{t.settings.intervals.weekly}</option>
                    <option value="daily">{t.settings.intervals.daily}</option>
                    <option value="manual">{t.settings.intervals.manual}</option>
                  </select>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleSyncNow()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-accent-on disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? t.settings.syncing : t.settings.syncNow}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                <span className="text-sm text-slate-200">{t.settings.backupSection}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleExport()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-sky-elevated hover:bg-sky-hover text-slate-200 border border-sky-border-strong"
                  >
                    <Download className="w-3.5 h-3.5 text-teal-400" /> {t.settings.exportJson}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-sky-elevated hover:bg-sky-hover text-slate-200 border border-sky-border-strong"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-400" /> {t.settings.importJson}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => {
                      void handleFileChange(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  {!isProfileLinked && (
                    <button
                      type="button"
                      onClick={() => setConfirmResetPool(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-rose-600/15 hover:bg-rose-600/25 text-rose-300 border border-rose-500/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t.settings.clearPool}
                    </button>
                  )}
                </div>
              </div>

              {isElectron && updateState && (
                <div className="grid grid-cols-[1fr_auto] items-center gap-3 py-2">
                  <div>
                    <div className="text-sm text-slate-200">
                      {t.updates.versionLabel}{' '}
                      <span className="text-xs font-semibold text-teal-300 tabular-nums">
                        v{updateState.currentVersion}
                      </span>
                    </div>
                    {(manualUpdateChecked ||
                      updateState.status === 'checking' ||
                      updateState.status === 'available' ||
                      updateState.status === 'downloading' ||
                      updateState.status === 'downloaded' ||
                      updateState.status === 'error') && (
                      <div
                        className={`text-[11px] ${
                          updateState.status === 'error'
                            ? 'text-rose-300'
                            : updateState.status === 'downloaded'
                              ? 'text-emerald-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {updateState.status === 'checking'
                          ? t.updates.checking
                          : updateState.status === 'available' || updateState.status === 'downloading'
                            ? t.updates.downloading(updateState.progressPct ?? 0)
                            : updateState.status === 'downloaded'
                              ? t.updates.bannerReady(updateState.availableVersion || updateState.currentVersion)
                              : updateState.status === 'error'
                                ? updateState.errorMessage || t.updates.errorFallback
                                : updateState.devMode
                                  ? t.updates.devModeHint
                                  : t.updates.upToDate}
                      </div>
                    )}
                  </div>

                  {updateState.status === 'downloaded' && onQuitAndInstall ? (
                    <button
                      type="button"
                      onClick={onQuitAndInstall}
                      className="px-2.5 py-1 rounded-md text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-accent-on transition"
                    >
                      {t.updates.restartNow}
                    </button>
                  ) : (
                    onCheckForUpdates && (
                      <button
                        type="button"
                        disabled={
                          updateState.status === 'checking' ||
                          updateState.status === 'downloading' ||
                          updateState.status === 'available'
                        }
                        onClick={() => {
                          setManualUpdateChecked(true);
                          void onCheckForUpdates();
                        }}
                        className="px-2.5 py-1 rounded-md text-xs font-medium bg-sky-elevated hover:bg-sky-hover text-slate-200 border border-sky-border-strong disabled:opacity-45 transition"
                      >
                        {t.updates.checkBtn}
                      </button>
                    )
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmResetPool}
        title={t.settings.confirmResetTitle}
        description={t.settings.confirmResetDesc}
        confirmLabel={t.settings.confirmResetBtn}
        onCancel={() => setConfirmResetPool(false)}
        onConfirm={async () => {
          await api.resetInventory();
          await onRefreshState();
          setConfirmResetPool(false);
          setStatusMessage(t.settings.poolClearedMsg);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingBackup)}
        title={t.settings.confirmImportTitle}
        description={t.settings.confirmImportDesc}
        confirmLabel={t.settings.confirmImportBtn}
        onCancel={() => setPendingBackup(null)}
        onConfirm={async () => {
          if (!pendingBackup) return;
          await api.importBackup(pendingBackup);
          await onRefreshState();
          setPendingBackup(null);
          setStatusMessage(t.settings.backupRestoredMsg);
        }}
      />
    </>
  );
}
