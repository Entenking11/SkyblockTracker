import { createRequire } from 'node:module';
import { app } from 'electron';

const require = createRequire(import.meta.url);

export type UpdateStatusKind =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'not-available'
  | 'error';

export interface DesktopUpdateState {
  status: UpdateStatusKind;
  currentVersion: string;
  availableVersion: string | null;
  progressPct: number | null;
  errorMessage: string | null;
  devMode: boolean;
}

function summarizeUpdaterError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const firstLine = raw.split(/\r?\n/)[0]?.trim() || 'Update check failed';
  return firstLine.length > 140 ? `${firstLine.slice(0, 137)}...` : firstLine;
}

export class DesktopUpdater {
  private state: DesktopUpdateState;
  private autoUpdater: any = null;
  private initialized = false;
  private checkingPromise: Promise<DesktopUpdateState> | null = null;

  constructor(private readonly onStatusChange: (state: DesktopUpdateState) => void) {
    this.state = {
      status: 'idle',
      currentVersion: app.getVersion(),
      availableVersion: null,
      progressPct: null,
      errorMessage: null,
      devMode: !app.isPackaged,
    };
  }

  public getState(): DesktopUpdateState {
    return { ...this.state };
  }

  private setState(patch: Partial<DesktopUpdateState>): DesktopUpdateState {
    this.state = {
      ...this.state,
      ...patch,
      currentVersion: app.getVersion(),
      devMode: !app.isPackaged,
    };
    this.onStatusChange(this.getState());
    return this.getState();
  }

  private ensureInitialized(): boolean {
    if (this.initialized) return Boolean(this.autoUpdater);
    this.initialized = true;

    if (!app.isPackaged || process.env.TRACKER_SMOKE_TEST === '1') {
      return false;
    }

    try {
      const mod = require('electron-updater');
      const updater = mod.autoUpdater;
      updater.autoDownload = true;
      updater.autoInstallOnAppQuit = true;
      updater.allowPrerelease = false;

      updater.on('checking-for-update', () => {
        this.setState({
          status: 'checking',
          errorMessage: null,
        });
      });

      updater.on('update-available', (info: { version?: string } | undefined) => {
        this.setState({
          status: 'available',
          availableVersion: info?.version ?? null,
          progressPct: 0,
          errorMessage: null,
        });
      });

      updater.on('download-progress', (progress: { percent?: number } | undefined) => {
        const pct = Math.max(0, Math.min(100, Math.round(Number(progress?.percent ?? 0))));
        this.setState({
          status: 'downloading',
          progressPct: pct,
          errorMessage: null,
        });
      });

      updater.on('update-downloaded', (info: { version?: string } | undefined) => {
        this.setState({
          status: 'downloaded',
          availableVersion: info?.version ?? this.state.availableVersion,
          progressPct: 100,
          errorMessage: null,
        });
      });

      updater.on('update-not-available', () => {
        this.setState({
          status: 'not-available',
          progressPct: null,
          errorMessage: null,
        });
      });

      updater.on('error', (err: unknown) => {
        this.setState({
          status: 'error',
          progressPct: null,
          errorMessage: summarizeUpdaterError(err),
        });
      });

      this.autoUpdater = updater;
      return true;
    } catch (err) {
      this.setState({
        status: 'error',
        errorMessage: summarizeUpdaterError(err),
      });
      return false;
    }
  }

  public startStartupCheck(): void {
    if (!this.ensureInitialized()) return;
    setTimeout(() => {
      void this.checkNow();
    }, 4500).unref();
  }

  public async checkNow(): Promise<DesktopUpdateState> {
    if (!app.isPackaged || process.env.TRACKER_SMOKE_TEST === '1') {
      return this.setState({
        status: 'not-available',
        availableVersion: null,
        progressPct: null,
        errorMessage: null,
        devMode: true,
      });
    }

    if (!this.ensureInitialized() || !this.autoUpdater) {
      return this.getState();
    }

    if (this.state.status === 'downloaded') {
      return this.getState();
    }

    if (this.checkingPromise) {
      return this.checkingPromise;
    }

    this.checkingPromise = (async () => {
      try {
        this.setState({ status: 'checking', errorMessage: null });
        await this.autoUpdater.checkForUpdates();
        return this.getState();
      } catch (err) {
        return this.setState({
          status: 'error',
          progressPct: null,
          errorMessage: summarizeUpdaterError(err),
        });
      } finally {
        this.checkingPromise = null;
      }
    })();

    return this.checkingPromise;
  }

  public quitAndInstall(beforeInstall: () => void): boolean {
    if (!this.autoUpdater || this.state.status !== 'downloaded') {
      return false;
    }
    try {
      beforeInstall();
      setImmediate(() => {
        this.autoUpdater.quitAndInstall(false, true);
      });
      return true;
    } catch (err) {
      this.setState({
        status: 'error',
        errorMessage: summarizeUpdaterError(err),
      });
      return false;
    }
  }
}
