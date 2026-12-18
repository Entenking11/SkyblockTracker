import type { AppLanguage } from '@skyblock-tracker/shared';

export type DesktopUpdateStatusKind =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'not-available'
  | 'error';

export interface DesktopUpdateState {
  status: DesktopUpdateStatusKind;
  currentVersion: string;
  availableVersion: string | null;
  progressPct: number | null;
  errorMessage: string | null;
  devMode: boolean;
}

export interface SkyblockDesktopBridge {
  isElectron: boolean;
  platform: string;
  syncDesktopSettings?: (payload: {
    language?: AppLanguage;
    titleBar?: { color: string; symbolColor: string };
  }) => void;
  showNotification?: (payload: {
    title: string;
    body: string;
    silent?: boolean;
  }) => Promise<{ ok: boolean; reason?: string }>;
  setCompactMode?: (compact: boolean) => void;
  setTrayTooltip?: (tooltip: string) => void;
  getAppVersion?: () => Promise<string>;
  getUpdateStatus?: () => Promise<DesktopUpdateState | null>;
  checkForUpdates?: () => Promise<DesktopUpdateState>;
  quitAndInstall?: () => Promise<boolean>;
  onUpdateStatus?: (listener: (state: DesktopUpdateState) => void) => () => void;
}

declare global {
  interface Window {
    skyblockDesktop?: SkyblockDesktopBridge;
  }
}

export {};
