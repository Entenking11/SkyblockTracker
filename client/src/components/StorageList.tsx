import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ItemRarity } from '@skyblock-tracker/shared';
import { ItemIcon } from './ItemIcon';

export interface StorageListEntry {
  key: string;
  displayName: string;
  displayIconId: string;
  rarity: ItemRarity;
  formattedQty: string;
  tooltip?: string;
}

export interface StorageListGroup<T extends StorageListEntry> {
  id: string;
  label: string;
  entries: T[];
}

/**
 * Storage materials grouped by category: a heading per group, then a two-column list
 * with thin dividers. Shared by the own Storage tab and the Co-op tab.
 */
export function StorageList<T extends StorageListEntry>({
  groups,
  collapsed,
  onToggleGroup,
  isSelected,
  onSelect,
}: {
  groups: StorageListGroup<T>[];
  collapsed: ReadonlySet<string>;
  onToggleGroup: (id: string) => void;
  isSelected: (entry: T) => boolean;
  onSelect: (entry: T) => void;
}) {
  return (
    <div className="space-y-5">
      {groups.map((group) => {
        const isCollapsed = collapsed.has(group.id);
        return (
          <div key={group.id}>
            <button
              type="button"
              onClick={() => onToggleGroup(group.id)}
              aria-expanded={!isCollapsed}
              className="h-9 inline-flex items-center gap-2 px-1 text-sm font-semibold text-slate-300 hover:text-white transition-colors duration-150"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
              )}
              {group.label}
              <span className="text-xs font-medium text-slate-500 tabular-nums">{group.entries.length}</span>
            </button>
            {!isCollapsed && (
              <div className="panel p-1.5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 [&>*:last-child]:border-b-0 md:[&>*:nth-last-child(2):nth-child(odd)]:border-b-0">
                  {group.entries.map((entry) => {
                    const selected = isSelected(entry);
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        onClick={() => onSelect(entry)}
                        title={entry.tooltip}
                        aria-pressed={selected}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2 min-h-[48px] rounded-md border-b border-sky-border/70 text-left transition-colors duration-150 ${
                          selected ? 'bg-sky-selected' : 'hover:bg-sky-elevated'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <ItemIcon itemId={entry.displayIconId} name={entry.displayName} rarity={entry.rarity} size="sm" />
                          <span className="text-[14px] font-medium leading-snug break-words text-slate-100">
                            {entry.displayName}
                          </span>
                        </span>
                        <span className="text-[14px] font-semibold text-slate-100 tabular-nums shrink-0">
                          {entry.formattedQty}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
