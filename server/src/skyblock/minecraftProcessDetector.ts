import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const CACHE_TTL_MS = 30_000;
const EXEC_TIMEOUT_MS = 8_000;
const JAVA_IMAGES = ['javaw.exe', 'java.exe'] as const;

const MC_TITLE_REGEX = /\b(minecraft|feather|lunar|badlion|forge|neoforge|fabric)\b/i;
const MC_CMDLINE_REGEX =
  /net\.minecraft|minecraft\.launcher|bootstraplauncher|fabricmc|quiltmc|neoforge|modrinth|theseus|lunarclient|badlion|lwjgl|mixin|--gameDir\b|--uuid\b|--username\b/i;

/**
 * Pure matcher for a Java/JavaW process window title & command line.
 * Only called on `javaw.exe` / `java.exe` processes so launcher tray apps
 * like `Feather Launcher.exe` or `Modrinth App.exe` never trigger false positives.
 */
export function isMinecraftProcessMatch(windowTitle?: string | null, commandLine?: string | null): boolean {
  const title = typeof windowTitle === 'string' ? windowTitle.trim() : '';
  const cmd = typeof commandLine === 'string' ? commandLine.trim() : '';
  if (title && MC_TITLE_REGEX.test(title)) return true;
  if (cmd && MC_CMDLINE_REGEX.test(cmd)) return true;
  return false;
}

let cachedResult: { running: boolean; checkedAt: number } | null = null;
let inflight: Promise<boolean> | null = null;

/**
 * Returns the most recently observed Minecraft process status without spawning a subprocess.
 */
export function getLastKnownMinecraftRunning(): boolean | null {
  return cachedResult ? cachedResult.running : null;
}

/** Window titles of running processes with this image name (`tasklist /V`, CSV, no header). */
async function listWindowTitles(imageName: string): Promise<string[]> {
  const { stdout } = await execFileAsync(
    'tasklist.exe',
    ['/FI', `IMAGENAME eq ${imageName}`, '/FO', 'CSV', '/NH', '/V'],
    { timeout: EXEC_TIMEOUT_MS, windowsHide: true, maxBuffer: 256 * 1024 }
  );
  return stdout
    .split(/\r?\n/)
    .filter((line) => line.startsWith('"'))
    .map((line) => {
      const fields = line.slice(1, -1).split('","');
      return fields[fields.length - 1] ?? '';
    });
}

/** Command lines of Java processes. Only needed when no window title gave the answer. */
async function listJavaCommandLines(): Promise<string[]> {
  const psScript =
    "Get-CimInstance Win32_Process -Filter \"Name='javaw.exe' OR Name='java.exe'\" -ErrorAction SilentlyContinue | ForEach-Object { $_.CommandLine }";
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psScript],
    { timeout: EXEC_TIMEOUT_MS, windowsHide: true, maxBuffer: 512 * 1024 }
  );
  return stdout.split(/\r?\n/).filter(Boolean);
}

async function detect(): Promise<boolean> {
  // Cheap path first: `tasklist` (~100 ms) instead of starting PowerShell on every check.
  const titles = (await Promise.all(JAVA_IMAGES.map(listWindowTitles))).flat();
  if (titles.length === 0) return false;
  if (titles.some((title) => isMinecraftProcessMatch(title, null))) return true;
  // A Java process without a telling title (e.g. while loading): inspect command lines.
  const cmdLines = await listJavaCommandLines();
  return cmdLines.some((cmd) => isMinecraftProcessMatch(null, cmd));
}

/**
 * Detects whether a local Minecraft game process (`javaw.exe` / `java.exe`) is currently running on Windows.
 * Results are cached for 30 s and concurrent callers share one in-flight check.
 */
export async function isMinecraftRunningLocally(forceRefresh = false): Promise<boolean> {
  if (process.platform !== 'win32') {
    return true;
  }

  const now = Date.now();
  if (!forceRefresh && cachedResult && now - cachedResult.checkedAt < CACHE_TTL_MS) {
    return cachedResult.running;
  }
  if (inflight) return inflight;

  inflight = detect()
    .then((running) => {
      cachedResult = { running, checkedAt: Date.now() };
      return running;
    })
    .catch(() => cachedResult?.running ?? false)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
