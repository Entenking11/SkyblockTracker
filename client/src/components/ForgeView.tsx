import { useMemo, useState } from 'react';
import { CheckCheck, Flame, Play, RefreshCw, RotateCcw } from 'lucide-react';
import type {
  ActiveForgeSlot,
  ForgeRecommendation,
  ItemDefinition,
  MayorStatus,
} from '@skyblock-tracker/shared';
import { useNow } from '../hooks/useNow';
import { useI18n } from '../i18n/I18nContext';
import { EmptyState } from './EmptyState';
import { ForgeSlotCard } from './ForgeSlotCard';
import type { DrawerSelection } from './ItemDetailDrawer';
import { ItemIcon } from './ItemIcon';
import { ConfirmDialog } from './modals/ConfirmDialog';

interface ForgeViewProps {
  slots: ActiveForgeSlot[];
  unlockedSlots: number;
  moltenForgeActive: boolean;
  moltenForgeManualOverride?: boolean | null;
  mayorStatus?: MayorStatus;
  isProfileLinked?: boolean;
  items: ItemDefinition[];
  recommendations: ForgeRecommendation[];
  selectedItem: DrawerSelection | null;
  onSelectItem: (sel: DrawerSelection) => void;
  onStartForge: (itemId: string) => Promise<void>;
  onClaimSlot: (slotId: string) => Promise<void>;
  onClaimAllReady: () => Promise<void>;
  onCancelSlot: (slotId: string, refund: boolean) => Promise<void>;
  onToggleMoltenForge: (active: boolean) => Promise<void>;
  onResetMoltenForgeAuto?: () => Promise<void>;
  onSyncNow?: () => void;
}

