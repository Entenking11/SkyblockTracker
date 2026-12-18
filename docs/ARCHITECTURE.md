# Architektur, SQLite-Schema & Wiki-Parser-Konzept

## 1. Architektur-Überblick

Die Anwendung ist als modulares Monorepo (npm Workspaces) mit drei Schichten aufgebaut:

- **`shared/`**: Reiner TypeScript-Domain-Kern (ohne Node- oder DOM-Abhängigkeiten), der identisch im Backend und Frontend läuft:
  - Komprimierungs- & Stufenlogik (`Base` / `Rough` ↔ `Enchanted` / `Flawed` ↔ `Enchanted Block` / `Fine` ↔ `Flawless` / `Refined`)
  - Rekursive Rezeptauflösung inkl. Drill-Upgrade-Ketten (`upgradesFrom` / „Nur Upgrade“) und Anrechnung fertiger Bauteile & laufender Forge-Slots
  - Abhängigkeitsbewusster Multi-Slot-Forge-Zeitplaner (Quick Forge 0–20, 1–7 Slots, kritischer Pfad, „Was jetzt schmieden?“-Priorisierung)
  - Vollständige Seed-Daten für Titanium Drills (`DR-X355` → `Divan's Drill`) und `Armor of Divan`
- **`server/`**: Node.js + Express + TypeScript + SQLite (standardmäßig `server/data/tracker.db`):
  - REST-API für Listen, Ziele, gemeinsames Lager, Live-Forge-Slots, Rezepte, Einstellungen und JSON-Backups
  - **MediaWiki-API-Client** (`https://hypixelskyblock.minecraft.wiki/api.php`) ohne Browser-Scraping
  - **Rekursiver Wikitext-/DRL-Parser** + lokaler **Icon-Festplattencache** (`server/data/icons/`)
  - Geplanter **Background-Sync-Scheduler** (wöchentlich / täglich / manuell), der niemals Lager, Timer, Listen oder manuelle Rezept-Overrides überschreibt
  - Im Produktionsbetrieb liefert der Express-Server zusätzlich das gebaute React-Frontend (`client/dist`) aus (Ein-Port-Architektur).
- **`client/`**: React + TypeScript + Vite + Tailwind CSS + `lucide-react` im dunklen SkyCrypt-inspirierten Design mit sofortiger Client-seitiger Neuberechnung (`useMemo`) und optimistischer Persistenz.

---

## 2. SQLite-Datenbankschema

Die Datenbank läuft im WAL-Modus mit aktivierten Foreign Keys:

1. **`items`**: `id` (PK), `name`, `wiki_title`, `wiki_url`, `category` (`ore|gemstone|drop|forged|gear|other`), `rarity`, `compression_family`, `compression_tier`, `base_units`, `icon_file`, `updated_at`
2. **`recipes`**: `item_id` (PK, FK `items`), `recipe_type` (`forge|craft|none`), `forge_time_sec`, `output_qty`, `upgrades_from`, `hotm_req`, `ingredients_json`, `source` (`seed|wiki|manual`), `is_manual_override`, `updated_at`
3. **`goal_lists`**: `id` (PK), `name`, `active` (0/1), `sort_order`, `created_at`
4. **`goal_items`**: `id` (PK), `list_id` (FK `goal_lists` ON DELETE CASCADE), `item_id`, `quantity`, `upgrade_only` (0/1), `completed` (0/1), `completed_at`, `sort_order`
5. **`inventory_pool`**: `item_id` (PK), `quantity_base` (REAL, exakt in Grund-Einheiten gespeichert), `updated_at`
6. **`active_forge_slots`**: `id` (PK), `slot_number` (1–7), `item_id`, `quantity`, `started_at`, `ends_at`, `base_duration_sec`, `effective_duration_sec`, `quick_forge_level`, `notified`
7. **`settings`**: `key` (PK), `value_json` (`quickForgeLevel`, `unlockedForgeSlots`, `countFinishedPartsTowardRaw`, `wikiSyncInterval`, `notificationsEnabled`, `notificationSound`, `lastWikiSyncAt`, `lastWikiSyncStatus`, `lastWikiSyncMessage`)
8. **`wiki_forge_durations`**: `normalized_name` (PK), `item_name`, `forge_time_sec`, `updated_at` (gecacht aus `The_Forge/Table`)
9. **`wiki_page_cache`**: `title` (PK), `wikitext`, `drl_html`, `fetched_at`

---

## 3. Konzept des rekursiven Wiki-Parsers

1. **Titel-Extraktion**: Akzeptiert Wiki-URLs (`https://hypixelskyblock.minecraft.wiki/w/...`) oder reine Itemnamen, entfernt `#Anker` / Query-Parameter und decodiert URL-Zeichen.
2. **Primärer Pfad (`{{DRL|/.../}}`)**:
   - Viele Forge-/Mining-Items im Hypixel SkyBlock Wiki nutzen `Template:DRL` (`Detailed Resource List`).
   - Über `action=expandtemplates` liefert die MediaWiki API den kompletten verschachtelten HTML-Baum (`<ul><li>...`).
   - Da `DRL` die Mengen **kumulativ** für das Wurzel-Item angibt (z. B. `8× Refined Titanium` → `128× Enchanted Titanium` → `20.480× Titanium`), teilt der Parser jede Kind-Menge durch die Eltern-Menge (`128 / 8 = 16`), um exakte **1-Einheits-Rezepte** für jeden Zwischenschritt zu gewinnen.
   - Forge-Zeiten werden aus der gecachten Wiki-Tabelle `The_Forge/Table` (inkl. `rowspan`-Vererbung) bzw. dem `Obtaining`-Fließtext zugeordnet.
3. **Sekundärer Pfad (Wikitext-Parser & Rekursion)**:
   - Falls kein `DRL`-Baum existiert, parst `wikitextParser.ts` die Vorlagen `{{Enchanted Crafting Recipe Row}}` (5×32 = 160), `{{Crafting Recipe Row}}` (A1–C3 Grid), `{{RL|...}}` und `Obtaining`-Fließtext/Tabellen.
   - Fehlende Unter-Items werden mit Zyklusschutz (`visited`-Set) und Tiefenlimit (max. 8) rekursiv nachgeladen.
   - `Coins` / `Coin` werden gezielt herausgefiltert (reiner Farm- & Forging-Fokus).
4. **Icon-Caching & Schutz manueller Anpassungen**:
   - Icons werden über `File:`-Metadaten bzw. `{{Slot|<Name>}}` geladen und lokal in `server/data/icons/` gespeichert (inkl. SVG-Fallback).
   - Rezepte mit `is_manual_override = 1` („Rezept bearbeiten“) werden beim automatischen oder manuellen Wiki-Sync niemals überschrieben.
