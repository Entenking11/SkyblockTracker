import { Archive, Flame, Pickaxe, RefreshCw, Search, Settings, Target, Users } from 'lucide-react';
import { describeSyncFreshness, type ProfileSyncStatus } from '@skyblock-tracker/shared';
import { useNow } from '../hooks/useNow';
import { useI18n } from '../i18n/I18nContext';

export type MainNavTab = 'goals' | 'forge' | 'pool' | 'coop';

interface TopNavProps {
  activeTab: MainNavTab;
  activeSlotsCount: number;
  unlockedSlotsCount: number;
  readySlotsCount: number;
  coopMembersCount?: number;
  onSelectTab: (tab: MainNavTab) => void;
  onOpenSettings: () => void;
  onOpenCommandMenu?: () => void;
  linkedProfileName?: string | null;
  linkedUsername?: string | null;
  profileSyncStatus?: ProfileSyncStatus | null;
  profileSyncing?: boolean;
  autoSyncMode?: 'off' | 'active_1m' | 'standby_5m';
  minecraftRunning?: boolean | null;
  adaptiveAutoSync?: boolean;
  onQuickSyncProfile?: () => void;
  /** Compact mode: no tabs, just status and settings. */
  compact?: boolean;
}

/** "gerade eben" / "vor 3 Min." — freshness is what the player cares about, not the clock time. */
function formatRelative(ts: number, now: number, lang: 'de' | 'en'): string {
  const sec = Math.max(0, Math.round((now - ts) / 1000));
  if (sec < 45) return lang === 'en' ? 'just now' : 'gerade eben';
  const rtf = new Intl.RelativeTimeFormat(lang === 'en' ? 'en' : 'de', { numeric: 'always', style: 'short' });
  const min = Math.round(sec / 60);
  if (min < 60) return rtf.format(-min, 'minute');
  const hours = Math.round(min / 60);
  if (hours < 24) return rtf.format(-hours, 'hour');
  return rtf.format(-Math.round(hours / 24), 'day');
}

