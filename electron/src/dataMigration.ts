import fs from 'node:fs';
import path from 'node:path';

export interface PersistentPaths {
  dataDir: string;
  dbPath: string;
  iconsDir: string;
  migratedFrom: string | null;
}

function copyDirContentsIfMissing(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isFile() && !fs.existsSync(dest)) {
      fs.copyFileSync(src, dest);
    }
  }
}

/**
 * Resolves persistent SQLite & icon cache paths under Electron userData (outside app.asar).
 * If no DB exists yet in userData, automatically migrates an existing server/data/tracker.db
 * (including WAL/SHM files and cached icons) from the project directory.
 */
export function ensurePersistentDataPaths(
  userDataDir: string,
  extraCandidateDataDirs: string[] = []
): PersistentPaths {
  const dataDir = path.join(userDataDir, 'data');
  const dbPath = path.join(dataDir, 'tracker.db');
  const iconsDir = path.join(dataDir, 'icons');

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(iconsDir, { recursive: true });

  let migratedFrom: string | null = null;

  if (!fs.existsSync(dbPath)) {
    const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
    const candidates = [
      ...extraCandidateDataDirs,
      ...(portableDir
        ? [
            path.join(portableDir, 'server', 'data'),
            path.resolve(portableDir, '..', 'server', 'data'),
          ]
        : []),
      path.join(process.cwd(), 'server', 'data'),
    ];

    for (const candidateDir of candidates) {
      const candidateDb = path.join(candidateDir, 'tracker.db');
      if (fs.existsSync(candidateDb) && path.resolve(candidateDb) !== path.resolve(dbPath)) {
        fs.copyFileSync(candidateDb, dbPath);
        const walSrc = `${candidateDb}-wal`;
        if (fs.existsSync(walSrc)) {
          fs.copyFileSync(walSrc, `${dbPath}-wal`);
        }
        copyDirContentsIfMissing(path.join(candidateDir, 'icons'), iconsDir);
        migratedFrom = candidateDb;
        break;
      }
    }
  }

  return { dataDir, dbPath, iconsDir, migratedFrom };
}
