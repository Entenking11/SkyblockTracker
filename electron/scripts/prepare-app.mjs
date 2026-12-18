import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateIcons } from './generate-icons.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const STAGE_DIR = path.resolve(__dirname, '../build-app');
const ELECTRON_VERSION = '35.7.5';

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

function runCmd(cmd, args, cwd) {
  execFileSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

generateIcons();

if (fs.existsSync(STAGE_DIR)) {
  fs.rmSync(STAGE_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
}
fs.mkdirSync(STAGE_DIR, { recursive: true });

// 1. Copy compiled Electron, Server, Client, Assets
copyDir(path.join(REPO_ROOT, 'electron', 'dist'), path.join(STAGE_DIR, 'electron'));
fs.copyFileSync(path.join(REPO_ROOT, 'electron', 'preload.cjs'), path.join(STAGE_DIR, 'electron', 'preload.cjs'));
copyDir(path.join(REPO_ROOT, 'electron', 'assets'), path.join(STAGE_DIR, 'electron', 'assets'));
copyDir(path.join(REPO_ROOT, 'server', 'dist'), path.join(STAGE_DIR, 'server'));
copyDir(path.join(REPO_ROOT, 'client', 'dist'), path.join(STAGE_DIR, 'client', 'dist'));

// 2. Write standalone runtime package.json (no workspace symlinks)
const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
const serverPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'server', 'package.json'), 'utf8'));
const betterSqliteVersion = serverPkg.dependencies['better-sqlite3'] || '^11.7.0';
const electronUpdaterVersion = rootPkg.dependencies?.['electron-updater'] || '^6.8.11';

const stagePkg = {
  name: 'skyblock-mining-tracker',
  version: rootPkg.version || '1.0.0',
  private: true,
  description: 'Hypixel SkyBlock Mining & Forging Tracker',
  author: 'SkyBlock Tracker',
  type: 'module',
  main: 'electron/main.js',
  dependencies: {
    'better-sqlite3': betterSqliteVersion,
    cors: serverPkg.dependencies.cors || '^2.8.5',
    'electron-updater': electronUpdaterVersion,
    express: serverPkg.dependencies.express || '^4.21.2',
    zod: serverPkg.dependencies.zod || '^3.24.0',
  },
};
fs.writeFileSync(path.join(STAGE_DIR, 'package.json'), JSON.stringify(stagePkg, null, 2), 'utf8');

// 3. Install production dependencies inside staging dir
console.log('[prepare-app] Installing runtime dependencies...');
runCmd('npm', ['install', '--omit=dev', '--no-audit', '--no-fund', '--ignore-scripts'], STAGE_DIR);

// 4. Copy @skyblock-tracker/shared cleanly into staged node_modules (no symlinks)
const sharedDest = path.join(STAGE_DIR, 'node_modules', '@skyblock-tracker', 'shared');
fs.mkdirSync(sharedDest, { recursive: true });
fs.copyFileSync(path.join(REPO_ROOT, 'shared', 'package.json'), path.join(sharedDest, 'package.json'));
copyDir(path.join(REPO_ROOT, 'shared', 'dist'), path.join(sharedDest, 'dist'));

const sharedEntry = path.join(sharedDest, 'dist', 'index.js');
if (!fs.existsSync(sharedEntry)) {
  throw new Error(`Shared package entry missing at ${sharedEntry}`);
}

// Register @skyblock-tracker/shared in staged package.json so electron-builder does not prune it
stagePkg.dependencies['@skyblock-tracker/shared'] = '1.0.0';
fs.writeFileSync(path.join(STAGE_DIR, 'package.json'), JSON.stringify(stagePkg, null, 2), 'utf8');
const stagedLockfile = path.join(STAGE_DIR, 'package-lock.json');
if (fs.existsSync(stagedLockfile)) {
  fs.rmSync(stagedLockfile, { force: true });
}

// 5. Ensure better-sqlite3 native addon matches Electron 35.7.5 ABI (133)
const bsqlDir = path.join(STAGE_DIR, 'node_modules', 'better-sqlite3');
const prebuildBin = path.join(REPO_ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'prebuild-install.cmd' : 'prebuild-install');
console.log(`[prepare-app] Fetching better-sqlite3 prebuild for Electron ${ELECTRON_VERSION}...`);
runCmd(
  fs.existsSync(prebuildBin) ? prebuildBin : 'npx',
  [
    ...(fs.existsSync(prebuildBin) ? [] : ['prebuild-install']),
    '--runtime=electron',
    `--target=${ELECTRON_VERSION}`,
    '--arch=x64',
    '--platform=win32',
    '--force',
  ],
  bsqlDir
);

const nativeAddonPath = path.join(bsqlDir, 'build', 'Release', 'better_sqlite3.node');
if (!fs.existsSync(nativeAddonPath)) {
  throw new Error(`Native SQLite addon missing at ${nativeAddonPath}`);
}

console.log('[prepare-app] Staging complete:', STAGE_DIR);
