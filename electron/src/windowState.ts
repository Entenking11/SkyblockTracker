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
    const width = typeof parsed.width === 'number' && parsed.width >= 640 ? parsed.width : DEFAULT_STATE.width;
    const height = typeof parsed.height === 'number' && parsed.height >= 480 ? parsed.height : DEFAULT_STATE.height;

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
