import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  Flame,
  Keyboard,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Target,
  Users,
  X,
} from 'lucide-react';
import type { ItemDefinition, RecipeDefinition } from '@skyblock-tracker/shared';
import { useI18n } from '../../i18n/I18nContext';
import { RARITY_TEXT_CLASS } from '../../utils/rarity';
import type { DrawerSelection } from '../ItemDetailDrawer';
import { ItemIcon } from '../ItemIcon';
import type { MainNavTab } from '../TopNav';

interface CommandMenuModalProps {
  open: boolean;
  onClose: () => void;
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  coopMembersCount: number;
  isProfileLinked: boolean;
  onNavigateTab: (tab: MainNavTab) => void;
  onOpenItem: (sel: DrawerSelection) => void;
  onOpenAddGoal: () => void;
  onOpenAlerts: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onQuickSyncProfile: () => void;
}

interface CommandEntry {
  id: string;
  group: 'action' | 'item';
  label: string;
  shortcut?: string;
  icon?: typeof Target;
  item?: ItemDefinition;
  run: () => void;
}

export function CommandMenuModal({
  open,
  onClose,
  items,
  recipes,
  coopMembersCount,
  isProfileLinked,
  onNavigateTab,
  onOpenItem,
  onOpenAddGoal,
  onOpenAlerts,
  onOpenSettings,
  onOpenShortcuts,
  onQuickSyncProfile,
}: CommandMenuModalProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const recipesById = useMemo(() => new Map(recipes.map((r) => [r.itemId, r])), [recipes]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const q = query.trim().toLowerCase();

  const { actionEntries, itemEntries, allEntries } = useMemo(() => {
    const baseActions: CommandEntry[] = [
      {
        id: 'action:add-goal',
        group: 'action',
        label: t.commandMenu.addGoal,
        shortcut: 'N',
        icon: Plus,
        run: onOpenAddGoal,
      },
      {
        id: 'action:tab-goals',
        group: 'action',
        label: t.nav.goals,
        shortcut: '1',
        icon: Target,
        run: () => onNavigateTab('goals'),
      },
      {
        id: 'action:tab-forge',
        group: 'action',
        label: t.nav.forge,
        shortcut: '2',
        icon: Flame,
        run: () => onNavigateTab('forge'),
      },
      {
        id: 'action:tab-pool',
        group: 'action',
        label: t.nav.pool,
        shortcut: '3',
        icon: Archive,
        run: () => onNavigateTab('pool'),
      },
      ...(coopMembersCount > 0
        ? [
            {
              id: 'action:tab-coop',
              group: 'action' as const,
              label: t.nav.coop,
              shortcut: '4',
              icon: Users,
              run: () => onNavigateTab('coop'),
            },
          ]
        : []),
      ...(isProfileLinked
        ? [
            {
              id: 'action:sync-profile',
              group: 'action' as const,
              label: t.commandMenu.syncProfile,
              icon: RefreshCw,
              run: onQuickSyncProfile,
            },
          ]
        : []),
      {
        id: 'action:alerts',
        group: 'action',
        label: t.commandMenu.openAlerts,
        icon: Bell,
        run: onOpenAlerts,
      },
      {
        id: 'action:settings',
        group: 'action',
        label: t.commandMenu.openSettings,
        icon: Settings,
        run: onOpenSettings,
      },
      {
        id: 'action:shortcuts',
        group: 'action',
        label: t.commandMenu.openShortcuts,
        shortcut: '?',
        icon: Keyboard,
        run: onOpenShortcuts,
      },
    ];

    const filteredActions = q
      ? baseActions.filter((entry) => entry.label.toLowerCase().includes(q))
      : baseActions;

    const matchingItems = (
      q
        ? items
            .filter((it) => {
              const alias = it.id === 'pendant_of_divan' ? "divan's pendant" : '';
              return (
                it.name.toLowerCase().includes(q) ||
                it.id.toLowerCase().includes(q) ||
                alias.includes(q)
              );
            })
            .sort((a, b) => {
              const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
              const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
              if (aStarts !== bStarts) return aStarts - bStarts;
              return a.name.localeCompare(b.name);
            })
        : items
    ).slice(0, 12);

    const mappedItems: CommandEntry[] = matchingItems.map((it) => {
      const rec = recipesById.get(it.id);
      const targetKind: 'forge' | 'pool' =
        rec?.recipeType === 'forge' || it.category === 'forged' ? 'forge' : 'pool';
      return {
        id: `item:${it.id}`,
        group: 'item',
        label: it.name,
        item: it,
        run: () => onOpenItem({ kind: targetKind, itemId: it.id }),
      };
    });

    return {
      actionEntries: filteredActions,
      itemEntries: mappedItems,
      allEntries: [...filteredActions, ...mappedItems],
    };
  }, [
    q,
    items,
    recipesById,
    coopMembersCount,
    isProfileLinked,
    t,
    onOpenAddGoal,
    onNavigateTab,
    onQuickSyncProfile,
    onOpenAlerts,
    onOpenSettings,
    onOpenShortcuts,
    onOpenItem,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (allEntries.length > 0 ? (prev + 1) % allEntries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          allEntries.length > 0 ? (prev - 1 + allEntries.length) % allEntries.length : 0
        );
      } else if (e.key === 'Enter') {
        const selected = allEntries[activeIndex];
        if (selected) {
          e.preventDefault();
          onClose();
          selected.run();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, allEntries, activeIndex, onClose]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>('[data-cmd-active="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, allEntries.length]);

  if (!open) return null;

  const isElectron = Boolean(window.skyblockDesktop?.isElectron);

  const renderEntry = (entry: CommandEntry, index: number) => {
    const isActive = index === activeIndex;
    const Icon = entry.icon;
    return (
      <button
        key={entry.id}
        type="button"
        data-cmd-active={isActive ? 'true' : undefined}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => {
          onClose();
          entry.run();
        }}
        className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
          isActive ? 'bg-sky-selected text-white' : 'text-slate-200 hover:bg-sky-elevated'
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          {entry.item ? (
            <ItemIcon
              itemId={entry.item.id}
              name={entry.item.name}
              rarity={entry.item.rarity}
              size="sm"
            />
          ) : (
            Icon && (
              <span className="w-7 h-7 rounded-md bg-sky-elevated border border-sky-border flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-teal-400" />
              </span>
            )
          )}
          <span
            className={`text-sm font-medium truncate ${
              entry.item ? RARITY_TEXT_CLASS[entry.item.rarity] : ''
            }`}
          >
            {entry.label}
          </span>
        </span>
        {entry.shortcut && (
          <kbd className="px-2 py-0.5 rounded-md bg-sky-bg border border-sky-border text-[11px] font-semibold text-slate-300 tabular-nums shrink-0">
            {entry.shortcut}
          </kbd>
        )}
      </button>
    );
  };

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${isElectron ? 'top-[56px]' : 'top-0'} z-50 flex items-start justify-center bg-black/65 backdrop-blur-sm p-4 pt-16 sm:pt-24 electron-no-drag`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.commandMenu.title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl bg-sky-surface border border-sky-border-strong shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-sky-border">
          <Search className="w-4 h-4 text-teal-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.commandMenu.placeholder}
            aria-label={t.commandMenu.title}
            className="flex-1 bg-transparent text-sm sm:text-[15px] text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t.confirm.closeAria}
            className="p-2 -mr-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={listRef} className="max-h-[400px] overflow-y-auto p-3 space-y-4">
          {allEntries.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">{t.commandMenu.empty}</div>
          ) : (
            <>
              {actionEntries.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {t.commandMenu.actionsHeading}
                  </div>
                  {actionEntries.map((entry, idx) => renderEntry(entry, idx))}
                </div>
              )}

              {itemEntries.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {t.commandMenu.itemsHeading}
                  </div>
                  {itemEntries.map((entry, idx) => renderEntry(entry, actionEntries.length + idx))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