export function ForgeView({
  slots,
  unlockedSlots,
  moltenForgeActive,
  moltenForgeManualOverride = null,
  mayorStatus,
  isProfileLinked = false,
  items,
  recommendations,
  selectedItem,
  onSelectItem,
  onStartForge,
  onClaimSlot,
  onClaimAllReady,
  onCancelSlot,
  onToggleMoltenForge,
  onResetMoltenForgeAuto,
  onSyncNow,
}: ForgeViewProps) {
  const { t, formatDur } = useI18n();
  const nowMs = useNow(1000);
  const [cancelTarget, setCancelTarget] = useState<ActiveForgeSlot | null>(null);
  const [earlyClaimTarget, setEarlyClaimTarget] = useState<ActiveForgeSlot | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const slotNumbers = useMemo(() => Array.from({ length: unlockedSlots }, (_, i) => i + 1), [unlockedSlots]);
  const slotsByNumber = useMemo(() => new Map(slots.map((s) => [s.slotNumber, s])), [slots]);
  const readyCount = slots.filter((s) => s.endsAt <= nowMs).length;
  const hasFreeSlot = slots.length < unlockedSlots;

  const handleStart = async (itemId: string) => {
    setStartingId(itemId);
    try {
      await onStartForge(itemId);
    } finally {
      setStartingId(null);
    }
  };

  const hasElectionInfo = Boolean(mayorStatus && mayorStatus.checkedAt !== null);
  const isManualOverride =
    hasElectionInfo &&
    moltenForgeManualOverride !== null &&
    moltenForgeManualOverride !== undefined;

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <div className="xl:col-span-7 min-w-0">
          {/* 1. Live forge slots */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-semibold text-slate-100">
                {t.forge.slotsHeading(slots.length, unlockedSlots)}
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onToggleMoltenForge(!moltenForgeActive)}
                    aria-pressed={moltenForgeActive}
                    className={`inline-flex items-center gap-2 h-9 px-3 rounded-lg text-sm font-medium transition-colors duration-150 ${
                      moltenForgeActive
                        ? 'bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        : 'text-slate-400 hover:text-white hover:bg-sky-hover'
                    }`}
                  >
                    <Flame className="w-4 h-4" />
                    <span>{t.forge.coleButton(moltenForgeActive)}</span>
                    {hasElectionInfo && (
                      <span
                        className="text-xs font-normal opacity-80"
                      >
                        {isManualOverride
                          ? t.forge.coleManualBadge
                          : t.forge.coleAutoBadge(mayorStatus?.mayorName ?? null)}
                      </span>
                    )}
                  </button>

                  {isManualOverride && onResetMoltenForgeAuto && (
                    <button
                      type="button"
                      onClick={() => void onResetMoltenForgeAuto()}
                      title={t.forge.coleResetAutoTitle}
                      aria-label={t.forge.coleResetAutoTitle}
                      className="btn-icon"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {!isProfileLinked && readyCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void onClaimAllReady()}
                    className="btn-primary"
                  >
                    <CheckCheck className="w-4 h-4" />
                    {t.forge.claimAllButton(readyCount)}
                  </button>
                )}
              </div>
            </div>

            {slots.length === 0 ? (
              <EmptyState
                art="forge"
                title={t.empty.forgeTitle}
                text={isProfileLinked ? t.empty.forgeLinkedText : t.empty.forgeManualText}
                action={
                  isProfileLinked && onSyncNow ? (
                    <button type="button" onClick={onSyncNow} className="btn-subtle">
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      {t.empty.refreshButton}
                    </button>
                  ) : undefined
                }
              />
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-2 min-[1850px]:grid-cols-3 gap-2">
              {slotNumbers.map((slotNum) => {
                const active = slotsByNumber.get(slotNum);

                if (!active) {
                  return (
                    <div
                      key={slotNum}
                      className="rounded-xl bg-sky-surface/50 px-4 py-3 flex items-center justify-between text-sm"
                    >
                      <span className="font-medium text-slate-400">{t.forge.slotLabel(slotNum)}</span>
                      <span className="text-slate-500">{t.forge.slotFree}</span>
                    </div>
                  );
                }

                return (
                  <ForgeSlotCard
                    key={slotNum}
                    slot={active}
                    item={itemsById.get(active.itemId)}
                    readOnly={isProfileLinked}
                    selected={
                      selectedItem?.kind === 'forge' &&
                      selectedItem.itemId === active.itemId &&
                      !selectedItem.coopMemberUuid
                    }
                    onSelect={(s) => onSelectItem({ kind: 'forge', itemId: s.itemId, activeSlotId: s.id })}
                    onClaim={(s) => void onClaimSlot(s.id)}
                    onEarlyClaim={(s) => setEarlyClaimTarget(s)}
                    onCancel={(s) => setCancelTarget(s)}
                  />
                );
              })}
            </div>
            )}
          </section>
        </div>

        {/* 2. What can be started right now */}
        <div className="xl:col-span-5 min-w-0">
          <section className="space-y-4">
            <h2 className="text-2xl font-semibold text-slate-100">{t.forge.whatToForgeHeading}</h2>

            {recommendations.length === 0 ? (
              <div className="panel px-6 py-6 text-base text-slate-300">
                {t.forge.noReadyForgeParts}
              </div>
            ) : (
              <div className="panel p-1.5 space-y-0.5">
                {recommendations.slice(0, 6).map((rec, idx) => (
                  <div
                    key={rec.itemId}
                    className="px-3 py-2 rounded-lg flex flex-wrap items-center justify-between gap-4 hover:bg-sky-elevated transition-colors duration-150"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectItem({ kind: 'forge', itemId: rec.itemId })}
                      className="flex items-center gap-3 text-left min-w-0 flex-1"
                    >
                      <ItemIcon itemId={rec.itemId} name={rec.name} rarity={rec.rarity} size="lg" />
                      <div className="min-w-0">
                        <div className="text-[15px] font-medium leading-snug break-words text-slate-100">
                          {rec.name}
                        </div>
                        <div className="text-sm text-slate-400">
                          {t.forge.readyToForgeLine(rec.canForgeNowCount, formatDur(rec.effectiveDurationSec))}
                        </div>
                      </div>
                    </button>

                    {!isProfileLinked && (
                      <button
                        type="button"
                        disabled={!hasFreeSlot || startingId === rec.itemId}
                        onClick={() => void handleStart(rec.itemId)}
                        title={!hasFreeSlot ? t.forge.allSlotsBusyTitle : t.forge.startInForgeTitle}
                        className={`${idx === 0 ? 'btn-primary' : 'btn-subtle'} shrink-0`}
                      >
                        <Play className="w-4 h-4" />
                        {t.forge.startButton}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={t.forge.confirmCancelTitle}
        description={t.forge.confirmCancelDesc(
          itemsById.get(cancelTarget?.itemId ?? '')?.name ?? cancelTarget?.itemId ?? '',
          cancelTarget?.slotNumber ?? ''
        )}
        confirmLabel={t.forge.confirmCancelBtn}
        onCancel={() => setCancelTarget(null)}
        onConfirm={async () => {
          if (!cancelTarget) return;
          await onCancelSlot(cancelTarget.id, true);
          setCancelTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(earlyClaimTarget)}
        title={t.forge.confirmEarlyTitle}
        description={t.forge.confirmEarlyDesc(
          itemsById.get(earlyClaimTarget?.itemId ?? '')?.name ?? earlyClaimTarget?.itemId ?? ''
        )}
        confirmLabel={t.forge.confirmEarlyBtn}
        danger={false}
        onCancel={() => setEarlyClaimTarget(null)}
        onConfirm={async () => {
          if (!earlyClaimTarget) return;
          await onClaimSlot(earlyClaimTarget.id);
          setEarlyClaimTarget(null);
        }}
      />
    </>
  );
}
