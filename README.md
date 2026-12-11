# SkyBlock Mining & Forging Tracker

[![Latest Release](https://img.shields.io/github/v/release/Entenking11/SkyblockTracker?style=for-the-badge&color=10b981&label=Release)](https://github.com/Entenking11/SkyblockTracker/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/Entenking11/SkyblockTracker/total?style=for-the-badge&color=3b82f6&label=Downloads)](https://github.com/Entenking11/SkyblockTracker/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=for-the-badge&logo=windows)](https://github.com/Entenking11/SkyblockTracker/releases/latest)
[![Language](https://img.shields.io/badge/UI-English%20%7C%20Deutsch-f59e0b?style=for-the-badge)](#-english)

[English](#-english) · [Deutsch](#-deutsch) · [Download (Windows)](https://github.com/Entenking11/SkyblockTracker/releases/latest)

---

## English

A clean, distraction-free Windows desktop tracker for **Hypixel SkyBlock** Mining and Forging goals — built purely around resources, crafting/forging dependencies, and real Forge timers without Bazaar or Coin clutter.

### Download & Installation

1. Download **`SkyBlock-Mining-Tracker-Setup-1.0.0.exe`** from the [**Latest Release**](https://github.com/Entenking11/SkyblockTracker/releases/latest).
2. Run the 1-click NSIS installer (no administrator rights required; creates Desktop and Start Menu shortcuts automatically).
3. **Automatic Updates:** On startup, the app checks GitHub Releases in the background, downloads delta updates via `.blockmap`, and shows an unobtrusive **"Restart now"** banner when an update is ready.
4. **Persistent Local Data:** Your SQLite database and cached Wiki icons are stored in `%APPDATA%\skyblock-mining-tracker\data\` and stay intact across all updates.

> [!NOTE]
> Because the Windows installer is not signed with a paid EV code-signing certificate, Windows SmartScreen may show a warning on first launch. Click **More info** → **Run anyway**.

### Features

- **Unified `List` Tab & `+ Goal` Modal:**
  - Add crafting/forging goals or custom **Farm Goals** (`Total` or `+ From now` mode with a Windows notification & sound at 100%).
  - Toggle goals Active/Paused, focus a single goal in 1 click, or complete a goal to subtract used materials and move it to the archive.
- **Built-in Mining Catalog & Presets:**
  - **Titanium Drills:** `DR-X355` through `Divan's Drill` (toggle *Upgrade from previous drill* vs. *From scratch*).
  - **Armor of Divan:** Configurable pieces, `Gemstone Chambers` (0–20), and `Jade` / `Amber` / `Topaz` gemstone slots & tiers.
  - **Armor, Gear & Drill Parts:** `Sorrow Armor`, `Yog Armor`, `Mineral Armor`, `Glossy Mineral Armor`, `Gemstone Gauntlet`, `Divan's Powder Coating`, `Dwarven Handwarmers`, Titanium Equipment, all Drill Engines, Fuel Tanks, and Goblin Omelettes.
  - **Mining Pets:** `Scatha`, `Bal`, `Armadillo`, `Snail`, and `Glacite Golem` with exact SkyBlock rarities and Kat upgrade support.
- **Live SkyBlock Profile Sync (No API Key Needed):**
  - Link your Minecraft username and SkyBlock profile in Settings — **no Hypixel API key required**.
  - Reads Inventory, Ender Chest, Backpacks/Storage, Sacks, active Forge slots, `Quick Forge` level, and Mining Pets (with optional 5-minute Auto-Sync and *"Overwrite"* vs. *"Only increase"* sync modes).
  - Switches cleanly to a read-only Live-Tracker while linked; disconnecting restores full manual input controls immediately.
  - *Tip:* Make sure **Inventory API** is enabled in-game (`SkyBlock Menu → Settings → API Settings`).
- **`Co-op` Tab:**
  - Automatically appears when the linked profile has Co-op members — inspect each member's active Forge slots, `Quick Forge` level, Mining Pets, and Mining/Forge storage (read-only).
- **Live Forge Planner (`The Forge`):**
  - 1–7 Forge slots with persistent UTC offline timers, `Quick Forge` (HotM 0–20) + **Mayor Cole (−25%)**, *"Already running since..."* input, *"Collect all"*, *"What to forge next?"* recommendations, Windows tray notifications with selectable sound & volume, and a live System-Tray tooltip.
- **Smart Tier Storage & Side-Drawer:**
  - Displays the most readable tier automatically (`Base` / `Rough` ↔ `Enchanted` / `Flawed` ↔ `Block` / `Fine` ↔ `Flawless` / `Refined`) with full tier switching in the right Side-Drawer.
  - Strictly separates the craftable raw pool from already-forged items (`Refined Diamond`, Plates, Drill Engines, etc.) so forged items are never miscounted as raw ingredients.
  - Exact tier-specific Hypixel Wiki links, `Esc` to close, and browser-style back/forward navigation (`←` `→`) in the dark Windows titlebar.
- **Live Hypixel SkyBlock Wiki Integration:**
  - Add any item via `https://hypixelskyblock.minecraft.wiki/w/...` with automatic recursive recipe resolution, local Wiki icon caching, and weekly auto-sync.
- **Desktop Comfort & Safety:**
  - Dark Windows titlebar, optional minimize-to-tray on close (`X`), full **English / Deutsch** UI toggle, and JSON backup Export/Import.

---

## Deutsch

Ein schlanker, übersichtlicher Windows-Desktop-Tracker für Mining- und Forge-Ziele in **Hypixel SkyBlock** – ohne Coin-/Bazaar-Preise, mit vollem Fokus auf Rohstoffe, Stufen-Umrechnung und reale Forge-Timer.

### Download & Installation

1. Lade **`SkyBlock-Mining-Tracker-Setup-1.0.0.exe`** aus dem [**neuesten Release**](https://github.com/Entenking11/SkyblockTracker/releases/latest) herunter.
2. Starte den 1-Klick-NSIS-Installer (ohne Admin-Rechte; legt automatisch Desktop- und Startmenü-Verknüpfungen an).
3. **Automatische Updates:** Beim Start prüft die App im Hintergrund auf neue GitHub Releases, lädt Delta-Updates über `.blockmap` und zeigt bei verfügbarem Update ein dezentes **„Jetzt neu starten“**-Banner.
4. **Dauerhafte Speicherung:** SQLite-Datenbank und gecachte Wiki-Icons liegen unter `%APPDATA%\skyblock-mining-tracker\data\` und bleiben bei jedem Update vollständig erhalten.

> [!NOTE]
> Da der Windows-Installer nicht mit einem kostenpflichtigen EV-Zertifikat signiert ist, kann beim ersten Start eine Windows-SmartScreen-Meldung erscheinen. Dort einfach auf **Weitere Informationen** → **Trotzdem ausführen** klicken.

### Features

- **Einheitliche `Liste` & `+ Ziel`-Modal:**
  - Crafting-/Forge-Ziele sowie eigene **Farm-Ziele** (`Gesamt` oder `+ Ab jetzt` inkl. Windows-Benachrichtigung & Signalton bei 100 %) direkt in einer Liste verwalten.
  - Ziele per Klick aktiv/pausiert schalten, mit 1 Klick fokussieren oder abschließen (bucht Materialien ab und verschiebt das Ziel ins Archiv).
- **Umfangreicher Mining-Katalog & Vorlagen:**
  - **Titanium Drills:** `DR-X355` bis `Divan's Drill` (Umschalter *Nur Upgrade ab vorherigem Drill* vs. *Komplett ab Null*).
  - **Armor of Divan:** Teile einzeln wählbar, `Gemstone Chambers` (0–20) und `Jade` / `Amber` / `Topaz`-Slots & Qualitätsstufen.
  - **Rüstungen, Gear & Drill-Parts:** `Sorrow Armor`, `Yog Armor`, `Mineral Armor`, `Glossy Mineral Armor`, `Gemstone Gauntlet`, `Divan's Powder Coating`, `Dwarven Handwarmers`, Titanium Equipment, alle Drill Engines, Fuel Tanks und Goblin Omelettes.
  - **Mining-Pets:** `Scatha`, `Bal`, `Armadillo`, `Snail` und `Glacite Golem` mit exakten SkyBlock-Rarities und Kat-Upgrades.
- **Live SkyBlock-Profil-Sync (komplett ohne API-Key):**
  - Einfach Minecraft-Name & Profil in den Einstellungen wählen – **kein eigener API-Key nötig**.
  - Liest Inventar, Ender Chest, Backpacks/Storage, Sacks, aktive Forge-Slots, `Quick Forge`-Level und Mining-Pets aus (optional mit 5-Minuten-Auto-Sync und den Modi *„Echten Spielstand übernehmen“* vs. *„Nur erhöhen“*).
  - Verknüpftes Profil = cleaner Live-Tracker (ohne manuelle Eingabefelder); nach *„Trennen“* stehen sofort alle manuellen Eingaben wieder bereit.
  - *Hinweis:* Im Spiel sollte unter `SkyBlock Menu → Settings → API Settings` die **Inventory API** aktiviert sein.
- **`Co-op`-Tab:**
  - Erscheint automatisch bei Co-op-Profilen und zeigt aktive Forge-Slots, `Quick Forge`-Level, Mining-Pets und Mining-/Forge-Lager aller Co-op-Mitglieder.
- **Live-Forge-Planer (`The Forge`):**
  - 1–7 Forge-Slots mit persistierten UTC-Offline-Timern, `Quick Forge` (HotM 0–20) + **Mayor Cole (−25 %)**, „Läuft seit …“-Eingabe, „Alle abholen“, „Was jetzt schmieden?“ sowie Windows-Tray-Benachrichtigungen mit Ton-/Lautstärke-Auswahl und Live-Tray-Tooltip.
- **Smarte Stufen-Logik & Side-Drawer:**
  - Automatisch lesbarste Stufe (`Base` / `Rough` ↔ `Enchanted` / `Flawed` ↔ `Block` / `Fine` ↔ `Flawless` / `Refined`) mit Stufen-Umschalter im rechten Side-Drawer.
  - Strikte Trennung zwischen craftbarem Rohstoff-Pool und fertig geschmiedeten Items (`Refined Diamond`, Plates, Drill Engines usw.).
  - Stufen-genaue Wiki-Links, `Esc` zum Schließen und Browser-Navigation (`←` `→`) in der dunklen Windows-Titelleiste.
- **Live-Anbindung ans Hypixel SkyBlock Wiki:**
  - Beliebige Items per `https://hypixelskyblock.minecraft.wiki/w/...`-Link hinzufügen, inkl. rekursiver Rezeptauflösung, lokalem Icon-Cache und wöchentlichem Auto-Sync.
- **Desktop-Komfort & Sicherheit:**
  - Dunkle Windows-Titelleiste, optionales Minimieren ins System-Tray beim Schließen (`X`), Sprachwechsel **Deutsch / English** und JSON-Backup (Export/Import).

---

<details>
<summary>Developer / Self-Hosting & Release Guide</summary>

### Development & Tests

```bash
# Install dependencies
npm install

# Development mode (backend with tsx watch + frontend with Vite HMR)
npm run dev

# Typecheck & unit tests (Vitest)
npm run typecheck
npm test

# Production build & start (serves both API and built client SPA)
npm run build
npm start

# Electron desktop dev mode & local NSIS build
npm run desktop:dev
npm run desktop:build
```

### Browser One-Click Start (Windows)

1. Ensure **Node.js LTS** (v20+) is installed.
2. Double-click **`start.bat`** in the project root (installs dependencies if needed, builds packages, starts `http://localhost:3001`, and opens the browser).
3. *(Optional)* Use **`Desktop-Verknuepfung-erstellen.bat`** to create a desktop shortcut.

### Publishing Updates via GitHub Releases (4 Steps)

1. Verify `publish` (`owner` and `repo`) in `electron-builder.yml`.
2. Bump `"version"` in root `package.json` (e.g. `"1.0.1"`).
3. Set a GitHub Personal Access Token (`repo` scope) in PowerShell:
   ```powershell
   $env:GH_TOKEN="your_github_token"
   ```
4. Build and publish the release:
   ```powershell
   npm run desktop:publish
   ```

### Optional Online Hosting

The server is a single-port application (`server/dist/index.js` serves `/api/*` and `client/dist`):

1. **Build:** `npm install && npm run build`
2. **Start:** `npm start` (reads `PORT`, `DB_PATH`, and `ICONS_DIR` from environment variables)
3. **Persistence:** Mount a persistent volume at `/app/server/data` (or configure `DB_PATH` and `ICONS_DIR`) on platforms like Railway, Render, Fly.io, or a VPS.
4. *(Optional)* Put the hosted instance behind a reverse proxy with authentication, as the app is designed as a single-user tracker.

</details>
