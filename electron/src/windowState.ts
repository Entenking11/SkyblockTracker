import fs from 'node:fs';
import path from 'node:path';
import { BrowserWindow, screen } from 'electron';

export interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

export const NORMAL_MIN_WIDTH = 820;
export const NORMAL_MIN_HEIGHT = 560;
export const COMPACT_MIN_WIDTH = 400;
export const COMPACT_MIN_HEIGHT = 480;
const COMPACT_SIZE = { width: 460, height: 760 };

interface CompactState {
  compact: boolean;
  /** Window size before compact mode was switched on, restored when it is switched off. */
  normalBounds?: { width: number; height: number } | null;
}

function compactStatePath(userDataDir: string): string {
  return path.join(userDataDir, 'compact-state.json');
}

export function loadCompactState(userDataDir: string): CompactState {
  try {
    const parsed = JSON.parse(fs.readFileSync(compactStatePath(userDataDir), 'utf8')) as Partial<CompactState>;
    return { compact: parsed.compact === true, normalBounds: parsed.normalBounds ?? null };
  } catch {
    return { compact: false, normalBounds: null };
  }
}

function saveCompactState(userDataDir: string, state: CompactState): void {
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(compactStatePath(userDataDir), JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Non-critical
  }
}

/**
 * Switches the window between normal and compact size. The size is changed once when the
 * mode changes; after that the user can resize freely (down to the mode's minimum).
 */
export function applyCompactMode(userDataDir: string, win: BrowserWindow, compact: boolean): void {
  if (win.isDestroyed()) return;
  const prev = loadCompactState(userDataDir);
  if (compact) {
    win.setMinimumSize(COMPACT_MIN_WIDTH, COMPACT_MIN_HEIGHT);
    if (prev.compact) return;
    const normal = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
    if (win.isMaximized()) win.unmaximize();
    const [x, y] = win.getPosition();
    win.setBounds({ x: x + Math.max(0, normal.width - COMPACT_SIZE.width), y, ...COMPACT_SIZE });
    saveCompactState(userDataDir, { compact: true, normalBounds: { width: normal.width, height: normal.height } });
  } else {
    win.setMinimumSize(NORMAL_MIN_WIDTH, NORMAL_MIN_HEIGHT);
    if (!prev.compact) return;
    const target = prev.normalBounds ?? { width: DEFAULT_STATE.width, height: DEFAULT_STATE.height };
    const b = win.getBounds();
    win.setBounds({ x: Math.max(0, b.x + b.width - target.width), y: b.y, width: target.width, height: target.height });
    saveCompactState(userDataDir, { compact: false, normalBounds: null });
  }
}

const DEFAULT_STATE: WindowState = {
  width: 1280,
  height: 860,
  isMaximized: false,
};

function isVisibleOnAnyDisplay(bounds: { x: number; y: number; width: number; height: number }): boolean {
  const displays = screen.getAllDisplays();
  return displays.some((display) => {
    const area = display.workArea;
    const overlapX = Math.max(0, Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x));
    const overlapY = Math.max(0, Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y));
    return overlapX >= 100 && overlapY >= 80;
  });
}

export function loadWindowState(userDataDir: string): WindowState {
  const statePath = path.join(userDataDir, 'window-state.json');
  try {
    if (!fs.existsSync(statePath)) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Partial<WindowState>;
    const width = typeof parsed.width === 'number' && parsed.width >= COMPACT_MIN_WIDTH ? parsed.width : DEFAULT_STATE.width;
    const height = typeof parsed.height === 'number' && parsed.height >= COMPACT_MIN_HEIGHT ? parsed.height : DEFAULT_STATE.height;

    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      if (isVisibleOnAnyDisplay({ x: parsed.x, y: parsed.y, width, height })) {
        return {
          x: parsed.x,
          y: parsed.y,
          width,
          height,
          isMaximized: Boolean(parsed.isMaximized),
        };
      }
    }
    return { width, height, isMaximized: Boolean(parsed.isMaximized) };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveWindowState(userDataDir: string, win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  const statePath = path.join(userDataDir, 'window-state.json');
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const data: WindowState = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized,
    };
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(statePath, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Ignore non-critical window state write errors
  }
}
