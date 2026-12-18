import { useState } from 'react';
import { Bell, CheckCircle2, ChevronDown, ChevronRight, Focus, Plus, RotateCcw, Target, Trash2 } from 'lucide-react';
import {
  formatCompactNumber,
  formatPetRarityLabel,
  getPetDefinition,
  isPowderItemId,
  type GoalItem,
  type ItemDefinition,
  type RecipeDefinition,
} from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';
import { ItemIcon } from './ItemIcon';

interface GoalsBarProps {
  goals: GoalItem[];
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  focusedGoalId: string | null;
  activeAlertsCount?: number;
  onToggleFocus: (goalId: string | null) => void;
  onOpenAddGoal: () => void;
  onOpenMaterialAlerts?: () => void;
  onOpenItemDrawer: (itemId: string, tierId?: string | null) => void;
  onUpdateGoal: (
    id: string,
    patch: Partial<Pick<GoalItem, 'quantity' | 'upgradeOnly' | 'active' | 'completed'>>
  ) => Promise<void>;
  onDeleteGoal: (goal: GoalItem) => Promise<void>;
  onOpenCompleteModal: (goalId: string) => void;
}

export function GoalsBar({
  goals,
  items,
  recipes,
  focusedGoalId,
  activeAlertsCount = 0,
  onToggleFocus,
  onOpenAddGoal,
  onOpenMaterialAlerts,
  onOpenItemDrawer,
  onUpdateGoal,
  onDeleteGoal,
  onOpenCompleteModal,
}: GoalsBarProps) {
  const { lang, t } = useI18n();
  const [archiveOpen, setArchiveOpen] = useState(false);

  const itemsById = new Map(items.map((i) => [i.id, i]));
  const recipesById = new Map(recipes.map((r) => [r.itemId, r]));

  const openGoals = goals.filter((g) => !g.completed);
  const archivedGoals = goals.filter((g) => g.completed);
  const focusedGoal = focusedGoalId ? openGoals.find((g) => g.id === focusedGoalId) : null;

  return (
    <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-semibold text-slate-100">{t.goals.heading}</h2>

            {focusedGoal && (
              <div className="inline-flex items-center gap-2 pl-3 pr-1 h-8 rounded-lg bg-teal-500/15 text-sm font-medium text-teal-200">
                <Focus className="w-4 h-4" aria-hidden="true" />
                <span>{t.goals.focusLabel(itemsById.get(focusedGoal.itemId)?.name ?? focusedGoal.itemId)}</span>
                <button
                  type="button"
                  onClick={() => onToggleFocus(null)}
                  className="h-7 px-2 rounded-md font-semibold text-teal-300 hover:bg-teal-500/15 hover:text-white transition-colors"
                >
                  {t.goals.allButton}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenMaterialAlerts && (
              <button
                type="button"
                onClick={onOpenMaterialAlerts}
                title={t.alerts.buttonTitle}
                className="btn-ghost"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                <span>{t.alerts.buttonLabel}</span>
                {activeAlertsCount > 0 && (
                  <span className="px-1.5 rounded-md text-xs font-semibold bg-amber-500/20 text-amber-300 tabular-nums">
                    {activeAlertsCount}
                  </span>
                )}
              </button>
            )}

            <button type="button" onClick={onOpenAddGoal} className="btn-primary">
              <Plus className="w-4 h-4" aria-hidden="true" />
              {t.goals.addGoalButton}
            </button>
          </div>
        </div>

        {openGoals.length === 0 ? (
          <div className="panel px-6 py-10 flex flex-col items-center justify-center text-center gap-4">
            <Target className="w-6 h-6 text-teal-400" aria-hidden="true" />
            <p className="text-base text-slate-300 max-w-sm">{t.goals.emptyText}</p>
            <button type="button" onClick={onOpenAddGoal} className="btn-primary">
              <Plus className="w-4 h-4" aria-hidden="true" />
              {t.goals.addGoalButton}
            </button>
          </div>
        ) : (
          <div className="panel p-1.5 space-y-0.5">
            {openGoals.map((goal) => {
              const item = itemsById.get(goal.itemId);
              const recipe = recipesById.get(goal.itemId);
              const petDef = getPetDefinition(goal.itemId);
              const goalRarity = (petDef && goal.targetRarity) ? goal.targetRarity : (item?.rarity ?? 'common');
              const name =
                petDef && goal.targetRarity
                  ? `${formatPetRarityLabel(goal.targetRarity)} ${item?.name ?? goal.itemId}`
                  : (item?.name ?? goal.itemId);
              const isActive = goal.active !== false;
              const isFocused = focusedGoalId === goal.id;
              const isPowder = isPowderItemId(goal.itemId);
              const stepSize = isPowder ? (goal.quantity >= 1_000_000 ? 500_000 : 100_000) : 1;
              const minQty = isPowder ? 100_000 : 1;
              const qtyLabel = isPowder ? formatCompactNumber(goal.quantity, lang) : `${goal.quantity}×`;
              const qtyTitle = isPowder
                ? goal.quantity.toLocaleString(lang === 'en' ? 'en-US' : 'de-DE')
                : undefined;

              return (
                <div
                  key={goal.id}
                  className={`group relative px-3 py-2.5 rounded-lg flex flex-wrap items-center gap-x-3 gap-y-2 transition-colors duration-150 ${
                    isFocused ? 'bg-sky-selected' : 'hover:bg-sky-elevated'
                  } ${isActive ? '' : 'opacity-60 hover:opacity-90'}`}
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isActive}
                    aria-label={isActive ? t.goals.activePauseTitle : t.goals.pausedActivateTitle}
                    onClick={() => void onUpdateGoal(goal.id, { active: !isActive })}
                    title={isActive ? t.goals.activePauseTitle : t.goals.pausedActivateTitle}
                    className="relative inline-flex h-9 w-9 -mx-1 shrink-0 items-center justify-center rounded-lg"
                  >
                    <span
                      className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors duration-150 ${
                        isActive ? 'bg-teal-500' : 'bg-sky-border-strong'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 rounded-full bg-sky-surface transition-transform duration-150 ease-enter ${
                          isActive ? 'translate-x-[14px]' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenItemDrawer(goal.itemId, goal.targetRarity ?? null)}
                    title={t.goals.openDrawerTitle}
                    className="flex items-center gap-3 text-left min-w-[180px] flex-1"
                  >
                    <ItemIcon itemId={goal.itemId} name={name} rarity={goalRarity} size="lg" />
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold leading-snug text-slate-100 break-words">
                        {name}
                      </span>
                      <span className="block text-xs text-slate-400">
                        {!isActive
                          ? t.goals.pausedBadge
                          : petDef && goal.katFromRarity && goal.targetRarity
                            ? t.goals.katBadge(
                                formatPetRarityLabel(goal.katFromRarity),
                                formatPetRarityLabel(goal.targetRarity)
                              )
                            : recipe?.upgradesFrom
                              ? goal.upgradeOnly
                                ? t.goals.upgradeLabel
                                : t.goals.fullLabel
                              : null}
                      </span>
                    </span>
                  </button>

                  <div className="flex items-center gap-1 ml-auto shrink-0">
                    {/* Secondary actions stay out of the way until the row is hovered or focused. */}
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150">
                      {recipe?.upgradesFrom && (
                        <button
                          type="button"
                          onClick={() => void onUpdateGoal(goal.id, { upgradeOnly: !goal.upgradeOnly })}
                          className="btn-ghost text-xs"
                        >
                          {goal.upgradeOnly ? t.goals.fullLabel : t.goals.upgradeLabel}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleFocus(isFocused ? null : goal.id)}
                        title={isFocused ? t.goals.focusEndTitle : t.goals.focusOnlyTitle}
                        aria-label={isFocused ? t.goals.focusEndTitle : t.goals.focusOnlyTitle}
                        aria-pressed={isFocused}
                        className={`btn-icon ${isFocused ? 'text-teal-300' : ''}`}
                      >
                        <Focus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteGoal(goal)}
                        title={t.goals.removeGoalTitle}
                        aria-label={t.goals.removeGoalTitle}
                        className="btn-icon hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="h-9 inline-flex items-center rounded-lg bg-sky-elevated group-hover:bg-sky-hover transition-colors duration-150">
                      <button
                        type="button"
                        aria-label="-"
                        onClick={() => void onUpdateGoal(goal.id, { quantity: Math.max(minQty, goal.quantity - stepSize) })}
                        className="h-9 w-8 inline-flex items-center justify-center rounded-l-lg text-slate-400 hover:text-white"
                      >
                        −
                      </button>
                      <span title={qtyTitle} className="min-w-[2.5rem] text-center text-sm font-semibold text-slate-100 tabular-nums">
                        {qtyLabel}
                      </span>
                      <button
                        type="button"
                        aria-label="+"
                        onClick={() => void onUpdateGoal(goal.id, { quantity: goal.quantity + stepSize })}
                        className="h-9 w-8 inline-flex items-center justify-center rounded-r-lg text-slate-400 hover:text-white"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenCompleteModal(goal.id)}
                      title={t.goals.completeButton}
                      className="btn-ghost text-teal-300 hover:text-teal-200"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">{t.goals.completeButton}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Collapsible Archive */}
        {archivedGoals.length > 0 && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setArchiveOpen((v) => !v)}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-slate-200 transition-colors"
            >
              {archiveOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              {t.goals.archiveLabel(archivedGoals.length)}
            </button>

            {archiveOpen && (
              <div className="mt-2 panel p-1.5">
                {archivedGoals.map((goal) => {
                  const item = itemsById.get(goal.itemId);
                  return (
                    <div key={goal.id} className="flex items-center justify-between px-3 py-1.5 rounded-lg text-sm text-slate-400 hover:bg-sky-elevated">
                      <span className="line-through">
                        {goal.quantity}× {item?.name ?? goal.itemId}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onUpdateGoal(goal.id, { completed: false })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-teal-300 hover:bg-sky-elevated transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" /> {t.goals.reactivate}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteGoal(goal)}
                          title={t.goals.removeGoalTitle}
                          aria-label={t.goals.removeGoalTitle}
                          className="p-2 -mr-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
  );
}
