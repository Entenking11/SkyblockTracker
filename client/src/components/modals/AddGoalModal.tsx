import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Globe, Hammer, Loader2, Mountain, Plus, Search, Shield, Wrench, X } from 'lucide-react';
import {
  DRILL_PRESET_OPTIONS,
  formatCompactNumber,
  formatPetRarityLabel,
  getKatUpgradeSummary,
  getPetDefinition,
  isPowderItemId,
  parseSmartQuantityInput,
  POWDER_ITEM_IDS,
  UPGRADE_PRESET_GROUPS,
  type DivanArmorPresetConfig,
  type GemstoneQuality,
  type ItemDefinition,
  type ItemRarity,
  type PetRarity,
  type PowderItemId,
  type RecipeDefinition,
  type UpgradePresetGroup,
} from '@skyblock-tracker/shared';
import { api } from '../../api/client';
import { useI18n } from '../../i18n/I18nContext';
import { RARITY_TEXT_CLASS } from '../../utils/rarity';
import { ItemIcon } from '../ItemIcon';

interface AddGoalModalProps {
  open: boolean;
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  onClose: () => void;
  onAdded: (label: string, viaWiki?: boolean) => Promise<void>;
}

type ModalTab = 'search' | 'drills' | 'divan' | 'upgrades' | 'powder';
const POWDER_PRESET_AMOUNTS = [1_000_000, 2_000_000, 4_000_000, 8_000_000, 12_000_000] as const;

const QUALITY_OPTIONS: Array<{ value: GemstoneQuality; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'fine', label: 'Fine' },
  { value: 'flawless', label: 'Flawless' },
  { value: 'perfect', label: 'Perfect' },
];

const GEM_QUALITY_RARITY: Record<GemstoneQuality, ItemRarity> = {
  none: 'common',
  fine: 'rare',
  flawless: 'epic',
  perfect: 'legendary',
};

