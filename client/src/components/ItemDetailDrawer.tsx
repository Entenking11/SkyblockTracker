import { useEffect, useState } from 'react';
import { ExternalLink, Flame, Hammer, Pencil, SlidersHorizontal, Wrench, X } from 'lucide-react';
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
    <div className="px-6 py-5 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
        <Flame className="w-4 h-4 text-amber-400" />
        <span>{t.drawer.activeForgeSlotsLabel}</span>
      </div>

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
              className={`rounded-xl border p-3.5 space-y-2 ${
                isDone
                  ? 'bg-emerald-500/[0.08] border-emerald-500/40'
                  : isHighlighted
                    ? 'bg-amber-500/[0.08] border-amber-500/45'
                    : 'bg-sky-bg border-sky-border'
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
    </div>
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
      <div className="px-6 py-5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
          <Hammer className="w-4 h-4 text-teal-400" />
          <span>{t.drawer.obtainLabel}</span>
        </div>
        <p className="text-sm text-slate-400 leading-relaxed">{hint}</p>
      </div>
    );
  }

  const activeRecipe = recipe!;
  const upgradeBaseItem = activeRecipe.upgradesFrom ? itemsById.get(activeRecipe.upgradesFrom) : null;
  const isForge = activeRecipe.recipeType === 'forge';

  return (
    <div className="px-6 py-5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          {isForge ? (
            <Flame className="w-4 h-4 text-amber-400" />
          ) : (
            <Hammer className="w-4 h-4 text-teal-400" />
          )}
          <span className="text-sm font-semibold text-slate-300">{t.drawer.recipeInfoLabel}</span>
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
              isForge
                ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                : 'bg-teal-500/15 border-teal-500/35 text-teal-200'
            }`}
          >
            {isForge ? t.drawer.recipeTypeForge : t.drawer.recipeTypeCraft}
          </span>
          {activeRecipe.hotmReq && activeRecipe.hotmReq > 0 && (
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white/[0.06] border border-sky-border text-slate-300 tabular-nums">
              {t.drawer.hotmReqBadge(activeRecipe.hotmReq)}
            </span>
          )}
        </div>
        {activeRecipe.forgeTimeSec > 0 && (
          <span className="text-sm font-medium text-amber-300 tabular-nums">
            {formatDur(activeRecipe.forgeTimeSec)}
          </span>
        )}
      </div>

      {activeRecipe.upgradesFrom && (
        <div className="text-xs text-slate-400">
          {t.drawer.upgradesFromLabel(upgradeBaseItem?.name ?? activeRecipe.upgradesFrom)}
        </div>
      )}

      {activeRecipe.ingredients.length > 0 && (
        <div className="space-y-1.5">
          {activeRecipe.ingredients.map((ing) => {
            const ingItem = itemsById.get(ing.itemId);
            const ingRecipe = recipesById.get(ing.itemId);
            const targetKind: 'forge' | 'pool' =
              ingRecipe?.recipeType === 'forge' || ingItem?.category === 'forged' ? 'forge' : 'pool';
            const content = (
              <>
                <span className="flex items-center gap-2.5 min-w-0">
                  <ItemIcon
                    itemId={ing.itemId}
                    name={ingItem?.name ?? ing.itemId}
                    rarity={ingItem?.rarity ?? 'common'}
                    size="sm"
                  />
                  <span className={`text-sm font-medium truncate ${RARITY_TEXT_CLASS[ingItem?.rarity ?? 'common']}`}>
                    {ingItem?.name ?? ing.itemId}
                  </span>
                </span>
                <span className="text-sm font-semibold text-slate-200 tabular-nums shrink-0">
                  {formatQty(ing.qty)}×
                </span>
              </>
            );

            if (ingItem && onSelectItem) {
              return (
                <button
                  key={ing.itemId}
                  type="button"
                  onClick={() => onSelectItem({ kind: targetKind, itemId: ing.itemId })}
                  className="w-full px-3 py-2 rounded-lg bg-sky-bg border border-sky-border hover:bg-sky-elevated hover:border-sky-border-strong flex items-center justify-between gap-2 text-left transition"
                >
                  {content}
                </button>
              );
            }

            return (
              <div
                key={ing.itemId}
                className="px-3 py-2 rounded-lg bg-sky-bg border border-sky-border flex items-center justify-between gap-2"
              >
                {content}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DrawerFooterActions({
  usedBy,
  editItemId,
  wikiUrl,
  showEditRecipe,
  onOpenRecipeEditor,
}: {
  usedBy?: Array<{ goalId: string; goalItemName: string; quantity: number }>;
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
                <span className="text-slate-400 tabular-nums shrink-0">{formatQty(u.quantity)}×</span>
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
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-sky-elevated hover:bg-sky-hover border border-sky-border text-sm font-medium text-slate-200 transition"
          >
            <Pencil className="w-4 h-4 text-teal-400" />
            {t.drawer.editRecipe}
          </button>
        )}

        <a
          href={wikiUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-sky-elevated hover:bg-sky-hover border border-sky-border text-sm font-medium text-slate-200 transition"
        >
          <ExternalLink className="w-4 h-4 text-sky-400" />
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

  return (
    <DrawerShell visible={isVisible} closeAria={t.drawer.closeAria} onClose={onClose}>
      {/* Header */}
      <div className="px-6 pt-5 pb-3 flex items-start justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <ItemIcon itemId={headerIconId} name={tierLabel} rarity={displayRarity} size="xl" />
          <div className="min-w-0">
            <h2 className={`text-xl font-bold leading-snug break-words ${RARITY_TEXT_CLASS[displayRarity]}`}>
              {tierLabel}
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              {coopMember && (
                <span className="px-2 py-0.5 rounded-md bg-teal-500/15 border border-teal-500/35 text-[11px] font-semibold text-teal-200">
                  {t.drawer.coopMemberBadge(coopMember.username)}
                </span>
              )}
              <p className="text-sm text-slate-400">
                {requiredBase > 0
                  ? missingBase <= 0.001
                    ? t.drawer.done
                    : t.drawer.missingAmount(
                        isPowder
                          ? formatCompactNumber(missingBase, lang)
                          : `${formatQty(missingTier)} ${!petDef ? (activeTier?.shortLabel ?? '') : ''}`.trim()
                      )
                  : t.drawer.poolAmount(
                      isPowder
                        ? formatCompactNumber(displayOwnedCount, lang)
                        : formatQty(convertBaseToTier(displayOwnedCount, inputMultiplier))
                    )}
              </p>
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
        {/* Progress */}
        {requiredBase > 0 && (
          <div className="px-6 py-5 space-y-3">
            <div className="flex items-baseline justify-between text-base tabular-nums">
              <span className="font-semibold text-slate-100">
                {isPowder
                  ? `${formatCompactNumber(effOwnedTier, lang)} / ${formatCompactNumber(requiredTier, lang)}`
                  : `${formatQty(effOwnedTier)} / ${formatQty(requiredTier)}`}
              </span>
              <span className="text-sm font-semibold text-slate-400">
                {lang === 'en' ? `${Math.round(progressPct)}%` : `${Math.round(progressPct)} %`}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-sky-hover overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  missingBase <= 0.001
                    ? 'bg-emerald-400'
                    : isForgeView || isEditingForgedTier
                      ? 'bg-amber-400'
                      : 'bg-teal-400'
                }`}
                style={{ width: `${Math.min(100, progressPct)}%` }}
              />
            </div>
            {rawNeed && rawNeed.creditedFromPartsBase > 0 && (
              <p className="text-sm text-sky-300 tabular-nums">
                {t.drawer.rawLine(
                  formatQty(convertBaseToTier(rawOwnedBase, tierBaseUnits)),
                  formatQty(convertBaseToTier(rawNeed.creditedFromPartsBase, tierBaseUnits))
                )}
              </p>
            )}
            {activeForgeStep && activeForgeStep.inForge > 0 && (
              <p className="text-sm text-amber-300 tabular-nums">
                {t.drawer.inForgeCount(activeForgeStep.inForge)}
              </p>
            )}
          </div>
        )}

        {/* Running Forge Slots for this item */}
        <DrawerActiveSlotsSection
          slots={matchingRunningSlots}
          highlightedSlotId={activeSelection.kind === 'forge' ? activeSelection.activeSlotId : undefined}
        />

        {/* Pet Rarity Selector */}
        {petDef && activePetRarity && (
          <div className="px-6 py-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-300">{t.drawer.petRarityLabel}</span>
              <span className="text-sm text-slate-400 tabular-nums">{formatQty(petOwnedAtLeastRarity)}×</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {petDef.rarities.map((rarity) => {
                const active = activePetRarity === rarity;
                const exactCount = effectivePool[getPetPoolKey(petDef.itemId, rarity)] ?? 0;
                return (
                  <button
                    key={rarity}
                    type="button"
                    onClick={() => setSelectedTierId(rarity)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-semibold border transition ${
                      active
                        ? 'bg-white/[0.08] border-teal-500/60'
                        : 'bg-sky-elevated border-sky-border hover:border-sky-border-strong'
                    } ${RARITY_TEXT_CLASS[rarity]}`}
                  >
                    {formatPetRarityLabel(rarity)}
                    {exactCount > 0 ? ` (${exactCount})` : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tier Switcher (non-pet compression families) */}
        {!petDef && fam && fam.tiers.length > 1 && (
          <div className="px-6 py-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-300">{t.drawer.tierLabel}</span>
              <span className="text-sm text-slate-400 tabular-nums">
                {isEditingForgedTier
                  ? `${t.drawer.forgedInventoryLabel}: ${formatQty(targetOwnedBase)}`
                  : t.drawer.baseLabel(formatQty(rawOwnedBase))}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {fam.tiers.map((tier) => {
                const active = activeTier?.id === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setSelectedTierId(tier.id)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                      active
                        ? tier.isForgedEquivalent
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-500/50'
                          : 'bg-teal-500/20 text-teal-200 border border-teal-500/50'
                        : 'bg-sky-elevated text-slate-300 border border-sky-border hover:text-white'
                    }`}
                  >
                    {tier.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {composition && (
          <div className="px-6 py-5 space-y-2">
            <span className="text-sm font-semibold text-slate-300">{t.drawer.compositionHeading}</span>
            <div className="divide-y divide-sky-border/70">
              {composition.rows.map(({ tier, count, base }) => (
                <div key={tier.id} className="flex items-center gap-3 py-2">
                  <ItemIcon itemId={tier.itemId} name={tier.label} rarity={itemsById.get(tier.itemId)?.rarity ?? item.rarity} size="sm" />
                  <span className="flex-1 min-w-0 text-sm text-slate-200 truncate">{tier.label}</span>
                  <span className="text-sm font-semibold text-slate-100 tabular-nums">{formatQty(count)}×</span>
                  <span className="w-24 text-right text-xs text-slate-500 tabular-nums">
                    {tier.id === activeTier?.id ? '' : `= ${formatQty(convertBaseToTier(base, tierBaseUnits))}`}
                  </span>
                </div>
              ))}
              {composition.otherBase > 0.5 && (
                <div className="flex items-center gap-3 py-2">
                  <span className="flex-1 text-sm text-slate-400">{t.drawer.compositionOther}</span>
                  <span className="w-24 text-right text-xs text-slate-500 tabular-nums">
                    = {formatQty(convertBaseToTier(composition.otherBase, tierBaseUnits))}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 pt-2.5">
                <span className="text-sm font-semibold text-slate-300">{t.drawer.compositionTotal}</span>
                <span className="text-sm font-semibold text-slate-100 tabular-nums">
                  {formatQty(convertBaseToTier(composition.totalBase, tierBaseUnits))} {tierLabel}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Pool Stock Display (+ manual controls ONLY when not read-only) */}
        <div className="px-6 py-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-300">
              {isEditingForgedTier ? `${t.drawer.forgedInventoryLabel} (${tierLabel})` : t.drawer.inventoryLabel}
            </span>
            <span className="text-sm font-semibold text-slate-200 tabular-nums shrink-0">
              {formatQty(convertBaseToTier(targetOwnedBase, inputMultiplier))}
            </span>
          </div>

          {!effectiveReadOnly && (
            <>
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
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-sky-bg border border-sky-border text-base text-slate-100 placeholder:text-slate-500 tabular-nums focus:outline-none focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={submitQuick}
                  className="px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-base font-semibold text-accent-on transition"
                >
                  {t.drawer.addBtn}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(petDef ? [1] : isPowder ? [50_000, 250_000, 1_000_000] : [1, 16, 64]).map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => onChangePoolQuantity(targetPoolItemId, targetOwnedBase + inc * inputMultiplier)}
                    className="px-3 py-1.5 rounded-lg bg-sky-elevated hover:bg-teal-600/25 border border-sky-border text-sm font-semibold text-teal-300 tabular-nums transition"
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
                    className="px-3.5 py-1.5 rounded-lg bg-sky-elevated hover:bg-sky-hover border border-sky-border text-sm font-semibold text-slate-200 ml-auto"
                  >
                    {t.drawer.maxBtn}
                  </button>
                )}
                {targetOwnedBase > 0 && (
                  <button
                    type="button"
                    onClick={() => onChangePoolQuantity(targetPoolItemId, 0, targetOwnedBase, tierLabel)}
                    className={`px-3.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-sm font-semibold text-rose-300 ${petDef ? 'ml-auto' : ''}`}
                  >
                    0
                  </button>
                )}
              </div>

              {!petDef && (
                <div className="pt-1">
                  <input
                    type="range"
                    min={0}
                    max={sliderMaxBase}
                    step={sliderStep}
                    value={Math.min(sliderMaxBase, targetOwnedBase)}
                    onChange={(e) => onChangePoolQuantity(targetPoolItemId, Number(e.target.value))}
                    className="w-full sky-slider"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Kat Upgrades (for Pets) */}
        {petDef && petDef.katUpgrades.length > 0 && (
          <div className="px-6 py-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
              <SlidersHorizontal className="w-4 h-4 text-amber-400" />
              {t.drawer.katUpgradesLabel}
            </div>
            <div className="space-y-2">
              {petDef.katUpgrades.map((step) => {
                const matsText =
                  step.ingredients.length > 0
                    ? step.ingredients
                        .map((ing) => `${formatQty(ing.qty)}× ${itemsById.get(ing.itemId)?.name ?? ing.itemId}`)
                        .join(', ')
                    : t.drawer.katCoinsOnly;
                return (
                  <div
                    key={`${step.from}_${step.to}`}
                    className="flex items-center justify-between gap-3 text-sm py-1"
                  >
                    <span className="shrink-0 font-medium">
                      <span className={RARITY_TEXT_CLASS[step.from]}>{formatPetRarityLabel(step.from)}</span>
                      <span className="text-slate-500 mx-1">→</span>
                      <span className={RARITY_TEXT_CLASS[step.to]}>{formatPetRarityLabel(step.to)}</span>
                    </span>
                    <span className="text-slate-300 text-right leading-snug">{matsText}</span>
                    <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                      {formatDur(step.durationSec)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Forge Action & Ingredients (when item is part of an active goal forgeStep) */}
        {activeForgeStep && (
          <div className="px-6 py-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-300">
                {t.drawer.theForgeLabel}
                {isEditingForgedTier ? ` · ${forgedTierItem.name}` : ''}
              </span>
              <span className="text-sm font-medium text-amber-300 tabular-nums">
                {formatDur(activeForgeStep.effectiveDurationSec)}
              </span>
            </div>

            {activeForgeStep.directIngredients.length > 0 && (
              <div className="space-y-1.5">
                {activeForgeStep.directIngredients.map((ing) => {
                  const ok = ing.missing <= 0.001;
                  const ingItem = itemsById.get(ing.itemId);
                  const ingRecipe = recipesById.get(ing.itemId);
                  const targetKind: 'forge' | 'pool' =
                    ingRecipe?.recipeType === 'forge' || ingItem?.category === 'forged' ? 'forge' : 'pool';
                  const rowInner = (
                    <>
                      <span className={`flex items-center gap-2 min-w-0 ${ok ? 'text-emerald-300' : 'text-slate-300'}`}>
                        <span className="shrink-0">{ok ? '✓' : '✗'}</span>
                        <ItemIcon
                          itemId={ing.itemId}
                          name={ing.name}
                          rarity={ingItem?.rarity ?? 'common'}
                          size="sm"
                        />
                        <span className="truncate">{ing.name}</span>
                      </span>
                      <span className={`tabular-nums font-semibold shrink-0 ${ok ? 'text-emerald-300' : 'text-slate-400'}`}>
                        {formatQty(Math.min(ing.available, ing.required))} / {formatQty(ing.required)}
                      </span>
                    </>
                  );

                  if (ingItem && onSelectItem) {
                    return (
                      <button
                        key={ing.itemId}
                        type="button"
                        onClick={() => onSelectItem({ kind: targetKind, itemId: ing.itemId })}
                        className="w-full px-3 py-2 rounded-lg bg-sky-bg border border-sky-border hover:bg-sky-elevated hover:border-sky-border-strong flex items-center justify-between gap-2 text-left text-[15px] transition"
                      >
                        {rowInner}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={ing.itemId}
                      className="px-3 py-2 rounded-lg bg-sky-bg border border-sky-border flex items-center justify-between gap-2 text-[15px]"
                    >
                      {rowInner}
                    </div>
                  );
                })}
              </div>
            )}

            {!effectiveReadOnly && (
              <>
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-sm text-slate-400">{t.drawer.elapsedOptional}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={999}
                      placeholder="0"
                      value={elapsedHours}
                      onChange={(e) => setElapsedHours(e.target.value)}
                      className="w-16 px-2.5 py-1.5 rounded-lg bg-sky-bg border border-sky-border text-sm text-slate-100 tabular-nums text-center focus:outline-none focus:border-amber-500"
                    />
                    <span className="text-sm text-slate-400">{t.drawer.hoursShort}</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      placeholder="0"
                      value={elapsedMins}
                      onChange={(e) => setElapsedMins(e.target.value)}
                      className="w-16 px-2.5 py-1.5 rounded-lg bg-sky-bg border border-sky-border text-sm text-slate-100 tabular-nums text-center focus:outline-none focus:border-amber-500"
                    />
                    <span className="text-sm text-slate-400">{t.drawer.minsShort}</span>
                  </div>
                </div>

                {forgeError && <p className="text-sm text-rose-300">{forgeError}</p>}

                <button
                  type="button"
                  disabled={!canStartForge || startingForge}
                  onClick={() => void handleStartForge()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-base font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-accent-on transition"
                >
                  <Flame className="w-5 h-5" />
                  {startingForge ? t.drawer.starting : t.drawer.startInForge}
                </button>

                {!canStartForge && activeForgeStep.remainingToForge > 0 && (
                  <p className="text-sm text-slate-400">
                    {!hasFreeSlot ? t.drawer.allSlotsBusy(unlockedSlotsCount) : t.drawer.ingredientsMissing}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* Recipe / Obtain Info (always shown for the active tier/item when no activeForgeStep renders ingredients) */}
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
          editItemId={matchedItem ? actionItem.id : null}
          showEditRecipe={Boolean(matchedItem) && !coopMember}
          wikiUrl={displayedWikiUrl}
          onOpenRecipeEditor={onOpenRecipeEditor}
        />
      </div>
    </DrawerShell>
  );
}
