import type { AppLanguage } from './types.js';

/**
 * Hypixel SkyBlock HotM Quick Forge perk reduction:
 * Level 0: 0%
 * Level 1..19: 10% + 0.5% * level (10.5% .. 19.5%)
 * Level 20: 30%
 */
export function getQuickForgeReduction(level: number): number {
  const clamped = Math.max(0, Math.min(20, Math.floor(level)));
  if (clamped === 0) return 0;
  if (clamped === 20) return 0.3;
  return (10 + 0.5 * clamped) / 100;
}

export function getQuickForgePercentLabel(level: number, lang: AppLanguage = 'de'): string {
  const pct = Math.round(getQuickForgeReduction(level) * 1000) / 10;
  return lang === 'en' ? `${pct.toLocaleString('en-US')}%` : `${pct.toLocaleString('de-DE')} %`;
}

export function getTotalForgeReduction(quickForgeLevel: number, moltenForgeActive = false): number {
  const qf = getQuickForgeReduction(quickForgeLevel);
  const cole = moltenForgeActive ? 0.25 : 0;
  // In Hypixel SkyBlock, Quick Forge and Mayor Cole's Molten Forge stack multiplicatively:
  // finalTime = baseTime * (1 - qf) * (1 - cole) => totalReduction = 1 - (1 - qf) * (1 - cole)
  return Math.min(0.85, 1 - (1 - qf) * (1 - cole));
}

export function getTotalForgePercentLabel(
  quickForgeLevel: number,
  moltenForgeActive = false,
  lang: AppLanguage = 'de'
): string {
  const pct = Math.round(getTotalForgeReduction(quickForgeLevel, moltenForgeActive) * 1000) / 10;
  return lang === 'en' ? `${pct.toLocaleString('en-US')}%` : `${pct.toLocaleString('de-DE')} %`;
}

export function applyQuickForge(
  baseSeconds: number,
  quickForgeLevel: number,
  moltenForgeActive = false
): number {
  if (baseSeconds <= 0) return 0;
  const remainingFactor = 1 - getTotalForgeReduction(quickForgeLevel, moltenForgeActive);
  return Math.max(1, Math.round(baseSeconds * remainingFactor));
}

export function formatDurationDe(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec === 0) return '0 Sek';

  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}T`);
  if (hours > 0) parts.push(`${hours}Std`);
  if (minutes > 0 && days === 0) parts.push(`${minutes}Min`);
  else if (minutes > 0 && hours === 0) parts.push(`${minutes}Min`);
  if (days === 0 && hours === 0 && minutes === 0) {
    parts.push(`${seconds}Sek`);
  } else if (days === 0 && hours === 0 && seconds > 0 && minutes < 5) {
    parts.push(`${seconds}Sek`);
  }

  return parts.join(' ');
}

export function formatDuration(totalSeconds: number, lang: AppLanguage = 'de'): string {
  if (lang === 'de') return formatDurationDe(totalSeconds);
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec === 0) return '0s';

  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 && days === 0) parts.push(`${minutes}m`);
  else if (minutes > 0 && hours === 0) parts.push(`${minutes}m`);
  if (days === 0 && hours === 0 && minutes === 0) {
    parts.push(`${seconds}s`);
  } else if (days === 0 && hours === 0 && seconds > 0 && minutes < 5) {
    parts.push(`${seconds}s`);
  }

  return parts.join(' ');
}

export function formatCountdownHMS(totalSeconds: number, lang: AppLanguage = 'de'): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (days > 0) {
    return `${days}${lang === 'en' ? 'd' : 'T'} ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Formats the local completion clock time for an active Forge slot,
 * e.g. "17:33 Uhr" / "5:33 PM", or with short weekday/date if on another day.
 */
export function formatForgeFinishTime(
  endsAtMs: number,
  nowMs: number = Date.now(),
  lang: AppLanguage = 'de'
): string {
  const endDate = new Date(endsAtMs);
  const nowDate = new Date(nowMs);
  const locale = lang === 'en' ? 'en-US' : 'de-DE';

  const timeStr = endDate.toLocaleTimeString(locale, {
    hour: lang === 'en' ? 'numeric' : '2-digit',
    minute: '2-digit',
  });
  const formattedTime = lang === 'de' ? `${timeStr} Uhr` : timeStr;

  const sameDay =
    endDate.getFullYear() === nowDate.getFullYear() &&
    endDate.getMonth() === nowDate.getMonth() &&
    endDate.getDate() === nowDate.getDate();

  if (sameDay) {
    return formattedTime;
  }

  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const startOfEndDay = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();
  const dayDiff = Math.round((startOfEndDay - startOfToday) / 86_400_000);

  const dayLabel =
    dayDiff > 0 && dayDiff < 6
      ? endDate.toLocaleDateString(locale, { weekday: 'short' })
      : endDate.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });

  return `${dayLabel}, ${formattedTime}`;
}