export function AddGoalModal({
  open,
  items,
  recipes,
  onClose,
  onAdded,
}: AddGoalModalProps) {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<ModalTab>('search');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Search / Wiki tab
  const [query, setQuery] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [selectedSearchPetId, setSelectedSearchPetId] = useState<string | null>(null);

  // Drills tab
  const [drillId, setDrillId] = useState<string>('titanium_drill_dr_x655');
  const [drillUpgradeOnly, setDrillUpgradeOnly] = useState(false);

  // Divan tab
  const [divanConfig, setDivanConfig] = useState<DivanArmorPresetConfig>({
    pieces: { helmet: true, chestplate: true, leggings: true, boots: true },
    chambers: 20,
    gemstones: {
      jade: { quality: 'perfect', count: 8 },
      amber: { quality: 'perfect', count: 8 },
      topaz: { quality: 'perfect', count: 4 },
    },
  });

  // Upgrades tab (Forge NPC groups)
  const [upgradeGroupId, setUpgradeGroupId] = useState<UpgradePresetGroup['id']>('refining');
  const activeUpgradeGroup = UPGRADE_PRESET_GROUPS.find((g) => g.id === upgradeGroupId) ?? UPGRADE_PRESET_GROUPS[0];
  const [upgradeItemId, setUpgradeItemId] = useState<string>(activeUpgradeGroup.items[0].itemId);
  const [gearUpgradeOnly, setGearUpgradeOnly] = useState(false);

  // Shared Pet Rarity & Kat-Upgrade state
  const [petRarity, setPetRarity] = useState<PetRarity>('legendary');
  const [useKatUpgrade, setUseKatUpgrade] = useState(false);
  const [katFromRarity, setKatFromRarity] = useState<PetRarity>('epic');

  // Powder tab
  const [powderId, setPowderId] = useState<PowderItemId>('mithril_powder');
  const [powderInput, setPowderInput] = useState('4m');
  const parsedPowder = parseSmartQuantityInput(powderInput, 0, 1, 'set');
  const parsedPowderQty =
    parsedPowder.valid && parsedPowder.newBaseQuantity >= 1 ? Math.round(parsedPowder.newBaseQuantity) : 0;

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const recipesById = useMemo(() => new Map(recipes.map((r) => [r.itemId, r])), [recipes]);
  const trimmed = query.trim();
  const isUrl = trimmed.startsWith('http://') || trimmed.startsWith('https://');

  const suggestions = useMemo(() => {
    if (!trimmed || isUrl) return [];
    const q = trimmed.toLowerCase();
    return items
      .filter((it) => {
        const alias = it.id === 'pendant_of_divan' ? "divan's pendant" : '';
        return it.name.toLowerCase().includes(q) || alias.includes(q);
      })
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 8);
  }, [items, trimmed, isUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const selectedDrill = DRILL_PRESET_OPTIONS.find((d) => d.itemId === drillId);
  const selectedUpgrade = activeUpgradeGroup.items.find((i) => i.itemId === upgradeItemId) ?? activeUpgradeGroup.items[0];
  const activePetId =
    tab === 'search'
      ? selectedSearchPetId
      : tab === 'upgrades'
        ? selectedUpgrade.itemId
        : null;
  const activePetDef = activePetId ? getPetDefinition(activePetId) : null;

  const initPetSelection = (petId: string) => {
    const def = getPetDefinition(petId);
    if (!def) return;
    setPetRarity(def.defaultRarity);
    setUseKatUpgrade(false);
    const prevIdx = Math.max(0, def.rarities.indexOf(def.defaultRarity) - 1);
    setKatFromRarity(def.rarities[prevIdx] ?? def.rarities[0]);
  };

  const renderPetConfigurator = () => {
    if (!activePetDef) return null;
    const validTargetIdx = Math.max(0, activePetDef.rarities.indexOf(petRarity));
    const currentTargetRarity = activePetDef.rarities[validTargetIdx] ?? activePetDef.defaultRarity;
    const lowerRarities = activePetDef.rarities.slice(0, validTargetIdx);
    const validKatFrom = lowerRarities.includes(katFromRarity)
      ? katFromRarity
      : lowerRarities[lowerRarities.length - 1];
    const katSummary =
      useKatUpgrade && validKatFrom
        ? getKatUpgradeSummary(activePetDef.itemId, validKatFrom, currentTargetRarity)
        : null;

    return (
      <div className="rounded-xl border border-sky-border bg-sky-bg p-4 space-y-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            {t.addGoal.petRarityLabel}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activePetDef.rarities.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setPetRarity(r);
                  const idx = activePetDef.rarities.indexOf(r);
                  if (idx <= 0) {
                    setUseKatUpgrade(false);
                  } else if (activePetDef.rarities.indexOf(katFromRarity) >= idx) {
                    setKatFromRarity(activePetDef.rarities[idx - 1]);
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold border transition ${
                  currentTargetRarity === r
                    ? 'bg-white/[0.08] border-teal-500/60'
                    : 'bg-sky-surface border-sky-border hover:border-sky-border-strong'
                } ${RARITY_TEXT_CLASS[r]}`}
              >
                {formatPetRarityLabel(r)}
              </button>
            ))}
          </div>
        </div>

        {lowerRarities.length > 0 && (
          <div className="pt-2 border-t border-sky-border space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm font-medium text-slate-200">{t.addGoal.katUpgradeLabel}</span>
              <input
                type="checkbox"
                checked={useKatUpgrade}
                onChange={(e) => setUseKatUpgrade(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
              />
            </label>

            {useKatUpgrade && validKatFrom && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400 mr-1">{t.addGoal.katFromLabel}:</span>
                  {lowerRarities.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setKatFromRarity(r)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition ${
                        validKatFrom === r
                          ? 'bg-amber-500/20 border-amber-500/50'
                          : 'bg-sky-surface border-sky-border hover:border-sky-border-strong'
                      } ${RARITY_TEXT_CLASS[r]}`}
                    >
                      {formatPetRarityLabel(r)}
                    </button>
                  ))}
                </div>

                {katSummary && (
                  <div className="text-xs text-slate-300 bg-sky-surface border border-sky-border rounded-lg px-3 py-2">
                    <span className="text-slate-400">{t.addGoal.katPreviewLabel}: </span>
                    {katSummary.ingredients.length > 0
                      ? katSummary.ingredients
                          .map((ing) => `${ing.qty}× ${itemsById.get(ing.itemId)?.name ?? ing.itemId}`)
                          .join(', ')
                      : t.addGoal.katCoinsOnly}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const buildPetGoalParams = (def: NonNullable<ReturnType<typeof getPetDefinition>>) => {
    const validTargetIdx = Math.max(0, def.rarities.indexOf(petRarity));
    const targetRarity = def.rarities[validTargetIdx] ?? def.defaultRarity;
    const lowerRarities = def.rarities.slice(0, validTargetIdx);
    const katFrom =
      useKatUpgrade && lowerRarities.length > 0
        ? lowerRarities.includes(katFromRarity)
          ? katFromRarity
          : lowerRarities[lowerRarities.length - 1]
        : null;
    return { targetRarity, katFrom };
  };

  const handleSelectLocal = async (item: ItemDefinition) => {
    if (isPowderItemId(item.id)) {
      setPowderId(item.id);
      setTab('powder');
      setErrorMsg(null);
      return;
    }
    if (getPetDefinition(item.id)) {
      setSelectedSearchPetId(item.id);
      initPetSelection(item.id);
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.addGoalDirect({ itemId: item.id, quantity: Math.max(1, quantity) });
      setQuery('');
      setQuantity(1);
      await onAdded(item.name, false);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.addGoal.addFailed);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      if (tab === 'search') {
        if (selectedSearchPetId && activePetDef) {
          const { targetRarity, katFrom } = buildPetGoalParams(activePetDef);
          await api.addGoalDirect({
            itemId: activePetDef.itemId,
            quantity: Math.max(1, quantity),
            targetRarity,
            katFromRarity: katFrom,
          });
          setQuery('');
          setQuantity(1);
          setSelectedSearchPetId(null);
          await onAdded(`${formatPetRarityLabel(targetRarity)} ${activePetDef.name}`, false);
          onClose();
          return;
        }
        if (!trimmed) return;
        if (!isUrl) {
          const exact = items.find((i) => i.name.toLowerCase() === trimmed.toLowerCase());
          if (exact) {
            if (isPowderItemId(exact.id)) {
              setPowderId(exact.id);
              setTab('powder');
              setSaving(false);
              return;
            }
            if (getPetDefinition(exact.id)) {
              setSelectedSearchPetId(exact.id);
              initPetSelection(exact.id);
              setSaving(false);
              return;
            }
            await handleSelectLocal(exact);
            return;
          }
        }
        const res = await api.importWikiItem(trimmed, null, Math.max(1, quantity));
        setQuery('');
        setQuantity(1);
        await onAdded(res.rootItem.name, true);
        onClose();
      } else if (tab === 'drills') {
        await api.addDrillPresetDirect(drillId, selectedDrill?.hasPrevious ? drillUpgradeOnly : false);
        await onAdded(selectedDrill?.label ?? 'Drill');
        onClose();
      } else if (tab === 'divan') {
        await api.addDivanPresetDirect(divanConfig);
        await onAdded('Armor of Divan');
        onClose();
      } else if (tab === 'powder') {
        if (parsedPowderQty <= 0) {
          setErrorMsg(t.addGoal.powderInvalidAmount);
          return;
        }
        await api.addGoalDirect({ itemId: powderId, quantity: parsedPowderQty });
        const powderName = itemsById.get(powderId)?.name ?? powderId;
        await onAdded(`${formatCompactNumber(parsedPowderQty, lang)} ${powderName}`);
        onClose();
      } else if (activePetDef) {
        const { targetRarity, katFrom } = buildPetGoalParams(activePetDef);
        await api.addGoalDirect({
          itemId: activePetDef.itemId,
          quantity: 1,
          targetRarity,
          katFromRarity: katFrom,
        });
        await onAdded(`${formatPetRarityLabel(targetRarity)} ${activePetDef.name}`);
        onClose();
      } else {
        const targetIds =
          selectedUpgrade.setItemIds && selectedUpgrade.setItemIds.length > 0
            ? selectedUpgrade.setItemIds
            : [selectedUpgrade.itemId];
        for (const id of targetIds) {
          await api.addGoalDirect({
            itemId: id,
            quantity: 1,
            upgradeOnly: selectedUpgrade.hasPrevious ? gearUpgradeOnly : false,
          });
        }
        await onAdded(selectedUpgrade.label);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.addGoal.addFailed);
    } finally {
      setSaving(false);
    }
  };

  const isElectron = Boolean(window.skyblockDesktop?.isElectron);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${isElectron ? 'top-[56px]' : 'top-0'} z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 electron-no-drag`}
    >
      <div className="w-full max-w-2xl max-h-full flex flex-col rounded-2xl border border-sky-border bg-sky-surface shadow-2xl overflow-hidden electron-no-drag">
        <div className="px-6 py-4 border-b border-sky-border flex items-center justify-between shrink-0 electron-no-drag">
          <h3 className="text-lg font-bold text-slate-100">{t.addGoal.title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.confirm.closeAria}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.05] electron-no-drag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-3 flex flex-wrap gap-2 border-b border-sky-border bg-sky-surface shrink-0">
          {([
            ['search', t.addGoal.tabs.search, Globe],
            ['drills', t.addGoal.tabs.drills, Hammer],
            ['divan', t.addGoal.tabs.divan, Shield],
            ['upgrades', t.addGoal.tabs.upgrades, Wrench],
            ['powder', t.addGoal.tabs.powder, Mountain],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                tab === key
                  ? 'bg-teal-500/20 text-teal-200 border border-teal-500/45'
                  : 'bg-sky-bg text-slate-400 hover:text-slate-200 border border-sky-border'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5 flex-1 min-h-0 overflow-y-auto">
          {tab === 'search' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3 relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    autoFocus
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSelectedSearchPetId(null);
                    }}
                    placeholder={t.addGoal.searchPlaceholder}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-sky-bg border border-sky-border text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <input
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    title={t.addGoal.qtyTitle}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-sky-bg border border-sky-border text-base text-slate-100 tabular-nums focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {selectedSearchPetId && activePetDef ? (
                renderPetConfigurator()
              ) : (
                suggestions.length > 0 && (
                  <div className="rounded-xl border border-sky-border bg-sky-bg divide-y divide-sky-border/70 max-h-60 overflow-y-auto">
                    {suggestions.map((item) => {
                      const rec = recipesById.get(item.id);
                      const badge =
                        rec?.recipeType === 'forge'
                          ? t.addGoal.recipeBadge.forge
                          : rec?.recipeType === 'craft'
                            ? t.addGoal.recipeBadge.craft
                            : t.addGoal.recipeBadge.raw;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSelectLocal(item)}
                          className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-sky-elevated text-left transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <ItemIcon itemId={item.id} name={item.name} rarity={item.rarity} size="sm" />
                            <span className={`text-[15px] font-medium truncate ${RARITY_TEXT_CLASS[item.rarity]}`}>
                              {item.name}
                            </span>
                          </div>
                          <span className="text-sm text-slate-400 shrink-0">{badge}</span>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </>
          )}

          {tab === 'drills' && (
            <>
              <div className="space-y-2">
                {DRILL_PRESET_OPTIONS.map((opt) => (
                  <button
                    key={opt.itemId}
                    type="button"
                    onClick={() => setDrillId(opt.itemId)}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-left transition ${
                      drillId === opt.itemId
                        ? 'border-teal-500/65 bg-teal-500/10 text-slate-100'
                        : 'border-sky-border bg-sky-bg text-slate-300 hover:border-sky-border-strong'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <ItemIcon
                        itemId={opt.itemId}
                        name={opt.label}
                        size="sm"
                        rarity={opt.itemId === 'divans_drill' ? 'mythic' : opt.itemId === 'titanium_drill_dr_x655' ? 'legendary' : 'epic'}
                      />
                      <span className="text-base font-medium">{opt.label}</span>
                    </div>
                    <span className="text-sm text-slate-400">HotM {opt.hotm}</span>
                  </button>
                ))}
              </div>

              {selectedDrill?.hasPrevious && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDrillUpgradeOnly(false)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition ${
                      !drillUpgradeOnly
                        ? 'border-teal-500/65 bg-teal-500/15 text-teal-200'
                        : 'border-sky-border bg-sky-bg text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.addGoal.fullFromScratch}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrillUpgradeOnly(true)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition ${
                      drillUpgradeOnly
                        ? 'border-teal-500/65 bg-teal-500/15 text-teal-200'
                        : 'border-sky-border bg-sky-bg text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.addGoal.upgradeOnly}
                  </button>
                </div>
              )}
            </>
          )}

          {tab === 'divan' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                {([
                  ['helmet', 'helmet_of_divan', 'Helmet of Divan'],
                  ['chestplate', 'chestplate_of_divan', 'Chestplate of Divan'],
                  ['leggings', 'leggings_of_divan', 'Leggings of Divan'],
                  ['boots', 'boots_of_divan', 'Boots of Divan'],
                ] as const).map(([key, itemId, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-sky-bg border border-sky-border cursor-pointer hover:border-sky-border-strong transition"
                  >
                    <input
                      type="checkbox"
                      checked={divanConfig.pieces[key]}
                      onChange={(e) =>
                        setDivanConfig((prev) => ({
                          ...prev,
                          pieces: { ...prev.pieces, [key]: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
                    />
                    <ItemIcon itemId={itemId} name={label} rarity="legendary" size="sm" />
                    <span className="text-[15px] font-medium text-amber-300 truncate">{label}</span>
                  </label>
                ))}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2 text-sm">
                  <div className="flex items-center gap-2.5">
                    <ItemIcon itemId="gemstone_chamber" name="Gemstone Chamber" rarity="epic" size="sm" />
                    <span className="font-medium text-slate-300">{t.addGoal.chambersLabel}</span>
                  </div>
                  <span className="font-semibold text-teal-300 tabular-nums">{divanConfig.chambers}×</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={divanConfig.chambers}
                  onChange={(e) => setDivanConfig((p) => ({ ...p, chambers: Number(e.target.value) }))}
                  className="w-full sky-slider"
                />
              </div>

              <div className="space-y-2">
                {([
                  ['jade', 'Jade Gemstone', 'text-emerald-400'],
                  ['amber', 'Amber Gemstone', 'text-amber-400'],
                  ['topaz', 'Topaz Gemstone', 'text-yellow-300'],
                ] as const).map(([gem, label, colorClass]) => {
                  const gemQual = divanConfig.gemstones[gem].quality;
                  const gemIconId = gemQual === 'none' ? `rough_${gem}_gemstone` : `${gemQual}_${gem}_gemstone`;
                  const gemRarity = GEM_QUALITY_RARITY[gemQual];
                  return (
                    <div key={gem} className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-sky-bg border border-sky-border">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ItemIcon itemId={gemIconId} name={label} rarity={gemRarity} size="sm" />
                        <span className={`text-sm font-semibold w-32 ${colorClass}`}>{label}</span>
                      </div>
                      <select
                        value={gemQual}
                        onChange={(e) =>
                          setDivanConfig((p) => ({
                            ...p,
                            gemstones: {
                              ...p.gemstones,
                              [gem]: { ...p.gemstones[gem], quality: e.target.value as GemstoneQuality },
                            },
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-sky-surface border border-sky-border text-sm text-slate-200"
                      >
                        {QUALITY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        disabled={gemQual === 'none'}
                        value={divanConfig.gemstones[gem].count}
                        onChange={(e) =>
                          setDivanConfig((p) => ({
                            ...p,
                            gemstones: {
                              ...p.gemstones,
                              [gem]: { ...p.gemstones[gem], count: Math.max(0, Number(e.target.value) || 0) },
                            },
                          }))
                        }
                        className="w-20 px-3 py-1.5 rounded-lg bg-sky-surface border border-sky-border text-sm text-slate-100 tabular-nums disabled:opacity-40"
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'upgrades' && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {UPGRADE_PRESET_GROUPS.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => {
                      setUpgradeGroupId(grp.id);
                      if (grp.items.length > 0) {
                        const firstId = grp.items[0].itemId;
                        setUpgradeItemId(firstId);
                        initPetSelection(firstId);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition ${
                      upgradeGroupId === grp.id
                        ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                        : 'bg-sky-bg border-sky-border text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.addGoal.upgradeGroups[grp.id] ?? grp.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {activeUpgradeGroup.items.map((opt) => (
                  <button
                    key={opt.itemId}
                    type="button"
                    onClick={() => {
                      setUpgradeItemId(opt.itemId);
                      initPetSelection(opt.itemId);
                    }}
                    className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl border text-left transition ${
                      selectedUpgrade.itemId === opt.itemId
                        ? 'border-sky-500/65 bg-sky-500/10'
                        : 'border-sky-border bg-sky-bg hover:border-sky-border-strong'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <ItemIcon itemId={opt.itemId} name={opt.label} rarity={opt.rarity} size="sm" />
                      <span className={`text-[15px] font-medium ${RARITY_TEXT_CLASS[opt.rarity]}`}>{opt.label}</span>
                    </div>
                    {opt.hotm !== undefined && (
                      <span className="text-sm text-slate-400 tabular-nums">HotM {opt.hotm}</span>
                    )}
                  </button>
                ))}
              </div>

              {renderPetConfigurator()}

              {selectedUpgrade.hasPrevious && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setGearUpgradeOnly(false)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition ${
                      !gearUpgradeOnly
                        ? 'border-sky-500/65 bg-sky-500/15 text-sky-200'
                        : 'border-sky-border bg-sky-bg text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.addGoal.fullFromScratch}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGearUpgradeOnly(true)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition ${
                      gearUpgradeOnly
                        ? 'border-sky-500/65 bg-sky-500/15 text-sky-200'
                        : 'border-sky-border bg-sky-bg text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.addGoal.upgradeOnly}
                  </button>
                </div>
              )}
            </>
          )}

          {tab === 'powder' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {POWDER_ITEM_IDS.map((id) => {
                  const powderItem = itemsById.get(id);
                  const label = powderItem?.name ?? (id === 'mithril_powder' ? 'Mithril Powder' : 'Gemstone Powder');
                  const rarity: ItemRarity = powderItem?.rarity ?? (id === 'mithril_powder' ? 'uncommon' : 'epic');
                  const active = powderId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPowderId(id)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition ${
                        active
                          ? 'border-teal-500/65 bg-teal-500/10'
                          : 'border-sky-border bg-sky-bg hover:border-sky-border-strong'
                      }`}
                    >
                      <ItemIcon itemId={id} name={label} rarity={rarity} size="md" />
                      <span className={`text-base font-semibold ${RARITY_TEXT_CLASS[rarity]}`}>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <span>{t.addGoal.powderTargetLabel}</span>
                  {parsedPowderQty > 0 && (
                    <span className="text-teal-300 tabular-nums">
                      {parsedPowderQty.toLocaleString(lang === 'en' ? 'en-US' : 'de-DE')} (
                      {formatCompactNumber(parsedPowderQty, lang)})
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={powderInput}
                  onChange={(e) => setPowderInput(e.target.value)}
                  placeholder={t.addGoal.powderPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-sky-bg border border-sky-border text-base text-slate-100 placeholder:text-slate-500 tabular-nums focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-400">{t.addGoal.powderPresetsLabel}</div>
                <div className="flex flex-wrap gap-2">
                  {POWDER_PRESET_AMOUNTS.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setPowderInput(`${amount / 1_000_000}m`)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold tabular-nums transition ${
                        parsedPowderQty === amount
                          ? 'bg-teal-500/20 border-teal-500/50 text-teal-200'
                          : 'bg-sky-bg border-sky-border text-slate-300 hover:border-sky-border-strong hover:text-white'
                      }`}
                    >
                      {formatCompactNumber(amount, lang)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 text-sm text-rose-200 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3.5 py-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-[15px] font-medium text-slate-300 bg-sky-elevated hover:bg-sky-hover border border-sky-border"
            >
              {t.addGoal.cancel}
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                (tab === 'search' && !trimmed && !selectedSearchPetId) ||
                (tab === 'powder' && parsedPowderQty <= 0)
              }
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-[15px] font-semibold bg-teal-600 hover:bg-teal-500 disabled:opacity-45 text-accent-on transition"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {saving
                ? t.addGoal.loadingBtn
                : tab === 'search' && isUrl
                  ? t.addGoal.importBtn
                  : t.addGoal.addBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