export function TopNav({
  activeTab,
  activeSlotsCount,
  unlockedSlotsCount,
  readySlotsCount,
  coopMembersCount = 0,
  onSelectTab,
  onOpenSettings,
  onOpenCommandMenu,
  linkedProfileName,
  linkedUsername,
  profileSyncStatus = null,
  profileSyncing = false,
  autoSyncMode = 'off',
  minecraftRunning = null,
  adaptiveAutoSync = true,
  onQuickSyncProfile,
  compact = false,
}: TopNavProps) {
  const { lang, t } = useI18n();
  const now = useNow(15_000);
  const isElectron = Boolean(window.skyblockDesktop?.isElectron);

  const profileLabel = linkedUsername || linkedProfileName || '';
  const locale = lang === 'en' ? 'en-US' : 'de-DE';
  const fmtTime = (ts: number) => new Date(ts).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
  const freshness = describeSyncFreshness(profileSyncStatus, now, profileSyncing);
  const lastCheckedAt = profileSyncStatus?.lastProfileSyncAt ?? null;
  const autoSyncStatusLabel =
    autoSyncMode === 'active_1m'
      ? adaptiveAutoSync && minecraftRunning === true
        ? t.nav.autoSyncActive1m
        : t.nav.autoSyncAlways1m
      : autoSyncMode === 'standby_5m'
        ? t.nav.autoSyncStandby5m
        : t.nav.autoSyncOff;

  const ageText =
    freshness.ageMs === null
      ? t.nav.profileSyncNever
      : freshness.ageMs < 60_000
        ? t.nav.dataFresh
        : t.nav.dataAge(formatRelative(freshness.dataAt ?? now, now, lang));
  const syncStatusText =
    freshness.state === 'syncing'
      ? t.nav.syncState.syncing
      : freshness.state === 'error' || freshness.state === 'rate_limit'
        ? t.nav.syncState[freshness.state]
        : ageText;
  const syncTitle = [
    `${[linkedUsername, linkedProfileName].filter(Boolean).join(' · ')} — ${t.nav.syncState[freshness.state]}`,
    freshness.dataAt !== null ? t.nav.syncTipData(fmtTime(freshness.dataAt)) : null,
    lastCheckedAt !== null ? t.nav.syncTipChecked(fmtTime(lastCheckedAt)) : null,
    autoSyncStatusLabel,
    '',
    t.nav.syncTipDelay,
    freshness.state === 'stale' ? t.nav.syncTipStale : null,
    freshness.state === 'rate_limit' ? t.nav.syncTipRateLimit : null,
    freshness.state === 'error' && profileSyncStatus?.lastProfileSyncMessage ? profileSyncStatus.lastProfileSyncMessage : null,
    '',
    t.nav.syncTipClick,
  ]
    .filter((line) => line !== null)
    .join('\n');
  const dotClass =
    freshness.state === 'synced'
      ? 'bg-emerald-400'
      : freshness.state === 'rate_limit'
        ? 'bg-amber-400'
        : freshness.state === 'error'
          ? 'bg-rose-400'
          : 'bg-slate-500';
  const statusTextClass =
    freshness.state === 'error'
      ? 'text-rose-300'
      : freshness.state === 'rate_limit'
        ? 'text-amber-300'
        : freshness.state === 'stale' || freshness.state === 'never'
          ? 'text-slate-500'
          : 'text-slate-400';

  const navItems: Array<{ id: MainNavTab; label: string; icon: typeof Target; badge?: string; ready?: boolean }> = [
    { id: 'goals', label: t.nav.goals, icon: Target },
    {
      id: 'forge',
      label: t.nav.forge,
      icon: Flame,
      badge:
        readySlotsCount > 0
          ? t.nav.readyBadge(readySlotsCount)
          : activeSlotsCount > 0
            ? `${activeSlotsCount}/${unlockedSlotsCount}`
            : undefined,
      ready: readySlotsCount > 0,
    },
    { id: 'pool', label: t.nav.pool, icon: Archive },
    ...(coopMembersCount > 0 ? [{ id: 'coop' as const, label: t.nav.coop, icon: Users }] : []),
  ];

  return (
    <header className={`sticky top-0 z-30 bg-sky-surface/95 backdrop-blur-md ${isElectron ? 'electron-drag' : ''}`}>
      <div
        className={`w-full h-14 pl-4 sm:pl-6 ${isElectron ? 'pr-[150px]' : 'pr-4 sm:pr-6'} flex items-center gap-4`}
      >
        <div className="flex items-center gap-2.5 shrink-0">
          <Pickaxe className="w-5 h-5 text-teal-400" aria-hidden="true" />
          <span className="font-display text-[17px] font-semibold text-slate-100 hidden min-[1080px]:inline whitespace-nowrap">
            {t.app.shortTitle}
          </span>
        </div>

        {compact ? <div className="flex-1" /> : (
        <nav className="flex items-stretch h-full gap-1 electron-no-drag mx-auto" aria-label={t.app.shortTitle}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative inline-flex items-center gap-2 px-3 lg:px-4 text-[15px] font-medium whitespace-nowrap transition-colors duration-150 ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${isActive ? 'text-teal-400' : ''}`} aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`px-1.5 rounded-md text-xs font-semibold tabular-nums ${
                      item.ready ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-hover text-slate-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className={`absolute left-3 right-3 bottom-0 h-0.5 rounded-full transition-colors duration-150 ${
                    isActive ? 'bg-teal-400' : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </nav>
        )}

        <div className="flex items-center gap-1 shrink-0 electron-no-drag">
          {onOpenCommandMenu && !compact && (
            <button
              type="button"
              onClick={onOpenCommandMenu}
              title={t.commandMenu.buttonTitle}
              aria-label={t.commandMenu.title}
              className="btn-icon"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
          )}

          {linkedProfileName && onQuickSyncProfile && (
            <button
              type="button"
              disabled={profileSyncing}
              onClick={onQuickSyncProfile}
              title={syncTitle}
              aria-label={`${profileLabel}: ${syncStatusText}`}
              className="group inline-flex items-center gap-2 h-9 px-2.5 rounded-lg text-sm hover:bg-sky-hover disabled:cursor-progress transition-colors duration-150 min-w-0"
            >
              <span className="relative inline-flex w-4 h-4 items-center justify-center shrink-0">
                {profileSyncing ? (
                  <RefreshCw className="w-4 h-4 text-teal-400 animate-spin" />
                ) : (
                  <>
                    <span className={`w-2 h-2 rounded-full group-hover:hidden ${dotClass}`} />
                    <RefreshCw className="w-4 h-4 text-slate-300 hidden group-hover:block" />
                  </>
                )}
              </span>
              <span className={`font-medium text-slate-100 truncate max-w-[140px] xl:max-w-[220px] ${compact ? 'hidden' : 'hidden md:inline'}`}>
                {profileLabel}
              </span>
              <span className={`tabular-nums whitespace-nowrap ${statusTextClass}`}>{syncStatusText}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            title={t.nav.settingsTitle}
            aria-label={t.nav.settingsAria}
            className="btn-icon"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>
    </header>
  );
}
