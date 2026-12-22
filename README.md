<div align="center">

<img src="electron/assets/icon.png" alt="SkyBlock Mining & Forging Tracker" width="88" />

# SkyBlock Mining & Forging Tracker

Desktop tracker for **Hypixel SkyBlock** mining &amp; forging (Windows). Just raw mats, crafting steps and real Forge timers, no coin or Bazaar stuff.

[![Latest Release](https://img.shields.io/github/v/release/Entenking11/SkyblockTracker?style=for-the-badge&color=10b981&label=Release)](https://github.com/Entenking11/SkyblockTracker/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Entenking11/SkyblockTracker/total?style=for-the-badge&color=3b82f6)](https://github.com/Entenking11/SkyblockTracker/releases/latest)
[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=for-the-badge&logo=windows)](https://github.com/Entenking11/SkyblockTracker/releases/latest)
[![UI](https://img.shields.io/badge/UI-EN%20%7C%20DE-f59e0b?style=for-the-badge)](#deutsch)

**[Download the latest release](https://github.com/Entenking11/SkyblockTracker/releases/latest)**

<sub><a href="#getting-started">Getting started</a> &nbsp;·&nbsp; <a href="#screenshots">Screenshots</a> &nbsp;·&nbsp; <a href="#features">Features</a> &nbsp;·&nbsp; <a href="#deutsch">Deutsch</a></sub>

</div>

## What it does

Pick what you want to build, and the tracker tells you exactly what is still missing, from the first ore to the last Forge slot.

- **Know what to mine next.** Add a drill, armor set, pet or any Wiki item. You get one list of raw materials to mine, then the parts to forge.
- **No API key, no typing.** Your items sync from your Minecraft name alone, live while Minecraft is running.
- **Forge timers that keep running.** Up to 7 slots count down even when the app or PC is off, with a tray alert when something is done.
- **See where your stock comes from.** Click any material to see how many Diamonds, Enchanted Diamonds and Blocks make up your total.
- **Co-op aware.** Check your Co-op mates' Forge slots and storage, read-only.

## Getting started

1. Download **`SkyBlock-Mining-Tracker-Setup-*.exe`** from the [latest release](https://github.com/Entenking11/SkyblockTracker/releases/latest).
2. Run the 1-click installer (no admin needed) and enter your Minecraft name in the short setup.
3. For live sync, turn on the **Inventory API** in game (`SkyBlock Menu -> Settings -> API Settings`).

Updates install in the background. Your data stays on your PC.

> [!NOTE]
> Windows SmartScreen might show up on first start because the installer is not code-signed yet (*More info -> Run anyway*). Signing is prepared, see [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md).

## Screenshots

<div align="center">

<img src="docs/screenshots/ziele-dunkel.png" alt="Goals tab: your goals on the left, everything still needed on the right" width="760" />
<p><sub><strong>Goals:</strong> everything still needed, split into what you mine and what you forge.</sub></p>

<br />

<img src="docs/screenshots/seitenleiste-diamant.png" alt="Item detail panel with stock breakdown" width="760" />
<p><sub><strong>Item details:</strong> how your total is made up, tier by tier.</sub></p>

<br />

<img src="docs/screenshots/lager-dunkel.png" alt="Storage tab" width="760" />
<p><sub><strong>Storage:</strong> materials on the left, Wardrobe sets and drills on the right.</sub></p>

<br />

<table>
  <tr>
    <td><img src="docs/screenshots/ziele-hell.png" alt="Goals tab in light mode" width="400" /></td>
    <td><img src="docs/screenshots/lager-hell.png" alt="Storage tab in light mode" width="400" /></td>
  </tr>
</table>
<p><sub><strong>Styles &amp; backgrounds:</strong> Clear, Midnight, Deep or Light, with Mithril, Sapphire, Amethyst or Jade as accent and seven backgrounds (Glow, Dots, Grain, Crystal, Contours, Grid, None).</sub></p>

</div>

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <p><strong>Goals</strong></p>
      <code>DR-X355</code> up to <code>Divan's Drill</code>, <code>Armor of Divan</code>, Forge-NPC gear, Pets (rarities + Kat upgrades) or any Hypixel Wiki URL. What is missing is split into <em>Mine</em> and <em>Forge</em>.
    </td>
    <td width="50%" valign="top">
      <p><strong>Profile Sync (No API Key)</strong></p>
      Pulls Inventory, Ender Chest, Backpacks, Sacks, Wardrobe, Forge slots, <code>Quick Forge</code> &amp; Pets just from your Minecraft name. Checks live while Minecraft runs, every 5 min otherwise.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <p><strong>Forge Planner (1–7 Slots)</strong></p>
      Offline timestamp timers, a <em>"Start now"</em> list of parts you can forge with what you own, plus Windows tray popups &amp; custom alert sounds.
    </td>
    <td width="50%" valign="top">
      <p><strong>Storage &amp; Wardrobe</strong></p>
      Searchable material list next to your Wardrobe sets and drills. Click an item to see which tiers your total is made of. A small HotM planner shows how much powder a perk still needs.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <p><strong>Co-op View</strong></p>
      Read-only tab for your Co-op teammates' Forge slots, Pets and mining items.
    </td>
    <td width="50%" valign="top">
      <p><strong>Setup &amp; Auto-Update</strong></p>
      Short first-launch wizard, full offline manual mode, background updates via GitHub Releases, four styles with accent colors and backgrounds, a compact mode for a narrow window, and an <strong>EN / DE</strong> language switch.
    </td>
  </tr>
</table>

<br />

---

## Deutsch

<details>
<summary><strong>Deutsche Beschreibung &amp; Installation aufklappen</strong></summary>

<br />

Desktop-Tracker für **Hypixel SkyBlock** Mining &amp; Forging (Windows). Nur Rohstoffe, Crafting-Schritte und echte Forge-Timer, ohne Coin- oder Bazaar-Kram.

### Was die App macht

Wähl aus, was du bauen willst, und der Tracker zeigt dir genau, was noch fehlt, vom ersten Erz bis zum letzten Forge-Slot.

- **Wissen, was du als Nächstes abbaust.** Drill, Rüstung, Pet oder ein beliebiges Wiki-Item hinzufügen. Du bekommst eine Liste mit Rohstoffen zum Abbauen und danach die Teile zum Schmieden.
- **Kein API-Key, kein Abtippen.** Deine Items werden nur über deinen Minecraft-Namen synchronisiert, live, solange Minecraft läuft.
- **Forge-Timer, die weiterlaufen.** Bis zu 7 Slots zählen auch weiter, wenn App oder PC aus sind, mit Tray-Meldung, sobald etwas fertig ist.
- **Sehen, woher dein Bestand kommt.** Ein Klick auf ein Material zeigt, wie viele Diamonds, Enchanted Diamonds und Blocks deine Summe ergeben.
- **Co-op inklusive.** Forge-Slots und Lager deiner Co-op-Mitglieder ansehen, nur lesend.

### Installation

1. Lade **`SkyBlock-Mining-Tracker-Setup-*.exe`** unter [**Latest Release**](https://github.com/Entenking11/SkyblockTracker/releases/latest) herunter.
2. Starte den 1-Klick-Installer (braucht keine Admin-Rechte) und gib im kurzen Setup deinen Minecraft-Namen ein.
3. Für den Live-Sync im Spiel die **Inventory API** aktivieren (`SkyBlock Menu -> Settings -> API Settings`).

Updates installieren sich im Hintergrund. Deine Daten bleiben auf deinem PC.

> [!NOTE]
> Da der Installer noch nicht signiert ist, meldet sich beim ersten Start evtl. Windows SmartScreen (*Weitere Informationen -> Trotzdem ausführen*). Das Signieren ist vorbereitet, siehe [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md).

### Features

<table>
  <tr>
    <td width="50%" valign="top">
      <p><strong>Ziele</strong></p>
      <code>DR-X355</code> bis <code>Divan's Drill</code>, <code>Armor of Divan</code>, Forge-NPC-Kategorien, Pets (Rarities + Kat-Upgrades) oder eigene Hypixel-Wiki-Links. Was fehlt, ist in <em>Abbauen</em> und <em>Schmieden</em> aufgeteilt.
    </td>
    <td width="50%" valign="top">
      <p><strong>Profil-Sync ohne API-Key</strong></p>
      Holt Inventar, Ender Chest, Backpacks, Sacks, Wardrobe, Forge-Slots, <code>Quick Forge</code> &amp; Pets nur über deinen Minecraft-Namen. Live, solange Minecraft läuft, sonst alle 5 Min.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <p><strong>Forge-Planer (1–7 Slots)</strong></p>
      Offline-Zeitstempel-Timer, Liste „Jetzt starten“ mit Teilen, die du mit deinem Lager direkt schmieden kannst, plus Tray-Popup &amp; wählbaren Signalton.
    </td>
    <td width="50%" valign="top">
      <p><strong>Lager &amp; Wardrobe</strong></p>
      Durchsuchbare Materialliste neben deinen Wardrobe-Sets und Drills. Ein Klick auf ein Item zeigt, aus welchen Stufen sich dein Bestand zusammensetzt. Ein kleiner HotM-Planer zeigt, wie viel Powder für einen Perk noch fehlt.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <p><strong>Co-op-Ansicht</strong></p>
      Leseansicht für Forge-Slots, Pets und Mining-Items deiner Co-op-Mitglieder.
    </td>
    <td width="50%" valign="top">
      <p><strong>Setup &amp; Auto-Update</strong></p>
      Kurzer Assistent beim ersten Start, voller Offline-Modus, Hintergrund-Updates über GitHub Releases, vier Stile mit wählbarer Akzentfarbe und Hintergrund, ein Kompaktmodus für ein schmales Fenster sowie Umschalter für <strong>DE / EN</strong>.
    </td>
  </tr>
</table>

<br />

</details>

---

## Disclaimer & Credits

<details>
<summary><strong>AI Transparency, Credits &amp; Legal Disclaimer</strong></summary>

<br />

**Developer & AI Transparency**
- I am new to programming, and this project was created largely with AI assistance using **Gemini (Carbon / Neon)** and **Claude** in order to build a genuinely useful tool for the Hypixel SkyBlock community.
- At the same time, I have deep respect and appreciation for software developers and open-source maintainers who write, architect, and debug code by hand without AI. This project only exists thanks to the ecosystem, tools, and APIs built by them.

**External APIs & Data Sources**
- **[Elite SkyBlock API](https://api.eliteskyblock.com)**: Pulls public SkyBlock profile data (Inventory, Ender Chest, Backpacks, Sacks, Wardrobe, Forge slots, `Quick Forge`, Pets and Co-op members).
- **[Hypixel SkyBlock Wiki (MediaWiki API)](https://hypixelskyblock.minecraft.wiki/api.php)**: Resolves custom Wiki recipes and downloads official item icons into local cache.
- **GitHub Releases &amp; [Shields.io](https://shields.io/)**: Handles background updates (`electron-updater`) and README status badges.

**Third-Party Libraries & Stack**
- **Desktop &amp; Packaging:** Electron, `electron-builder` (NSIS), `electron-updater`, `rcedit`
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, `lucide-react`, Inter &amp; Chakra Petch fonts (`@fontsource`, SIL Open Font License)
- **Backend &amp; Storage:** Node.js, Express, SQLite (`better-sqlite3`)

**Legal Disclaimer, Privacy & Non-Affiliation**
- **No Warranty ("AS IS"):** This software is provided free of charge **"AS IS"**, without warranty of any kind, express or implied. Use is entirely at your own risk — the author assumes no liability for any damages, data loss, inaccurate calculations, or issues resulting from downloading or running this application.
- **Standalone External Tool (Fair Play):** This app runs strictly outside Minecraft as a read only planning and tracking utility. It does not modify the Minecraft client, inject code, automate gameplay, send inputs, or connect to Hypixel game servers.
- **Privacy & Local Data:** No telemetry, tracking, or account credentials are ever collected or transmitted (the app never asks for passwords, Microsoft logins, or Hypixel API keys). All tracker data and cached icons stay locally on your device; optional profile sync only queries public profile endpoints via your Minecraft username.
- **Trademarks & Intellectual Property:** Unofficial fan project — not affiliated with, endorsed, sponsored, or approved by **Hypixel Inc.**, **Mojang Studios**, or **Microsoft**. All game assets, item names, and icons remain the property of their respective owners and Wiki contributors, and all third-party libraries remain under their respective open-source licenses.

</details>

---

<div align="center">
  <sub><a href="https://github.com/Entenking11/SkyblockTracker/releases">Releases</a> &nbsp;·&nbsp; <a href="https://github.com/Entenking11/SkyblockTracker/issues">Report a Bug</a></sub>
</div>
