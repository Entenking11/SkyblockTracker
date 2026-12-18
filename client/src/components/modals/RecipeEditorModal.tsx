import { useEffect, useState } from 'react';
import { Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { ItemDefinition, RecipeDefinition, RecipeType } from '@skyblock-tracker/shared';
import { api } from '../../api/client';
import { useI18n } from '../../i18n/I18nContext';

interface RecipeEditorModalProps {
  itemId: string | null;
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function RecipeEditorModal({ itemId, items, recipes, onClose, onSaved }: RecipeEditorModalProps) {
  const { t } = useI18n();
  const item = items.find((i) => i.id === itemId);
  const existing = recipes.find((r) => r.itemId === itemId);

  const [recipeType, setRecipeType] = useState<RecipeType>('forge');
  const [forgeMinutes, setForgeMinutes] = useState(0);
  const [ingredients, setIngredients] = useState<Array<{ itemId: string; qty: number }>>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!itemId) return;
    setRecipeType(existing?.recipeType ?? 'forge');
    setForgeMinutes(Math.round((existing?.forgeTimeSec ?? 0) / 60));
    setIngredients(existing?.ingredients.map((i) => ({ ...i })) ?? []);
  }, [itemId, existing]);

  useEffect(() => {
    if (!itemId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [itemId, onClose]);

  if (!itemId || !item) return null;

  const sortedItems = [...items].sort((a, b) => a.name.localeCompare(b.name));

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateRecipe(itemId, {
        recipeType,
        forgeTimeSec: recipeType === 'forge' ? Math.max(0, Math.round(forgeMinutes * 60)) : 0,
        ingredients: ingredients.filter((i) => i.itemId && i.qty > 0),
      });
      await onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleResetOverride = async () => {
    setSaving(true);
    try {
      await api.resetRecipeOverride(itemId);
      await onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const isElectron = Boolean(window.skyblockDesktop?.isElectron);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${isElectron ? 'top-[56px]' : 'top-0'} z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 electron-no-drag`}
    >
      <div className="w-full max-w-xl max-h-full flex flex-col rounded-xl border border-sky-border bg-sky-surface shadow-2xl overflow-hidden electron-no-drag">
        <div className="flex items-center justify-between px-5 py-4 border-b border-sky-border shrink-0 electron-no-drag">
          <div className="flex items-center gap-2.5">
            <Pencil className="w-4 h-4 text-teal-400" />
            <h3 className="text-base font-semibold text-slate-100">{t.recipeEditor.title(item.name)}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.confirm.closeAria}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-md hover:bg-white/5 electron-no-drag"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">{t.recipeEditor.typeLabel}</label>
              <select
                value={recipeType}
                onChange={(e) => setRecipeType(e.target.value as RecipeType)}
                className="w-full px-3 py-2 rounded-lg bg-sky-bg border border-sky-border text-sm text-slate-100"
              >
                <option value="forge">{t.recipeEditor.types.forge}</option>
                <option value="craft">{t.recipeEditor.types.craft}</option>
                <option value="none">{t.recipeEditor.types.none}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">{t.recipeEditor.baseForgeMinutes}</label>
              <input
                type="number"
                min={0}
                disabled={recipeType !== 'forge'}
                value={forgeMinutes}
                onChange={(e) => setForgeMinutes(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-lg bg-sky-bg border border-sky-border text-sm text-slate-100 tabular-nums disabled:opacity-40"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-400">{t.recipeEditor.ingredientsLabel}</span>
              <button
                type="button"
                onClick={() =>
                  setIngredients((prev) => [...prev, { itemId: sortedItems[0]?.id ?? 'mithril', qty: 1 }])
                }
                className="inline-flex items-center gap-1 text-xs text-teal-400 hover:text-teal-300"
              >
                <Plus className="w-3.5 h-3.5" /> {t.recipeEditor.addIngredient}
              </button>
            </div>

            <div className="space-y-2">
              {ingredients.length === 0 && (
                <div className="text-xs text-slate-500 p-3 rounded-lg bg-sky-bg border border-sky-border">
                  {t.recipeEditor.noIngredients}
                </div>
              )}
              {ingredients.map((ing, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={ing.itemId}
                    onChange={(e) => {
                      const next = [...ingredients];
                      next[idx] = { ...next[idx], itemId: e.target.value };
                      setIngredients(next);
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-sky-bg border border-sky-border text-xs text-slate-100"
                  >
                    {sortedItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={ing.qty}
                    onChange={(e) => {
                      const next = [...ingredients];
                      next[idx] = { ...next[idx], qty: Math.max(1, Number(e.target.value) || 1) };
                      setIngredients(next);
                    }}
                    className="w-24 px-2.5 py-1.5 rounded-lg bg-sky-bg border border-sky-border text-xs text-slate-100 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-400"
                    aria-label={t.recipeEditor.removeIngredientAria}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            {t.recipeEditor.manualHint}
          </p>
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 bg-sky-bg border-t border-sky-border">
          <div>
            {existing?.isManualOverride && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleResetOverride()}
                className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300"
              >
                <RotateCcw className="w-3.5 h-3.5" /> {t.recipeEditor.resetOverride}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-sm font-medium text-slate-300 bg-sky-elevated hover:bg-sky-hover border border-sky-border-strong"
            >
              {t.recipeEditor.cancel}
            </button>
            <button
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-4 py-1.5 rounded-lg text-sm font-semibold text-accent-on bg-accent hover:bg-accent-hover disabled:opacity-50"
            >
              {saving ? t.recipeEditor.saving : t.recipeEditor.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
