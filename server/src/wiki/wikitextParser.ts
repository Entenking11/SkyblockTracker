import { slugifyItemId, type ItemCategory, type ItemRarity, type RecipeType } from '@skyblock-tracker/shared';

export interface ParsedDrlNode {
  name: string;
  wikiTitle: string;
  qty: number;
  iconFile: string | null;
  children: ParsedDrlNode[];
}

export interface ExtractedWikiRecipe {
  itemId: string;
  name: string;
  wikiTitle: string;
  iconFile: string | null;
  recipeType: RecipeType;
  forgeTimeSec: number;
  outputQty: number;
  ingredients: Array<{
    itemId: string;
    name: string;
    wikiTitle: string;
    qty: number;
    iconFile: string | null;
  }>;
}

export interface ParsedInfobox {
  rarity: ItemRarity;
  upgradesFrom: string | null;
  hotmReq: number | null;
  category: ItemCategory;
}

const WIKI_ID_ALIASES: Record<string, string> = {
  redstone_dust: 'redstone',
  enchanted_redstone_dust: 'enchanted_redstone',
  enchanted_gold_ingot: 'enchanted_gold',
  enchanted_iron: 'enchanted_iron_ingot',
};

export function toCanonicalWikiItemId(rawName: string): string {
  const id = slugifyItemId(rawName);
  return WIKI_ID_ALIASES[id] ?? id;
}

export function normalizeWikiKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "'")
    .replace(/\s+/g, ' ');
}

export function extractWikiTitleFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Bitte gib eine Wiki-URL oder einen Itemnamen ein.');
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      throw new Error('Ungültige Wiki-URL.');
    }

    if (!url.hostname.includes('hypixelskyblock.minecraft.wiki') && !url.hostname.includes('minecraft.wiki')) {
      throw new Error('Bitte eine URL von hypixelskyblock.minecraft.wiki verwenden.');
    }

    const titleParam = url.searchParams.get('title');
    if (titleParam) {
      return decodeURIComponent(titleParam).replace(/_/g, ' ').trim();
    }

    let pathPart = url.pathname;
    if (pathPart.startsWith('/w/')) {
      pathPart = pathPart.slice(3);
    } else if (pathPart.startsWith('/wiki/')) {
      pathPart = pathPart.slice(6);
    } else {
      pathPart = pathPart.replace(/^\/+/, '');
    }

    const decoded = decodeURIComponent(pathPart).replace(/_/g, ' ').trim();
    if (!decoded) {
      throw new Error('Kein Item-Titel in der Wiki-URL gefunden.');
    }
    return decoded;
  }

  return trimmed.replace(/#.*$/, '').replace(/_/g, ' ').trim();
}

export function stripWikiMarkup(input: string): string {
  let text = input;
  // Unwrap simple formatting templates like {{Green|1}}, {{Color|...}}, {{bc}}
  for (let i = 0; i < 4; i++) {
    text = text.replace(/\{\{(?:Green|Aqua|Red|Gold|Purple|Pink|Gray|White|Blue|Yellow|Lime)\|([^|{}]+)\}\}/gi, '$1');
  }
  text = text.replace(/\{\{[^}]+\}\}/g, ' ');
  text = text.replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, '$1');
  text = text.replace(/<[^>]+>/g, ' ');
  text = text.replace(/'{2,}/g, '');
  return text.replace(/\s+/g, ' ').trim();
}

export function parseDurationToSeconds(rawText: string): number {
  const cleaned = stripWikiMarkup(rawText).toLowerCase();
  if (!cleaned) return 0;

  let total = 0;
  let matched = false;

  const dayMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:days?|tag(?:e|en)?|d\b)/i);
  if (dayMatch) {
    total += parseFloat(dayMatch[1].replace(',', '.')) * 86400;
    matched = true;
  }

  const hourMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:hours?|hrs?|stunden?|std\.?|h\b)/i);
  if (hourMatch) {
    total += parseFloat(hourMatch[1].replace(',', '.')) * 3600;
    matched = true;
  }

  const minMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:minutes?|mins?|minuten?|min\.?|m\b)/i);
  if (minMatch) {
    total += parseFloat(minMatch[1].replace(',', '.')) * 60;
    matched = true;
  }

  const secMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:seconds?|secs?|sekunden?|sek\.?|s\b)/i);
  if (secMatch) {
    total += parseFloat(secMatch[1].replace(',', '.'));
    matched = true;
  }

  return matched ? Math.round(total) : 0;
}

