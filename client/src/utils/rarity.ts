import type { ItemRarity, NotificationSoundPreset } from '@skyblock-tracker/shared';

export const RARITY_TEXT_CLASS: Record<ItemRarity, string> = {
  common: 'text-slate-100',
  uncommon: 'text-emerald-400',
  rare: 'text-sky-400',
  epic: 'text-purple-400',
  legendary: 'text-amber-400',
  mythic: 'text-fuchsia-400',
  divine: 'text-cyan-300',
};

export const RARITY_BORDER_CLASS: Record<ItemRarity, string> = {
  common: 'border-slate-700/80',
  uncommon: 'border-emerald-500/40',
  rare: 'border-sky-500/40',
  epic: 'border-purple-500/40',
  legendary: 'border-amber-500/45',
  mythic: 'border-fuchsia-500/45',
  divine: 'border-cyan-400/50',
};

export const RARITY_LABEL: Record<ItemRarity, string> = {
  common: 'COMMON',
  uncommon: 'UNCOMMON',
  rare: 'RARE',
  epic: 'EPIC',
  legendary: 'LEGENDARY',
  mythic: 'MYTHIC',
  divine: 'DIVINE',
};

export const GEM_DOT_CLASS: Record<string, string> = {
  jade: 'bg-emerald-400',
  amber: 'bg-amber-400',
  topaz: 'bg-yellow-300',
  ruby: 'bg-rose-400',
  sapphire: 'bg-sky-400',
  amethyst: 'bg-purple-400',
  jasper: 'bg-pink-400',
  opal: 'bg-slate-200',
  onyx: 'bg-zinc-400',
  citrine: 'bg-lime-400',
  aquamarine: 'bg-cyan-400',
  peridot: 'bg-green-500',
};

export function toRoman(num: number): string {
  if (num <= 0 || num > 20) return String(num);
  const table: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = num;
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function titleCap(text: string): string {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

const SOUND_PATTERNS: Record<
  NotificationSoundPreset,
  Array<{ freq: number; delay: number; duration: number; type: OscillatorType; peakFactor: number }>
> = {
  chime: [
    { freq: 523.25, delay: 0, duration: 0.28, type: 'sine', peakFactor: 1.0 },
    { freq: 659.25, delay: 0.1, duration: 0.28, type: 'sine', peakFactor: 1.0 },
    { freq: 783.99, delay: 0.2, duration: 0.34, type: 'sine', peakFactor: 1.0 },
  ],
  // Low, falling double knock: clearly apart from the rising chime and the bright ping.
  bell: [
    { freq: 392, delay: 0, duration: 0.14, type: 'square', peakFactor: 0.45 },
    { freq: 392, delay: 0.17, duration: 0.14, type: 'square', peakFactor: 0.45 },
    { freq: 261.63, delay: 0.34, duration: 0.3, type: 'square', peakFactor: 0.5 },
  ],
  anvil: [
    { freq: 587.33, delay: 0, duration: 0.16, type: 'triangle', peakFactor: 1.0 },
    { freq: 880, delay: 0.13, duration: 0.36, type: 'triangle', peakFactor: 0.9 },
  ],
};

export function playForgeReadyChime(
  preset: NotificationSoundPreset = 'chime',
  volumePct = 70
): void {
  const clampedVol = Math.max(0, Math.min(100, volumePct));
  if (clampedVol <= 0) return;

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = SOUND_PATTERNS[preset] ?? SOUND_PATTERNS.chime;
    const baseGain = 0.12 * (clampedVol / 100);

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type;
      osc.frequency.value = note.freq;
      const start = ctx.currentTime + note.delay;
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, baseGain * note.peakFactor), start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + note.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + note.duration + 0.02);
    }

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 950);
  } catch {
    // Ignore audio errors if blocked by autoplay policy
  }
}

export async function sendDesktopNotification(
  title: string,
  body: string,
  options?: { silent?: boolean }
): Promise<{ ok: boolean; reason?: 'unsupported' | 'denied' }> {
  if (window.skyblockDesktop?.showNotification) {
    try {
      const res = await window.skyblockDesktop.showNotification({
        title,
        body,
        silent: options?.silent,
      });
      return res.ok ? { ok: true } : { ok: false, reason: 'unsupported' };
    } catch {
      return { ok: false, reason: 'unsupported' };
    }
  }

  if (!('Notification' in window)) {
    return { ok: false, reason: 'unsupported' };
  }

  let perm = Notification.permission;
  if (perm === 'default') {
    perm = await Notification.requestPermission();
  }
  if (perm !== 'granted') {
    return { ok: false, reason: 'denied' };
  }

  new Notification(title, { body, silent: options?.silent });
  return { ok: true };
}
