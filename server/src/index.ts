import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { TrackerDatabase } from './db/database.js';
import { ServerEventBus } from './events/eventBus.js';
import { createApiRouter } from './routes/api.js';
import { MayorSyncService } from './skyblock/mayorSyncService.js';
import { ProfileSyncService } from './skyblock/profileSyncService.js';
import { IconCache } from './wiki/iconCache.js';
import { SyncScheduler } from './wiki/syncScheduler.js';
import { WikiClient } from './wiki/wikiClient.js';
import { WikiImporter } from './wiki/wikiImporter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const CLIENT_DIST_DIR = path.resolve(REPO_ROOT, 'client/dist');

export function createApp(options?: {
  dbPath?: string;
  iconsDir?: string;
  clientDistDir?: string;
  seedStarterList?: boolean;
}) {
  const db = new TrackerDatabase(options);
  const eventBus = new ServerEventBus();
  const wikiClient = new WikiClient();
  const iconCache = new IconCache(db, wikiClient);
  const importer = new WikiImporter(db, wikiClient, iconCache);
  const scheduler = new SyncScheduler(db, importer, iconCache);
  const profileSync = new ProfileSyncService(db, undefined, eventBus);
  const mayorSync = new MayorSyncService(db, eventBus);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.use('/api', createApiRouter({ db, importer, iconCache, scheduler, profileSync, mayorSync, eventBus }));

  const resolvedClientDir = options?.clientDistDir ?? CLIENT_DIST_DIR;
  if (fs.existsSync(resolvedClientDir) && fs.existsSync(path.join(resolvedClientDir, 'index.html'))) {
    app.use(express.static(resolvedClientDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(resolvedClientDir, 'index.html'));
    });
  }

  return { app, db, scheduler, importer, iconCache, profileSync, mayorSync, eventBus };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const port = Number(process.env.PORT || 3001);
  const { app, db, scheduler, iconCache, profileSync, mayorSync, eventBus } = createApp();

  const server = app.listen(port, () => {
    console.log(`[SkyBlock Mining Tracker] Server läuft auf http://localhost:${port}`);
    scheduler.start();
    profileSync.start();
    mayorSync.start();
    // Preload Forge durations & check scheduled sync in background without blocking startup
    setTimeout(() => {
      void scheduler.checkAndRunIfDue();
    }, 2000).unref();
    setTimeout(() => {
      void iconCache.warmMissingIcons();
    }, 3000).unref();
  });

  const shutdown = () => {
    scheduler.stop();
    profileSync.stop();
    mayorSync.stop();
    eventBus.closeAll();
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
