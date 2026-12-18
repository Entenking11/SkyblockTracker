import { useEffect, useState } from 'react';
import { Check, ChevronRight, ExternalLink, Flame, Pencil, Wrench, X } from 'lucide-react';
import {
  convertBaseToTier,
  countOwnedPetsAtLeastRarity,
  formatCompactNumber,
  formatForgeFinishTime,
  formatPetRarityLabel,
  getCompressionFamilyByItem,
  getForgeSlotRemainingSec,
  getHighestOwnedPetRarity,
  getPetDefinition,
  getPetPoolKey,
  isPowderItemId,
  normalizePetRarity,
  parsePetPoolKey,
  parseSmartQuantityInput,
  pickBestReadableTier,
  type ActiveForgeSlot,
  type CoopMemberSnapshot,
  type ForgeStepNeed,
  type InstalledDrillPart,
  type ItemDefinition,
  type ItemRarity,
  type PetRarity,
  type RawMaterialNeed,
  type RecipeDefinition,
  type SyncedDrill,
  type WardrobeArmorPiece,
  type WardrobeGemstoneSlot,
} from '@skyblock-tracker/shared';
import { useNow } from '../hooks/useNow';
import { useI18n } from '../i18n/I18nContext';
import {
  GEM_DOT_CLASS,
  RARITY_BORDER_CLASS,
  RARITY_LABEL,
  RARITY_TEXT_CLASS,
  titleCap,
  toRoman,
} from '../utils/rarity';
import { ItemIcon } from './ItemIcon';

export type DrawerSelection =
  | {
      kind: 'raw';
      itemId: string;
      tierId?: string | null;
      selectionKey?: string;
      coopMemberUuid?: string;
    }
  | {
      kind: 'forge';
      itemId: string;
      tierId?: string | null;
      selectionKey?: string;
      coopMemberUuid?: string;
      activeSlotId?: string;
    }
  | {
      kind: 'pool';
      itemId: string;
      tierId?: string | null;
      selectionKey?: string;
      coopMemberUuid?: string;
    }
  | {
      kind: 'armor';
      itemId: string;
      selectionKey: string;
      piece: WardrobeArmorPiece;
      setTitle: string;
      slotNumber: number;
      equipped: boolean;
      tierId?: null;
      coopMemberUuid?: string;
    }
  | {
      kind: 'drill';
      itemId: string;
      selectionKey: string;
      drill: SyncedDrill;
      tierId?: null;
      coopMemberUuid?: string;
    };

export function isSameDrawerSelection(a: DrawerSelection | null, b: DrawerSelection | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.kind === b.kind &&
    a.itemId === b.itemId &&
    (a.tierId ?? null) === (b.tierId ?? null) &&
    (a.selectionKey ?? null) === (b.selectionKey ?? null) &&
    (a.coopMemberUuid ?? null) === (b.coopMemberUuid ?? null)
  );
}

interface ItemDetailDrawerProps {
  selection: DrawerSelection | null;
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  inventoryPool: Record<string, number>;
  poolBreakdown?: Record<string, Record<string, number>>;
  rawMaterials: RawMaterialNeed[];
  forgeSteps: ForgeStepNeed[];
  activeForgeSlots?: ActiveForgeSlot[];
  coopMembers?: CoopMemberSnapshot[];
  activeSlotsCount: number;
  unlockedSlotsCount: number;
  readOnlyMode?: boolean;
  escDisabled?: boolean;
  onClose: () => void;
  onSelectItem?: (sel: DrawerSelection) => void;
  onChangePoolQuantity: (itemId: string, nextBaseQty: number, undoPrev?: number, label?: string) => void;
  onStartForge: (itemId: string, elapsedSec?: number) => Promise<void>;
  onOpenRecipeEditor: (itemId: string) => void;
}

function buildWikiUrl(name: string): string {
  return `https://hypixelskyblock.minecraft.wiki/w/${encodeURIComponent(name.trim().replace(/\s+/g, '_')).replace(/%2F/g, '/')}`;
}