/**
 * Parses `The_Forge/Table` wikitext (which uses rowspan across Duration/HotM columns)
 * into a map of normalized item name -> { itemName, forgeTimeSec }.
 */
export function parseTheForgeTable(wikitext: string): Map<string, { itemName: string; forgeTimeSec: number }> {
  const result = new Map<string, { itemName: string; forgeTimeSec: number }>();
  const tableMatches = wikitext.match(/\{\|[\s\S]*?\|\}/g) ?? [];

  for (const table of tableMatches) {
    const rawRows = table.split(/\n\|-+/);
    const activeRowspans = new Map<number, { remaining: number; value: string }>();

    for (const rawRow of rawRows) {
      const lines = rawRow
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('{|') && !l.startsWith('|}') && !l.startsWith('!'));

      if (lines.length === 0) continue;

      // Expand cells (handle !! or || separators if single-line row)
      const rawCells: string[] = [];
      for (const line of lines) {
        if (line.startsWith('|')) {
          const body = line.slice(1);
          const split = body.split('||');
          for (const part of split) {
            rawCells.push(part.trim());
          }
        }
      }
      if (rawCells.length === 0) continue;

      // Map cells into logical columns respecting active rowspans
      const cols: string[] = [];
      let cellIdx = 0;
      for (let colIdx = 0; colIdx < 8; colIdx++) {
        const span = activeRowspans.get(colIdx);
        if (span && span.remaining > 0) {
          cols[colIdx] = span.value;
          span.remaining -= 1;
          if (span.remaining <= 0) activeRowspans.delete(colIdx);
          continue;
        }
        if (cellIdx >= rawCells.length) break;
        const cell = rawCells[cellIdx++];

        // Check for rowspan="N" | value
        const attrMatch = cell.match(/^([^|\n]*rowspan\s*=\s*["']?(\d+)["']?[^|\n]*)\|([\s\S]*)$/i);
        if (attrMatch) {
          const spanCount = parseInt(attrMatch[2], 10);
          const val = attrMatch[3].trim();
          cols[colIdx] = val;
          if (spanCount > 1) {
            activeRowspans.set(colIdx, { remaining: spanCount - 1, value: val });
          }
        } else {
          // Strip leading cell attributes like class="ct" | value (if not inside {{...}})
          const plainAttr = !cell.startsWith('{{') && !cell.startsWith('[[')
            ? cell.match(/^(?:class|style|data-[^=]+)\s*=[^|]+\|([\s\S]*)$/i)
            : null;
          cols[colIdx] = plainAttr ? plainAttr[1].trim() : cell;
        }
      }

      if (cols.length < 4) continue;

      // Identify item name from col 1 (or col 0 slot)
      const nameSource = cols[1] || cols[0];
      const linkMatch = nameSource.match(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/);
      const slotMatch = cols[0]?.match(/\{\{Slot\|([^|}]+)/i);
      const itemName = (linkMatch ? linkMatch[1] : slotMatch ? slotMatch[1] : stripWikiMarkup(nameSource)).trim();
      if (!itemName) continue;

      const durationSec = parseDurationToSeconds(cols[3] || '');
      if (durationSec > 0) {
        result.set(normalizeWikiKey(itemName), { itemName, forgeTimeSec: durationSec });
        if (linkMatch?.[2]) {
          result.set(normalizeWikiKey(linkMatch[2]), { itemName, forgeTimeSec: durationSec });
        }
      }
    }
  }

  return result;
}

function parseSingleDrlListItem(liContent: string): Omit<ParsedDrlNode, 'children'> | null {
  const fileMatch = liContent.match(/\[\[File:([^|\]]+)/i);
  const iconFile = fileMatch ? fileMatch[1].trim() : null;

  // Quantity inside <span class="light-color ...">...</span> (possibly wrapped in <abbr ...>1,280</abbr>)
  const qtySpanMatch = liContent.match(/<span[^>]*class="[^"]*color-[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
  let qty = 1;
  if (qtySpanMatch) {
    const qtyText = qtySpanMatch[1].replace(/<[^>]+>/g, '').replace(/,/g, '').trim();
    const parsed = parseFloat(qtyText);
    if (Number.isFinite(parsed) && parsed > 0) {
      qty = parsed;
    }
  }

  // Extract wiki item link (ignore the [[File:...]] link)
  const withoutFiles = liContent.replace(/\[\[File:[^\]]+\]\]/gi, '');
  const linkMatch = withoutFiles.match(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/);
  if (!linkMatch) return null;

  const wikiTitle = linkMatch[1].trim();
  const displayName = (linkMatch[2] || linkMatch[1]).trim();
  return {
    name: displayName || wikiTitle,
    wikiTitle,
    qty,
    iconFile,
  };
}

/**
 * Parses the expanded HTML/wikitext output of MediaWiki `action=expandtemplates` on `{{DRL|/.../}}`.
 */
export function parseExpandedDrlTree(html: string): ParsedDrlNode | null {
  const tokenRegex = /(<ul\b[^>]*>|<\/ul>|<li\b[^>]*>|<\/li>)/gi;
  const stack: Array<{ node: ParsedDrlNode | null; children: ParsedDrlNode[] }> = [];
  let root: ParsedDrlNode | null = null;

  let lastIndex = 0;
  let currentLiBuffer = '';
  let insideLiHeader = false;
  const nodeStack: ParsedDrlNode[] = [];

  const flushLiHeader = () => {
    if (!insideLiHeader) return;
    insideLiHeader = false;
    const parsed = parseSingleDrlListItem(currentLiBuffer);
    currentLiBuffer = '';
    if (!parsed) return;
    const node: ParsedDrlNode = { ...parsed, children: [] };
    if (nodeStack.length > 0) {
      nodeStack[nodeStack.length - 1].children.push(node);
    } else if (!root) {
      root = node;
    }
    nodeStack.push(node);
    stack.push({ node, children: node.children });
  };

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const between = html.slice(lastIndex, match.index);
    if (insideLiHeader) {
      currentLiBuffer += between;
    }
    lastIndex = tokenRegex.lastIndex;

    if (tag.startsWith('<ul')) {
      flushLiHeader();
    } else if (tag.startsWith('<li')) {
      flushLiHeader();
      insideLiHeader = true;
      currentLiBuffer = '';
    } else if (tag === '</li>') {
      flushLiHeader();
      if (nodeStack.length > 0) {
        nodeStack.pop();
      }
      if (stack.length > 0) {
        stack.pop();
      }
    } else if (tag === '</ul>') {
      flushLiHeader();
    }
  }

  return root;
}

function isCoinName(name: string): boolean {
  const n = name.trim().toLowerCase();
  return n === 'coin' || n === 'coins';
}

/**
 * Converts a DRL cumulative tree into per-1-unit direct recipes for every node.
 */
export function extractRecipesFromDrlTree(
  root: ParsedDrlNode,
  forgeDurations: Map<string, { itemName: string; forgeTimeSec: number }>
): Map<string, ExtractedWikiRecipe> {
  const recipes = new Map<string, ExtractedWikiRecipe>();

  function visit(node: ParsedDrlNode): void {
    const itemId = toCanonicalWikiItemId(node.wikiTitle || node.name);
    if (!itemId || isCoinName(node.name)) return;

    const cleanChildren = node.children.filter((c) => !isCoinName(c.name) && !isCoinName(c.wikiTitle));
    const forgeMatch =
      forgeDurations.get(normalizeWikiKey(node.wikiTitle)) ??
      forgeDurations.get(normalizeWikiKey(node.name));

    if (cleanChildren.length > 0) {
      const parentQty = node.qty > 0 ? node.qty : 1;
      const ingredients = cleanChildren.map((child) => {
        const rawUnitQty = child.qty / parentQty;
        const unitQty = Math.abs(rawUnitQty - Math.round(rawUnitQty)) < 1e-6
          ? Math.round(rawUnitQty)
          : Math.round(rawUnitQty * 10000) / 10000;
        return {
          itemId: toCanonicalWikiItemId(child.wikiTitle || child.name),
          name: child.name,
          wikiTitle: child.wikiTitle || child.name,
          qty: unitQty,
          iconFile: child.iconFile,
        };
      });

      const isForge = Boolean(forgeMatch && forgeMatch.forgeTimeSec > 0);
      recipes.set(itemId, {
        itemId,
        name: node.name,
        wikiTitle: node.wikiTitle || node.name,
        iconFile: node.iconFile,
        recipeType: isForge ? 'forge' : 'craft',
        forgeTimeSec: forgeMatch?.forgeTimeSec ?? 0,
        outputQty: 1,
        ingredients,
      });

      for (const child of cleanChildren) {
        visit(child);
      }
    } else if (!recipes.has(itemId)) {
      recipes.set(itemId, {
        itemId,
        name: node.name,
        wikiTitle: node.wikiTitle || node.name,
        iconFile: node.iconFile,
        recipeType: 'none',
        forgeTimeSec: 0,
        outputQty: 1,
        ingredients: [],
      });
    }
  }

  visit(root);
  return recipes;
}

export function parseRarityCode(raw: string | undefined): ItemRarity {
  if (!raw) return 'common';
  const v = raw.trim().toLowerCase();
  if (v === 'u' || v.includes('uncommon')) return 'uncommon';
  if (v === 'r' || v.includes('rare')) return 'rare';
  if (v === 'e' || v.includes('epic')) return 'epic';
  if (v === 'l' || v.includes('legendary')) return 'legendary';
  if (v === 'm' || v.includes('mythic')) return 'mythic';
  if (v === 'd' || v.includes('divine')) return 'divine';
  return 'common';
}

export function parseRomanOrInt(raw: string): number | null {
  const numMatch = raw.match(/\b(\d+)\b/);
  if (numMatch) return parseInt(numMatch[1], 10);
  const romans: Record<string, number> = {
    I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10,
  };
  const rMatch = raw.toUpperCase().match(/\b(X|IX|VIII|VII|VI|V|IV|III|II|I)\b/);
  return rMatch ? (romans[rMatch[1]] ?? null) : null;
}

export function parseInfobox(wikitext: string): ParsedInfobox {
  const rarityMatch = wikitext.match(/\|\s*rarity\s*=\s*([^\n|}]+)/i);
  const upgradesMatch = wikitext.match(/\|\s*upgrades_from\s*=\s*([^\n|}]+)/i);
  const hotmMatch = wikitext.match(/\|\s*(?:hotm_requirement|collection)\s*=\s*([^\n|}]+)/i);
  const typeMatch = wikitext.match(/\|\s*type\s*=\s*([^\n|}]+)/i);

  const upgradesClean = upgradesMatch ? stripWikiMarkup(upgradesMatch[1]) : '';
  const typeClean = typeMatch ? stripWikiMarkup(typeMatch[1]).toLowerCase() : '';
  let category: ItemCategory = 'other';
  if (typeClean.includes('drill') || typeClean.includes('pickaxe') || typeClean.includes('armor') || typeClean.includes('gauntlet') || wikitext.includes('Infobox/Armor')) {
    category = 'gear';
  } else if (wikitext.toLowerCase().includes('the forge')) {
    category = 'forged';
  }

  return {
    rarity: parseRarityCode(rarityMatch?.[1]),
    upgradesFrom: upgradesClean ? slugifyItemId(upgradesClean) : null,
    hotmReq: hotmMatch ? parseRomanOrInt(hotmMatch[1]) : null,
    category,
  };
}

