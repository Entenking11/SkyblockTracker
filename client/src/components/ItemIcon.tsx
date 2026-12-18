import type { ItemRarity } from '@skyblock-tracker/shared';
import { RARITY_BORDER_CLASS } from '../utils/rarity';

interface ItemIconProps {
  itemId: string;
  name: string;
  rarity?: ItemRarity;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES = {
  sm: 'w-7 h-7',
  md: 'w-9 h-9',
  lg: 'w-10 h-10',
  xl: 'w-12 h-12',
};

export function ItemIcon({ itemId, name, rarity = 'common', size = 'md' }: ItemIconProps) {
  return (
    <div
      className={`shrink-0 rounded-lg bg-sky-bg border ${RARITY_BORDER_CLASS[rarity]} flex items-center justify-center overflow-hidden ${SIZE_CLASSES[size]}`}
    >
      <img
        src={`/api/icons/${encodeURIComponent(itemId)}`}
        alt={name}
        loading="lazy"
        className="w-4/5 h-4/5 object-contain pixelated"
      />
    </div>
  );
}