/** One block of the side panel: a quiet heading, optional value on the right, then content. */
function DrawerSection({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="px-6 py-5">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h3 className="text-sm font-semibold text-slate-300">{title}</h3>
        {aside && <span className="text-sm font-medium text-slate-400 tabular-nums">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function DrawerShell({
  visible,
  closeAria,
  onClose,
  children,
}: {
  visible: boolean;
  closeAria: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const isElectron = Boolean(window.skyblockDesktop?.isElectron);
  const topBoundsClass = isElectron ? 'inset-x-0 bottom-0 top-[56px]' : 'inset-0';

  return (
    <div className={`fixed ${topBoundsClass} z-40 flex justify-end electron-no-drag`}>
      <button
        type="button"
        tabIndex={-1}
        aria-label={closeAria}
        onClick={onClose}
        className={`fixed ${topBoundsClass} bg-black/50 backdrop-blur-[2px] transition-opacity ${
          visible
            ? 'opacity-100 duration-[200ms] ease-out'
            : 'opacity-0 duration-[160ms] ease-in pointer-events-none'
        }`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        className={`relative z-10 w-full sm:w-[420px] xl:w-[460px] 2xl:w-[480px] max-w-full h-full bg-sky-surface border-l border-sky-border shadow-2xl flex flex-col transition-transform ${
          visible
            ? 'translate-x-0 duration-[220ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]'
            : 'translate-x-full duration-[180ms] ease-[cubic-bezier(0.4,0,1,1)]'
        }`}
      >
        {children}
      </aside>
    </div>
  );
}

function DrawerModifiersSection({
  reforge,
  stars,
  recombobulated,
  powderCoated = false,
}: {
  reforge: string | null;
  stars: number;
  recombobulated: boolean;
  powderCoated?: boolean;
}) {
  const { t } = useI18n();
  if (!reforge && stars <= 0 && !recombobulated && !powderCoated) return null;

  return (
    <div className="px-6 py-5 space-y-2.5">
      <div className="text-sm font-semibold text-slate-300">{t.drawer.modifiersLabel}</div>
      <div className="flex flex-wrap gap-2">
        {reforge && (
          <span className="px-2.5 py-1 rounded-lg bg-sky-elevated border border-sky-border text-xs font-medium text-slate-200">
            {t.drawer.reforgeLabel}: <strong className="text-white">{reforge}</strong>
          </span>
        )}
        {stars > 0 && (
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-xs font-semibold text-amber-300 tabular-nums">
            ✪ {t.drawer.starsLabel(stars)}
          </span>
        )}
        {recombobulated && (
          <span className="px-2.5 py-1 rounded-lg bg-fuchsia-500/15 border border-fuchsia-500/35 text-xs font-semibold text-fuchsia-300">
            {t.drawer.recombobulatedBadge}
          </span>
        )}
        {powderCoated && (
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-xs font-semibold text-amber-200">
            {t.drawer.powderCoatingBadge}
          </span>
        )}
      </div>
    </div>
  );
}

function DrawerEnchantmentsSection({
  enchantments,
}: {
  enchantments: Array<{ name: string; level: number; ultimate: boolean }>;
}) {
  const { t } = useI18n();

  return (
    <div className="px-6 py-5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-300">
          {t.drawer.enchantsCountLabel(enchantments.length)}
        </span>
      </div>
      {enchantments.length === 0 ? (
        <p className="text-sm text-slate-400">{t.drawer.noEnchants}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {enchantments.map((ench) => (
            <span
              key={ench.name}
              className={`px-2.5 py-1 rounded-lg border text-xs font-medium ${
                ench.ultimate
                  ? 'bg-fuchsia-500/15 border-fuchsia-500/35 text-fuchsia-300 font-semibold'
                  : 'bg-sky-elevated border-sky-border text-sky-200'
              }`}
            >
              {ench.name} {toRoman(ench.level)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function DrawerGemstonesSection({
  gemstones,
  itemsById,
}: {
  gemstones: WardrobeGemstoneSlot[];
  itemsById: Map<string, ItemDefinition>;
}) {
  const { t } = useI18n();
  if (gemstones.length === 0) return null;

  return (
    <div className="px-6 py-5 space-y-3">
      <div className="text-sm font-semibold text-slate-300">
        {t.drawer.gemstonesCountLabel(gemstones.length)}
      </div>
      <div className="flex flex-wrap gap-2">
        {gemstones.map((gem, idx) => {
          const gemItemId = `${gem.quality.toLowerCase()}_${gem.gemType.toLowerCase()}_gem`;
          const gemItem = itemsById.get(gemItemId);
          const gemLabel = `${titleCap(gem.quality)} ${titleCap(gem.gemType)}`;
          return (
            <span
              key={`${gem.gemType}_${gem.quality}_${idx}`}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-sky-elevated border border-sky-border text-xs font-medium text-slate-200"
            >
              {gemItem ? (
                <ItemIcon itemId={gemItem.id} name={gemItem.name} rarity={gemItem.rarity} size="sm" />
              ) : (
                <span className={`w-2.5 h-2.5 rounded-full ${GEM_DOT_CLASS[gem.gemType] ?? 'bg-slate-400'}`} />
              )}
              <span className={gemItem ? RARITY_TEXT_CLASS[gemItem.rarity] : 'text-slate-200'}>{gemLabel}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function DrawerActiveSlotsSection({
  slots,
  highlightedSlotId,
}: {
  slots: ActiveForgeSlot[];
  highlightedSlotId?: string;
}) {
  const { lang, t, formatCountdown } = useI18n();
  const nowMs = useNow(1000);

  if (slots.length === 0) return null;

  return (
    <DrawerSection title={t.drawer.activeForgeSlotsLabel}>
      <div className="space-y-2">
        {slots.map((slot) => {
          const remainingSec = getForgeSlotRemainingSec(slot, nowMs);
          const isDone = remainingSec <= 0;
          const totalMs = Math.max(1, slot.endsAt - slot.startedAt);
          const elapsedPct = isDone
            ? 100
            : Math.min(100, Math.max(0, ((nowMs - slot.startedAt) / totalMs) * 100));
          const finishLabel = !isDone ? formatForgeFinishTime(slot.endsAt, nowMs, lang) : null;
          const isHighlighted = highlightedSlotId === slot.id;

          return (
            <div
              key={slot.id}
              className={`rounded-lg p-3 space-y-2 ${
                isDone ? 'bg-emerald-500/10' : isHighlighted ? 'bg-amber-500/10' : 'bg-sky-bg'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-200">
                  {t.forge.slotLabel(slot.slotNumber)}
                  {slot.quantity > 1 ? ` · ${slot.quantity}×` : ''}
                </span>
                <div className="flex items-baseline gap-2 tabular-nums">
                  {finishLabel && (
                    <span className="text-xs text-slate-400">{finishLabel}</span>
                  )}
                  <span className={`text-sm font-bold ${isDone ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {isDone ? t.forge.doneExcl : formatCountdown(remainingSec)}
                  </span>
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-sky-hover overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${isDone ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  style={{ width: `${elapsedPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </DrawerSection>
  );
}

function DrawerRecipeInfoSection({
  recipe,
  item,
  isPet = false,
  itemsById,
  recipesById,
  onSelectItem,
}: {
  recipe: RecipeDefinition | null;
  item?: ItemDefinition | null;
  isPet?: boolean;
  itemsById: Map<string, ItemDefinition>;
  recipesById: Map<string, RecipeDefinition>;
  onSelectItem?: (sel: DrawerSelection) => void;
}) {
  const { t, formatQty, formatDur } = useI18n();
  const hasRecipe = Boolean(
    recipe &&
      recipe.recipeType !== 'none' &&
      (recipe.ingredients.length > 0 || recipe.forgeTimeSec > 0 || recipe.upgradesFrom)
  );

  if (!hasRecipe) {
    const hint = isPet
      ? t.drawer.obtainHints.pet
      : item?.category === 'ore'
        ? t.drawer.obtainHints.ore
        : item?.category === 'gemstone'
          ? t.drawer.obtainHints.gemstone
          : item?.category === 'drop'
            ? t.drawer.obtainHints.drop
            : t.drawer.obtainHints.other;

    return (
      <DrawerSection title={t.drawer.obtainLabel}>
        <p className="text-sm text-slate-400 leading-relaxed">{hint}</p>
      </DrawerSection>
    );
  }

  const activeRecipe = recipe!;
  const upgradeBaseItem = activeRecipe.upgradesFrom ? itemsById.get(activeRecipe.upgradesFrom) : null;
  const isForge = activeRecipe.recipeType === 'forge';

  return (
    <DrawerSection
      title={isForge ? t.drawer.recipeTypeForge : t.drawer.recipeInfoLabel}
      aside={activeRecipe.forgeTimeSec > 0 ? formatDur(activeRecipe.forgeTimeSec) : undefined}
    >
      {(activeRecipe.upgradesFrom || (activeRecipe.hotmReq && activeRecipe.hotmReq > 0)) && (
        <p className="text-xs text-slate-400 mb-2">
          {[
            activeRecipe.upgradesFrom ? t.drawer.upgradesFromLabel(upgradeBaseItem?.name ?? activeRecipe.upgradesFrom) : null,
            activeRecipe.hotmReq && activeRecipe.hotmReq > 0 ? t.drawer.hotmReqBadge(activeRecipe.hotmReq) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {activeRecipe.ingredients.length > 0 && (
        <div className="divide-y divide-sky-border/70">
          {activeRecipe.ingredients.map((ing) => {
            const ingItem = itemsById.get(ing.itemId);
            const ingRecipe = recipesById.get(ing.itemId);
            const targetKind: 'forge' | 'pool' =
              ingRecipe?.recipeType === 'forge' || ingItem?.category === 'forged' ? 'forge' : 'pool';
            return (
              <button
                key={ing.itemId}
                type="button"
                disabled={!ingItem || !onSelectItem}
                onClick={() => onSelectItem?.({ kind: targetKind, itemId: ing.itemId })}
                className="w-full flex items-center gap-3 py-2 px-1 -mx-1 rounded-md text-left enabled:hover:bg-sky-elevated transition-colors duration-150"
              >
                <ItemIcon itemId={ing.itemId} name={ingItem?.name ?? ing.itemId} rarity={ingItem?.rarity ?? 'common'} size="sm" />
                <span className="flex-1 min-w-0 text-sm text-slate-200 truncate">{ingItem?.name ?? ing.itemId}</span>
                <span className="text-sm font-semibold text-slate-100 tabular-nums shrink-0">{formatQty(ing.qty)}×</span>
              </button>
            );
          })}
        </div>
      )}
    </DrawerSection>
  );
}

function DrawerFooterActions({
  usedBy,
  formatUsedBy,
  editItemId,
  wikiUrl,
  showEditRecipe,
  onOpenRecipeEditor,
}: {
  usedBy?: Array<{ goalId: string; goalItemName: string; quantity: number }>;
  formatUsedBy?: (qty: number) => string;
  editItemId?: string | null;
  wikiUrl: string;
  showEditRecipe: boolean;
  onOpenRecipeEditor: (itemId: string) => void;
}) {
  const { t, formatQty } = useI18n();

  return (
    <div className="px-6 py-5 space-y-4">
      {usedBy && usedBy.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-semibold text-slate-300">{t.drawer.usedByLabel}</div>
          <ul className="space-y-1.5">
            {usedBy.map((u) => (
              <li key={u.goalId} className="flex items-center justify-between gap-2 text-sm text-slate-200">
                <span className="leading-snug font-medium">{u.goalItemName}</span>
                <span className="text-slate-400 tabular-nums shrink-0">
                  {formatUsedBy ? formatUsedBy(u.quantity) : `${formatQty(u.quantity)}×`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5 pt-1">
        {showEditRecipe && editItemId && (
          <button
            type="button"
            onClick={() => onOpenRecipeEditor(editItemId)}
            className="btn-subtle"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
            {t.drawer.editRecipe}
          </button>
        )}

        <a
          href={wikiUrl}
          target="_blank"
          rel="noreferrer"
          className="btn-subtle"
        >
          <ExternalLink className="w-4 h-4" aria-hidden="true" />
          {t.drawer.wiki}
        </a>
      </div>
    </div>
  );
}

export function ItemDetailDrawer({
  selection,
  items,
  recipes,
  inventoryPool,
  poolBreakdown,
  rawMaterials,
  forgeSteps,
  activeForgeSlots = [],
  coopMembers = [],
  activeSlotsCount,
  unlockedSlotsCount,
  readOnlyMode = false,
  escDisabled = false,
  onClose,
  onSelectItem,
  onChangePoolQuantity,
  onStartForge,
  onOpenRecipeEditor,
}: ItemDetailDrawerProps) {
  const { lang, t, formatQty, formatDur } = useI18n();
  const [selectedTierId, setSelectedTierId] = useState<string | null>(null);
  const [quickInput, setQuickInput] = useState('');
  const [elapsedHours, setElapsedHours] = useState('');
  const [elapsedMins, setElapsedMins] = useState('');
  const [startingForge, setStartingForge] = useState(false);
  const [forgeError, setForgeError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const [renderedSelection, setRenderedSelection] = useState<DrawerSelection | null>(selection);
  const [isVisible, setIsVisible] = useState(Boolean(selection));

  useEffect(() => {
    if (selection) {
      setRenderedSelection(selection);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setIsVisible(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }

    setIsVisible(false);
    const timer = window.setTimeout(() => {
      setRenderedSelection(null);
    }, 190);
    return () => window.clearTimeout(timer);
  }, [selection]);

  useEffect(() => {
    const parsedPet = selection ? parsePetPoolKey(selection.itemId) : null;
    setSelectedTierId(selection?.tierId ?? parsedPet?.rarity ?? null);
    setQuickInput('');
    setElapsedHours('');
    setElapsedMins('');
    setForgeError(null);
    setEditOpen(false);
  }, [selection?.itemId, selection?.kind, selection?.tierId, selection?.selectionKey]);

  useEffect(() => {
    if (!selection || escDisabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selection, escDisabled, onClose]);

  const activeSelection = selection ?? renderedSelection;
  if (!activeSelection) return null;

  const itemsById = new Map(items.map((i) => [i.id, i]));
  const recipesById = new Map(recipes.map((r) => [r.itemId, r]));
  const coopMember = activeSelection.coopMemberUuid
    ? coopMembers.find((m) => m.uuid === activeSelection.coopMemberUuid) ?? null
    : null;

  // --- Mode A: Wardrobe Armor Piece ---
  if (activeSelection.kind === 'armor') {
    const { piece, setTitle, slotNumber, equipped } = activeSelection;
    const trackerItem = piece.trackerItemId ? itemsById.get(piece.trackerItemId) ?? null : null;
    const trackerRecipe = piece.trackerItemId ? recipesById.get(piece.trackerItemId) ?? null : null;
    const iconUrl = piece.trackerItemId
      ? `/api/icons/${encodeURIComponent(piece.trackerItemId)}`
      : `/api/icons/wardrobe/${encodeURIComponent(piece.skyblockId)}?name=${encodeURIComponent(piece.baseName)}&slot=${piece.slot}&rarity=${piece.rarity}`;
    const fullName = `${piece.reforge ? `${piece.reforge} ` : ''}${piece.baseName}${
      piece.stars > 0 ? ` ✪${piece.stars > 1 ? piece.stars : ''}` : ''
    }`;
    const slotText = equipped
      ? slotNumber > 0
        ? `${t.pool.equippedBadge} · #${slotNumber}`
        : t.pool.equippedBadge
      : t.pool.wardrobeSlotTitle(slotNumber);

    return (
      <DrawerShell visible={isVisible} closeAria={t.drawer.closeAria} onClose={onClose}>
        <div className="px-6 pt-5 pb-3 flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {piece.trackerItemId ? (
              <ItemIcon itemId={piece.trackerItemId} name={piece.baseName} rarity={piece.rarity} size="xl" />
            ) : (
              <div
                className={`shrink-0 w-12 h-12 rounded-lg bg-sky-bg border ${RARITY_BORDER_CLASS[piece.rarity]} flex items-center justify-center overflow-hidden`}
              >
                <img src={iconUrl} alt={piece.baseName} className="w-4/5 h-4/5 object-contain pixelated" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className={`text-xl font-bold leading-snug break-words ${RARITY_TEXT_CLASS[piece.rarity]}`}>
                {fullName}
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className={`text-[11px] font-bold tracking-wider ${RARITY_TEXT_CLASS[piece.rarity]}`}>
                  {RARITY_LABEL[piece.rarity]}
                </span>
                <span className="text-xs text-slate-400">
                  {setTitle ? `${setTitle} · ` : ''}
                  {slotText}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2.5 -mr-1.5 -mt-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition shrink-0"
            aria-label={t.drawer.closeAria}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <DrawerModifiersSection
            reforge={piece.reforge}
            stars={piece.stars}
            recombobulated={piece.recombobulated}
          />
          <DrawerEnchantmentsSection enchantments={piece.enchantments} />
          <DrawerGemstonesSection gemstones={piece.gemstones} itemsById={itemsById} />
          <DrawerRecipeInfoSection
            recipe={trackerRecipe}
            item={trackerItem}
            itemsById={itemsById}
            recipesById={recipesById}
            onSelectItem={onSelectItem}
          />
          <DrawerFooterActions
            editItemId={trackerItem?.id ?? null}
            showEditRecipe={Boolean(trackerItem) && !coopMember}
            wikiUrl={trackerItem?.wikiUrl || buildWikiUrl(piece.baseName)}
            onOpenRecipeEditor={onOpenRecipeEditor}
          />
        </div>
      </DrawerShell>
    );
  }

  // --- Mode B: Synced Drill ---
  if (activeSelection.kind === 'drill') {
    const { drill } = activeSelection;
    const trackerItem = drill.trackerItemId ? itemsById.get(drill.trackerItemId) ?? null : null;
    const trackerRecipe = drill.trackerItemId ? recipesById.get(drill.trackerItemId) ?? null : null;
    const drillForgeStep = drill.trackerItemId ? forgeSteps.find((f) => f.itemId === drill.trackerItemId) ?? null : null;
    const installedCount = [drill.parts.fuelTank, drill.parts.engine, drill.parts.upgradeModule].filter(Boolean).length;
    const fullName = `${drill.reforge ? `${drill.reforge} ` : ''}${drill.baseName}${
      drill.stars > 0 ? ` ✪${drill.stars > 1 ? drill.stars : ''}` : ''
    }`;
    const partSlots: Array<{ label: string; part: InstalledDrillPart | null }> = [
      { label: t.pool.fuelTankLabel, part: drill.parts.fuelTank },
      { label: t.pool.engineLabel, part: drill.parts.engine },
      { label: t.pool.upgradeModuleLabel, part: drill.parts.upgradeModule },
    ];

    return (
      <DrawerShell visible={isVisible} closeAria={t.drawer.closeAria} onClose={onClose}>
        <div className="px-6 pt-5 pb-3 flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <ItemIcon
              itemId={drill.trackerItemId ?? drill.skyblockId.toLowerCase()}
              name={drill.baseName}
              rarity={drill.rarity}
              size="xl"
            />
            <div className="min-w-0">
              <h2 className={`text-xl font-bold leading-snug break-words ${RARITY_TEXT_CLASS[drill.rarity]}`}>
                {fullName}
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className={`text-[11px] font-bold tracking-wider ${RARITY_TEXT_CLASS[drill.rarity]}`}>
                  {RARITY_LABEL[drill.rarity]}
                </span>
                <span className="text-xs text-slate-400">
                  {installedCount}/3 {t.pool.drillPartsLabel}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2.5 -mr-1.5 -mt-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition shrink-0"
            aria-label={t.drawer.closeAria}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <DrawerModifiersSection
            reforge={drill.reforge}
            stars={drill.stars}
            recombobulated={drill.recombobulated}
            powderCoated={drill.powderCoated}
          />

          {/* Installed Drill Parts */}
          <div className="px-6 py-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
              <Wrench className="w-4 h-4 text-teal-400" />
              <span>{t.pool.drillPartsLabel}</span>
            </div>
            <div className="space-y-2">
              {partSlots.map(({ label, part }) => {
                const partTrackerItem = part?.trackerItemId ? itemsById.get(part.trackerItemId) ?? null : null;
                const partRecipe = part?.trackerItemId ? recipesById.get(part.trackerItemId) ?? null : null;
                const partKind: 'forge' | 'pool' =
                  partRecipe?.recipeType === 'forge' || partTrackerItem?.category === 'forged' ? 'forge' : 'pool';

                const inner = (
                  <>
                    <span className="text-xs text-slate-400 shrink-0">{label}</span>
                    {part ? (
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {part.trackerItemId && (
                          <ItemIcon itemId={part.trackerItemId} name={part.name} rarity={part.rarity} size="sm" />
                        )}
                        <span className={`text-sm font-semibold leading-snug text-right ${RARITY_TEXT_CLASS[part.rarity]}`}>
                          {part.name}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500 italic">{t.pool.noPartInstalled}</span>
                    )}
                  </>
                );

                if (part && partTrackerItem && onSelectItem) {
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => onSelectItem({ kind: partKind, itemId: partTrackerItem.id })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-sky-bg border border-sky-border hover:bg-sky-elevated hover:border-sky-border-strong flex items-center justify-between gap-3 text-left transition"
                    >
                      {inner}
                    </button>
                  );
                }

                return (
                  <div
                    key={label}
                    className="px-3.5 py-2.5 rounded-xl bg-sky-bg border border-sky-border flex items-center justify-between gap-3"
                  >
                    {inner}
                  </div>
                );
              })}
            </div>
          </div>

          <DrawerEnchantmentsSection enchantments={drill.enchantments} />
          <DrawerGemstonesSection gemstones={drill.gemstones} itemsById={itemsById} />
          <DrawerRecipeInfoSection
            recipe={trackerRecipe}
            item={trackerItem}
            itemsById={itemsById}
            recipesById={recipesById}
            onSelectItem={onSelectItem}
          />
          <DrawerFooterActions
            usedBy={drillForgeStep?.usedBy}
            editItemId={trackerItem?.id ?? null}
            showEditRecipe={Boolean(trackerItem) && !coopMember}
            wikiUrl={trackerItem?.wikiUrl || buildWikiUrl(drill.baseName)}
            onOpenRecipeEditor={onOpenRecipeEditor}
          />
        </div>
      </DrawerShell>
    );
  }

  // --- Mode C: Raw / Forge / Pool / Active Forge Slot / Co-op Item ---
  const effectivePool = coopMember ? coopMember.inventoryPool : inventoryPool;
  const effectiveSlots = coopMember ? coopMember.activeForgeSlots : activeForgeSlots;
  const effectiveReadOnly = readOnlyMode || Boolean(coopMember);

  const parsedPetKey = parsePetPoolKey(activeSelection.itemId);
  const lookupItemId = parsedPetKey ? parsedPetKey.itemId : activeSelection.itemId;
  const petDef = getPetDefinition(lookupItemId);

  const rawNeed = coopMember
    ? null
    : rawMaterials.find((m) => m.itemId === activeSelection.itemId) ??
      rawMaterials.find((m) => m.itemId === lookupItemId) ??
      null;
  const forgeStep = coopMember ? null : forgeSteps.find((f) => f.itemId === lookupItemId) ?? null;

  const matchedItem =
    (activeSelection.kind === 'raw' && rawNeed && !parsedPetKey
      ? rawNeed.item
      : activeSelection.kind === 'forge'
        ? forgeStep?.item
        : itemsById.get(lookupItemId)) ?? itemsById.get(lookupItemId);

  const item: ItemDefinition = matchedItem ?? {
    id: lookupItemId,
    name: lookupItemId.replace(/_/g, ' '),
    wikiTitle: lookupItemId,
    wikiUrl: buildWikiUrl(lookupItemId),
    category: 'forged',
    rarity: 'common',
    compressionFamily: null,
    compressionTier: null,
    baseUnits: 1,
    iconFile: null,
    updatedAt: 0,
  };

  const recipe = forgeStep?.recipe ?? recipesById.get(item.id) ?? null;
  const isForgeView =
    !petDef && (activeSelection.kind === 'forge' || (activeSelection.kind === 'pool' && recipe?.recipeType === 'forge'));

  const fam = petDef
    ? null
    : rawNeed?.compressionFamily ?? (isForgeView ? null : getCompressionFamilyByItem(item.id, item));

  const rawPoolBaseId = fam && !isForgeView ? fam.baseItemId : item.id;
  const rawOwnedBase = Math.max(0, effectivePool[rawPoolBaseId] ?? 0);

  const explicitTier = fam && selectedTierId ? fam.tiers.find((tier) => tier.id === selectedTierId) ?? null : null;
  const passedTier = fam && activeSelection.tierId ? fam.tiers.find((tier) => tier.id === activeSelection.tierId) ?? null : null;
  const rawPreferredTier =
    fam && activeSelection.kind === 'raw' && rawNeed?.preferredTierId
      ? fam.tiers.find((tier) => tier.id === rawNeed.preferredTierId) ?? null
      : null;
  const matchedPoolTier =
    fam && activeSelection.kind === 'pool' && item.id !== fam.baseItemId
      ? fam.tiers.find((tier) => tier.itemId === item.id) ?? null
      : null;

  const activeTier =
    explicitTier ??
    passedTier ??
    rawPreferredTier ??
    matchedPoolTier ??
    (fam
      ? pickBestReadableTier(
          fam.id,
          rawNeed?.requiredBase ?? rawOwnedBase,
          rawNeed?.effectiveOwnedBase ?? rawOwnedBase
        )
      : null);

  const activePetRarity: PetRarity | null = petDef
    ? (normalizePetRarity(selectedTierId) ??
        normalizePetRarity(activeSelection.tierId) ??
        parsedPetKey?.rarity ??
        normalizePetRarity(rawNeed?.preferredTierId) ??
        getHighestOwnedPetRarity(petDef.itemId, effectivePool) ??
        petDef.defaultRarity)
    : null;

  const isEditingForgedTier = Boolean(activeTier?.isForgedEquivalent);
  const forgedTierItem = isEditingForgedTier && activeTier ? itemsById.get(activeTier.itemId) ?? item : item;
  const forgedTierStep =
    !coopMember && isEditingForgedTier && activeTier
      ? forgeSteps.find((f) => f.itemId === activeTier.itemId) ?? null
      : null;

  const targetPoolItemId =
    petDef && activePetRarity
      ? getPetPoolKey(petDef.itemId, activePetRarity)
      : isEditingForgedTier && activeTier
        ? activeTier.itemId
        : rawPoolBaseId;

  const petOwnedAtLeastRarity =
    petDef && activePetRarity ? countOwnedPetsAtLeastRarity(petDef.itemId, activePetRarity, effectivePool) : 0;
  const petOwnedExactRarity = petDef ? Math.max(0, effectivePool[targetPoolItemId] ?? 0) : 0;

  const targetOwnedBase = petDef ? petOwnedExactRarity : Math.max(0, effectivePool[targetPoolItemId] ?? 0);
  const displayOwnedCount = petDef ? petOwnedAtLeastRarity : targetOwnedBase;
  const inputMultiplier = petDef || isEditingForgedTier ? 1 : activeTier?.baseUnits ?? 1;

  const tierBaseUnits = petDef ? 1 : activeTier?.baseUnits ?? 1;
  const tierLabel =
    petDef && activePetRarity
      ? `${formatPetRarityLabel(activePetRarity)} ${petDef.name}`
      : activeTier?.label ?? item.name;
  const headerIconId = petDef ? petDef.itemId : activeTier?.itemId ?? item.id;
  const displayRarity: ItemRarity = petDef && activePetRarity
    ? activePetRarity
    : (isEditingForgedTier ? forgedTierItem.rarity : itemsById.get(headerIconId)?.rarity) ?? item.rarity;

  const requiredBase = coopMember
    ? 0
    : activeSelection.kind === 'raw' && rawNeed
      ? rawNeed.requiredBase
      : forgeStep
        ? forgeStep.required
        : 0;
  const effectiveOwnedBase = petDef
    ? requiredBase > 0
      ? Math.min(requiredBase, petOwnedAtLeastRarity)
      : petOwnedAtLeastRarity
    : activeSelection.kind === 'raw' && rawNeed
      ? rawNeed.effectiveOwnedBase
      : forgeStep
        ? forgeStep.owned + forgeStep.inForge
        : rawOwnedBase;
  const missingBase = Math.max(0, requiredBase - effectiveOwnedBase);
  const progressPct = requiredBase > 0 ? Math.min(100, (effectiveOwnedBase / requiredBase) * 100) : 100;

  const requiredTier = convertBaseToTier(requiredBase, tierBaseUnits);
  const effOwnedTier = convertBaseToTier(effectiveOwnedBase, tierBaseUnits);
  const missingTier = convertBaseToTier(missingBase, tierBaseUnits);

  const isPowder = !petDef && isPowderItemId(item.id);
  const sliderMaxBase =
    petDef || isEditingForgedTier
      ? Math.max(Math.ceil(forgedTierStep?.required ?? requiredTier), targetOwnedBase, 1)
      : Math.max(requiredBase, rawOwnedBase, tierBaseUnits);
  const sliderStep =
    petDef || isEditingForgedTier
      ? 1
      : isPowder
        ? Math.max(10_000, Math.floor(sliderMaxBase / 200))
        : fam
          ? Math.max(1, Math.floor(sliderMaxBase / 200))
          : 1;

  // Split of the stock by concrete item (e.g. Diamond / Enchanted Diamond / Block), from the last full sync.
  const composition = (() => {
    if (coopMember || petDef || !fam || isForgeView || fam.tiers.length < 2) return null;
    const synced = poolBreakdown?.[fam.baseItemId] ?? {};
    const rows = fam.tiers
      .map((tier) => {
        const count = tier.isForgedEquivalent ? Math.max(0, effectivePool[tier.itemId] ?? 0) : synced[tier.itemId] ?? 0;
        return { tier, count, base: count * tier.baseUnits };
      })
      .filter((row) => row.count > 0);
    const craftBase = rows.filter((r) => !r.tier.isForgedEquivalent).reduce((sum, r) => sum + r.base, 0);
    const otherBase = Math.max(0, rawOwnedBase - craftBase);
    const totalBase = rows.reduce((sum, r) => sum + r.base, 0) + otherBase;
    if (totalBase <= 0) return null;
    return { rows, otherBase, totalBase };
  })();

  const submitQuick = () => {
    const parsed = parseSmartQuantityInput(quickInput, targetOwnedBase, inputMultiplier, 'add');
    if (parsed.valid) {
      onChangePoolQuantity(targetPoolItemId, parsed.newBaseQuantity);
      setQuickInput('');
    }
  };

  const activeForgeStep = forgeStep ?? forgedTierStep;
  const actionItem = isEditingForgedTier ? forgedTierItem : item;
  const displayedWikiUrl = petDef
    ? actionItem.wikiUrl || buildWikiUrl(petDef.name)
    : activeTier
      ? buildWikiUrl(tierLabel)
      : actionItem.wikiUrl || buildWikiUrl(actionItem.name);

  const matchingRunningSlots = effectiveSlots.filter(
    (s) => s.itemId === actionItem.id || s.itemId === lookupItemId
  );

  const handleStartForge = async () => {
    setStartingForge(true);
    setForgeError(null);
    const hrs = Math.max(0, Number(elapsedHours) || 0);
    const mins = Math.max(0, Number(elapsedMins) || 0);
    const elapsedSec = Math.round(hrs * 3600 + mins * 60);
    try {
      await onStartForge(actionItem.id, elapsedSec);
      setElapsedHours('');
      setElapsedMins('');
    } catch (err) {
      setForgeError(err instanceof Error ? err.message : t.drawer.forgeStartFailed);
    } finally {
      setStartingForge(false);
    }
  };

  const usedBy = coopMember ? [] : (activeSelection.kind === 'raw' ? rawNeed?.usedBy : forgeStep?.usedBy) ?? [];
  const hasFreeSlot = activeSlotsCount < unlockedSlotsCount;
  const canStartForge =
    activeForgeStep !== null &&
    activeForgeStep.remainingToForge > 0 &&
    activeForgeStep.canForgeNowCount > 0 &&
    hasFreeSlot;

  const fmtAmount = (value: number) => (isPowder ? formatCompactNumber(value, lang) : formatQty(value));
  const unitShort = petDef ? '' : activeTier?.shortLabel ?? '';
  const isDone = requiredBase > 0 && missingBase <= 0.001;
  const kindLabel = petDef
    ? t.drawer.kindPet
    : isForgeView || isEditingForgedTier
      ? t.drawer.kindForge
      : isPowder
        ? t.drawer.kindPowder
        : t.drawer.kindMaterial;
  const barColor = isDone ? 'bg-emerald-400' : isForgeView || isEditingForgedTier ? 'bg-amber-400' : 'bg-teal-400';
  const usedByFormat = (qty: number) =>
    activeSelection.kind === 'raw' && !petDef
      ? `${fmtAmount(convertBaseToTier(qty, tierBaseUnits))}${unitShort ? ` ${unitShort}` : '×'}`
      : `${formatQty(qty)}×`;

  const unitSwitcher =
    !petDef && fam && fam.tiers.length > 1 ? (
      <div className="mt-4 flex items-center gap-3">
        <span className="text-xs text-slate-400">{t.drawer.unitLabel}</span>
        <div className="inline-flex p-0.5 rounded-lg bg-sky-bg" role="radiogroup" aria-label={t.drawer.unitLabel}>
          {fam.tiers.map((tier) => {
            const active = activeTier?.id === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                role="radio"
                aria-checked={active}
                title={tier.label}
                onClick={() => setSelectedTierId(tier.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors duration-150 ${
                  active ? 'bg-sky-hover text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tier.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  return (
    <DrawerShell visible={isVisible} closeAria={t.drawer.closeAria} onClose={onClose}>
      {/* Header: what this is, nothing else */}
      <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <ItemIcon itemId={headerIconId} name={tierLabel} rarity={displayRarity} size="xl" />
          <div className="min-w-0">
            <h2 className={`text-xl font-semibold leading-snug break-words ${RARITY_TEXT_CLASS[displayRarity]}`}>
              {tierLabel}
            </h2>
            <p className="mt-0.5 text-sm text-slate-400">
              {kindLabel}
              {coopMember ? ` · ${t.drawer.coopMemberBadge(coopMember.username)}` : ''}
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} className="btn-icon -mr-2 -mt-1 shrink-0" aria-label={t.drawer.closeAria}>
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-sky-border/70">
        {/* Progress (or plain stock when no goal needs it) */}
        <section className="px-6 pt-1 pb-5">
          {requiredBase > 0 ? (
            <>
              <div className="flex items-end justify-between gap-3">
                <div className="tabular-nums">
                  <span className="font-display text-[32px] leading-none font-semibold text-slate-100">
                    {fmtAmount(effOwnedTier)}
                  </span>
                  <span className="text-lg text-slate-500"> / {fmtAmount(requiredTier)}</span>
                </div>
                <span className={`text-sm font-semibold tabular-nums ${isDone ? 'text-emerald-300' : 'text-slate-300'}`}>
                  {isDone ? t.drawer.done : t.drawer.stillNeeded(fmtAmount(missingTier))}
                </span>
              </div>
              <div
                className="mt-3 h-2 rounded-full bg-sky-hover overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.round(progressPct)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className={`h-full rounded-full transition-[width] duration-300 ${barColor}`} style={{ width: `${progressPct}%` }} />
              </div>
            </>
          ) : (
            <>
              <div className="label-muted">{t.drawer.inventoryLabel}</div>
              <div className="mt-1 font-display text-[32px] leading-none font-semibold text-slate-100 tabular-nums">
                {fmtAmount(convertBaseToTier(displayOwnedCount, inputMultiplier))}
              </div>
            </>
          )}
          {unitSwitcher}
        </section>

        {/* Pet rarity */}
        {petDef && activePetRarity && (
          <DrawerSection title={t.drawer.petRarityLabel} aside={`${formatQty(petOwnedAtLeastRarity)}×`}>
            <div className="flex flex-wrap gap-1.5">
              {petDef.rarities.map((rarity) => {
                const active = activePetRarity === rarity;
                const exactCount = effectivePool[getPetPoolKey(petDef.itemId, rarity)] ?? 0;
                return (
                  <button
                    key={rarity}
                    type="button"
                    onClick={() => setSelectedTierId(rarity)}
                    aria-pressed={active}
                    className={`h-8 px-3 rounded-lg text-sm font-semibold transition-colors duration-150 ${
                      active ? 'bg-sky-hover' : 'hover:bg-sky-elevated'
                    } ${RARITY_TEXT_CLASS[rarity]}`}
                  >
                    {formatPetRarityLabel(rarity)}
                    {exactCount > 0 ? ` (${exactCount})` : ''}
                  </button>
                );
              })}
            </div>
          </DrawerSection>
        )}

        {/* Your stock: where the number comes from */}
        <DrawerSection title={t.drawer.stockHeading}>
          <div className="divide-y divide-sky-border/70">
            {composition ? (
              <>
                {composition.rows.map(({ tier, count, base }) => (
                  <div key={tier.id} className="flex items-center gap-3 py-2">
                    <ItemIcon
                      itemId={tier.itemId}
                      name={tier.label}
                      rarity={itemsById.get(tier.itemId)?.rarity ?? item.rarity}
                      size="sm"
                    />
                    <span className="flex-1 min-w-0 text-sm text-slate-200 truncate">{tier.label}</span>
                    <span className="text-sm font-semibold text-slate-100 tabular-nums">{formatQty(count)}×</span>
                    <span className="w-24 text-right text-xs text-slate-500 tabular-nums">
                      {tier.id === activeTier?.id ? '' : `≈ ${formatQty(convertBaseToTier(base, tierBaseUnits))} ${unitShort}`}
                    </span>
                  </div>
                ))}
                {composition.otherBase > 0.5 && (
                  <div className="flex items-center gap-3 py-2">
                    <span className="flex-1 text-sm text-slate-400">{t.drawer.compositionOther}</span>
                    <span className="w-24 text-right text-xs text-slate-500 tabular-nums">
                      ≈ {formatQty(convertBaseToTier(composition.otherBase, tierBaseUnits))} {unitShort}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 pt-2.5 pb-0.5">
                  <span className="text-sm font-semibold text-slate-300">{t.drawer.compositionTotal}</span>
                  <span className="text-sm font-semibold text-slate-100 tabular-nums">
                    {formatQty(convertBaseToTier(composition.totalBase, tierBaseUnits))} {tierLabel}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 py-2">
                  <span className="text-sm text-slate-300">{t.drawer.inStorage}</span>
                  <span className="text-sm font-semibold text-slate-100 tabular-nums">
                    {fmtAmount(convertBaseToTier(targetOwnedBase, inputMultiplier))}
                  </span>
                </div>
                {activeForgeStep && activeForgeStep.inForge > 0 && (
                  <div className="flex items-center justify-between gap-3 py-2">
                    <span className="text-sm text-slate-300">{t.drawer.inForge}</span>
                    <span className="text-sm font-semibold text-amber-300 tabular-nums">{formatQty(activeForgeStep.inForge)}</span>
                  </div>
                )}
              </>
            )}
          </div>

          {!effectiveReadOnly && (
            <div className="mt-3">
              <button
                type="button"
                aria-expanded={editOpen}
                onClick={() => setEditOpen((v) => !v)}
                className="btn-ghost -ml-2 text-sm"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
                {t.drawer.editAmount}
              </button>
              {editOpen && (
                <div className="mt-3 space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quickInput}
                      onChange={(e) => setQuickInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          submitQuick();
                        }
                      }}
                      placeholder={t.drawer.quickInputPlaceholder}
                      aria-label={t.drawer.editAmount}
                      className="flex-1 h-9 px-3 rounded-lg bg-sky-bg text-sm text-slate-100 placeholder:text-slate-500 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/60"
                    />
                    <button type="button" onClick={submitQuick} className="btn-primary">
                      {t.drawer.addBtn}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(petDef ? [1] : isPowder ? [50_000, 250_000, 1_000_000] : [1, 16, 64]).map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() => onChangePoolQuantity(targetPoolItemId, targetOwnedBase + inc * inputMultiplier)}
                        className="btn-subtle h-8 tabular-nums"
                      >
                        +{isPowder ? formatCompactNumber(inc, lang) : inc}
                      </button>
                    ))}
                    {!petDef && (
                      <button
                        type="button"
                        onClick={() => {
                          const neededRaw = isEditingForgedTier
                            ? forgedTierStep
                              ? Math.max(0, forgedTierStep.required - forgedTierStep.inForge)
                              : Math.max(0, Math.ceil(requiredTier))
                            : activeSelection.kind === 'raw' && rawNeed
                              ? Math.max(0, rawNeed.requiredBase - rawNeed.creditedFromPartsBase)
                              : forgeStep
                                ? Math.max(0, forgeStep.required - forgeStep.inForge)
                                : rawOwnedBase;
                          onChangePoolQuantity(targetPoolItemId, neededRaw, targetOwnedBase, tierLabel);
                        }}
                        className="btn-subtle h-8 ml-auto"
                      >
                        {t.drawer.maxBtn}
                      </button>
                    )}
                    {targetOwnedBase > 0 && (
                      <button
                        type="button"
                        onClick={() => onChangePoolQuantity(targetPoolItemId, 0, targetOwnedBase, tierLabel)}
                        className={`btn-subtle h-8 text-rose-300 ${petDef ? 'ml-auto' : ''}`}
                      >
                        0
                      </button>
                    )}
                  </div>
                  {!petDef && (
                    <input
                      type="range"
                      min={0}
                      max={sliderMaxBase}
                      step={sliderStep}
                      value={Math.min(sliderMaxBase, targetOwnedBase)}
                      onChange={(e) => onChangePoolQuantity(targetPoolItemId, Number(e.target.value))}
                      aria-label={t.drawer.editAmount}
                      className="w-full sky-slider"
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </DrawerSection>

        <DrawerActiveSlotsSection
          slots={matchingRunningSlots}
          highlightedSlotId={activeSelection.kind === 'forge' ? activeSelection.activeSlotId : undefined}
        />

        {/* Forge: what goes in, and start it */}
        {activeForgeStep && (
          <DrawerSection
            title={isEditingForgedTier ? `${t.drawer.forgeHeading} · ${forgedTierItem.name}` : t.drawer.forgeHeading}
            aside={formatDur(activeForgeStep.effectiveDurationSec)}
          >
            {activeForgeStep.directIngredients.length > 0 && (
              <div className="divide-y divide-sky-border/70">
                {activeForgeStep.directIngredients.map((ing) => {
                  const ok = ing.missing <= 0.001;
                  const ingItem = itemsById.get(ing.itemId);
                  const ingRecipe = recipesById.get(ing.itemId);
                  const targetKind: 'forge' | 'pool' =
                    ingRecipe?.recipeType === 'forge' || ingItem?.category === 'forged' ? 'forge' : 'pool';
                  return (
                    <button
                      key={ing.itemId}
                      type="button"
                      disabled={!ingItem || !onSelectItem}
                      onClick={() => onSelectItem?.({ kind: targetKind, itemId: ing.itemId })}
                      className="w-full flex items-center gap-3 py-2 px-1 -mx-1 rounded-md text-left enabled:hover:bg-sky-elevated transition-colors duration-150"
                    >
                      <ItemIcon itemId={ing.itemId} name={ing.name} rarity={ingItem?.rarity ?? 'common'} size="sm" />
                      <span className="flex-1 min-w-0 text-sm text-slate-200 truncate">{ing.name}</span>
                      <span className="text-sm tabular-nums shrink-0">
                        {ok && <Check className="inline w-3.5 h-3.5 mr-1 -mt-0.5 text-emerald-300" aria-hidden="true" />}
                        <span className={`font-semibold ${ok ? 'text-emerald-300' : 'text-slate-100'}`}>
                          {formatQty(Math.min(ing.available, ing.required))}
                        </span>
                        <span className="text-slate-500"> / {formatQty(ing.required)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {!effectiveReadOnly && activeForgeStep.remainingToForge > 0 && (
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  disabled={!canStartForge || startingForge}
                  onClick={() => void handleStartForge()}
                  className="btn-primary w-full h-10"
                >
                  <Flame className="w-4 h-4" aria-hidden="true" />
                  {startingForge ? t.drawer.starting : t.drawer.startInForge}
                </button>
                {!canStartForge && (
                  <p className="text-sm text-slate-400">
                    {!hasFreeSlot ? t.drawer.allSlotsBusy(unlockedSlotsCount) : t.drawer.ingredientsMissing}
                  </p>
                )}
                {forgeError && <p className="text-sm text-rose-300">{forgeError}</p>}
                <details className="group">
                  <summary className="cursor-pointer select-none text-sm text-slate-400 hover:text-slate-200 list-none inline-flex items-center gap-1.5">
                    <ChevronRight className="w-4 h-4 transition-transform group-open:rotate-90" aria-hidden="true" />
                    {t.drawer.elapsedOptional}
                  </summary>
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={999}
                      placeholder="0"
                      value={elapsedHours}
                      onChange={(e) => setElapsedHours(e.target.value)}
                      aria-label={t.drawer.hoursShort}
                      className="w-16 h-9 px-2 rounded-lg bg-sky-bg text-sm text-slate-100 tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-teal-500/60"
                    />
                    <span className="text-sm text-slate-400">{t.drawer.hoursShort}</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      placeholder="0"
                      value={elapsedMins}
                      onChange={(e) => setElapsedMins(e.target.value)}
                      aria-label={t.drawer.minsShort}
                      className="w-16 h-9 px-2 rounded-lg bg-sky-bg text-sm text-slate-100 tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-teal-500/60"
                    />
                    <span className="text-sm text-slate-400">{t.drawer.minsShort}</span>
                  </div>
                </details>
              </div>
            )}
          </DrawerSection>
        )}

        {/* Kat upgrades (pets) */}
        {petDef && petDef.katUpgrades.length > 0 && (
          <DrawerSection title={t.drawer.katUpgradesLabel}>
            <div className="divide-y divide-sky-border/70">
              {petDef.katUpgrades.map((step) => {
                const matsText =
                  step.ingredients.length > 0
                    ? step.ingredients
                        .map((ing) => `${formatQty(ing.qty)}× ${itemsById.get(ing.itemId)?.name ?? ing.itemId}`)
                        .join(', ')
                    : t.drawer.katCoinsOnly;
                return (
                  <div key={`${step.from}_${step.to}`} className="flex items-center justify-between gap-3 text-sm py-2">
                    <span className="shrink-0 font-medium">
                      <span className={RARITY_TEXT_CLASS[step.from]}>{formatPetRarityLabel(step.from)}</span>
                      <span className="text-slate-500 mx-1">→</span>
                      <span className={RARITY_TEXT_CLASS[step.to]}>{formatPetRarityLabel(step.to)}</span>
                    </span>
                    <span className="text-slate-300 text-right leading-snug">{matsText}</span>
                    <span className="text-xs text-slate-400 shrink-0 tabular-nums">{formatDur(step.durationSec)}</span>
                  </div>
                );
              })}
            </div>
          </DrawerSection>
        )}

        {/* Recipe / how to get it (when the forge section above does not already show the ingredients) */}
        {!activeForgeStep && (
          <DrawerRecipeInfoSection
            recipe={activeTier ? (recipesById.get(activeTier.itemId) ?? null) : recipe}
            item={activeTier ? (itemsById.get(activeTier.itemId) ?? actionItem) : actionItem}
            isPet={Boolean(petDef)}
            itemsById={itemsById}
            recipesById={recipesById}
            onSelectItem={onSelectItem}
          />
        )}

        <DrawerFooterActions
          usedBy={usedBy}
          formatUsedBy={usedByFormat}
          editItemId={matchedItem ? actionItem.id : null}
          showEditRecipe={Boolean(matchedItem) && !coopMember}
          wikiUrl={displayedWikiUrl}
          onOpenRecipeEditor={onOpenRecipeEditor}
        />
      </div>
    </DrawerShell>
  );
}