function parseSlotToken(token: string): { name: string; qty: number } | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  // Format: "Item Name, 32" or "Item Name"
  const parts = trimmed.split(',').map((p) => p.trim());
  const rawName = parts[0].replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, '$1').trim();
  if (!rawName) return null;
  const qty = parts[1] ? parseFloat(parts[1]) : 1;
  return {
    name: rawName,
    qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
  };
}

export function parseCraftingRecipeTable(wikitext: string): Array<{ name: string; qty: number }> | null {
  // 1. Enchanted Crafting Recipe Row: 5 slots of Input * qty
  const enchMatch = wikitext.match(/\{\{Enchanted Crafting Recipe Row([\s\S]*?)\}\}/i);
  if (enchMatch) {
    const body = enchMatch[1];
    const inputMatch = body.match(/\|\s*(?:Input|Base)\s*=\s*([^\n|]+)/i);
    if (inputMatch) {
      const parsed = parseSlotToken(inputMatch[1]);
      if (parsed && !isCoinName(parsed.name)) {
        return [{ name: parsed.name, qty: parsed.qty * 5 }];
      }
    }
  }

  // 2. Standard 3x3 Crafting Recipe Row (A1..C3)
  const craftRowMatch = wikitext.match(/\{\{Crafting Recipe Row([\s\S]*?)\}\}/i);
  if (craftRowMatch) {
    const body = craftRowMatch[1];
    const slots = ['A1', 'B1', 'C1', 'A2', 'B2', 'C2', 'A3', 'B3', 'C3'];
    const totals = new Map<string, { name: string; qty: number }>();

    for (const slot of slots) {
      const m = body.match(new RegExp(`\\|\\s*${slot}\\s*=\\s*([^\\n|]+)`, 'i'));
      if (!m) continue;
      // Handle animated recipes separated by ; (take first frame)
      const firstFrame = m[1].split(';')[0].trim();
      const parsed = parseSlotToken(firstFrame);
      if (parsed && !isCoinName(parsed.name)) {
        const key = normalizeWikiKey(parsed.name);
        const prev = totals.get(key);
        if (prev) prev.qty += parsed.qty;
        else totals.set(key, { name: parsed.name, qty: parsed.qty });
      }
    }
    if (totals.size > 0) {
      return [...totals.values()];
    }
  }

  // 3. {{RL|1 Bejeweled Handle|4 Refined Mithril}} or {{BZC|*5 Refined Mithril *1 Golden Plate}}
  const rlMatch = wikitext.match(/\{\{RL\|([^}]+)\}\}/i);
  if (rlMatch) {
    const parts = rlMatch[1].split('|').map((p) => p.trim()).filter(Boolean);
    const list: Array<{ name: string; qty: number }> = [];
    for (const part of parts) {
      const m = part.match(/^(\d+(?:,\d+)*)\s+(.+)$/);
      if (m) {
        const qty = parseInt(m[1].replace(/,/g, ''), 10);
        const name = m[2].trim();
        if (!isCoinName(name) && qty > 0) list.push({ name, qty });
      }
    }
    if (list.length > 0) return list;
  }

  return null;
}

export function parseObtainingProse(wikitext: string): {
  isForge: boolean;
  forgeTimeSec: number;
  ingredients: Array<{ name: string; qty: number }>;
  drlTarget: string | null;
} {
  const obtainingMatch = wikitext.match(/==\s*Obtaining\s*==([\s\S]*?)(?=\n==\s*[^=]|\z)/i);
  const section = obtainingMatch ? obtainingMatch[1] : wikitext;

  const drlMatch = section.match(/\{\{DRL\|\/([^/}]+)\/\}\}/i) ?? wikitext.match(/\{\{DRL\|\/([^/}]+)\/\}\}/i);
  const drlTarget = drlMatch ? drlMatch[1].trim() : null;

  const isForge =
    /The Forge|forged|Forging/i.test(section) ||
    Boolean(drlTarget);

  let forgeTimeSec = 0;
  // Look for "takes {{Green|1}} day and {{Green|6}} hours to forge" or "and 18 hours to forge"
  const durationPhrase = section.match(/(?:takes|and)\s+([^\n.]{3,80}?)\s+to\s+forge/i);
  if (durationPhrase) {
    forgeTimeSec = parseDurationToSeconds(durationPhrase[1]);
  }

  // Extract {{Item|Name|amount=N}} and {{RD|Nx Name|...}}
  const ingredients = new Map<string, { name: string; qty: number }>();
  const itemMatches = section.matchAll(/\{\{Item\|([^|}]+)(?:\|([^}]*))?\}\}/gi);
  for (const m of itemMatches) {
    const name = m[1].trim();
    const params = m[2] || '';
    const amtMatch = params.match(/amount\s*=\s*(\d+)/i);
    if (amtMatch && !isCoinName(name)) {
      const qty = parseInt(amtMatch[1], 10);
      if (qty > 0) {
        ingredients.set(normalizeWikiKey(name), { name, qty });
      }
    }
  }

  const rdMatches = section.matchAll(/\{\{RD\|(\d+(?:,\d+)*)\s*x\s*([^|}]+)/gi);
  for (const m of rdMatches) {
    const qty = parseInt(m[1].replace(/,/g, ''), 10);
    const name = m[2].trim();
    if (qty > 0 && !isCoinName(name)) {
      ingredients.set(normalizeWikiKey(name), { name, qty });
    }
  }

  return {
    isForge,
    forgeTimeSec,
    ingredients: [...ingredients.values()],
    drlTarget,
  };
}
