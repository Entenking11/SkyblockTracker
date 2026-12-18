import type { ReactNode } from 'react';

export type EmptyArt = 'goals' | 'forge' | 'storage' | 'locked' | 'coop' | 'done';

/**
 * Small line drawings. Outlines use the muted text color and one detail uses the accent,
 * so they follow every style and accent color without extra CSS.
 */
function Art({ kind }: { kind: EmptyArt }) {
  const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
      <g className="text-slate-500" {...line}>
        {kind === 'goals' && (
          <>
            <circle cx="30" cy="38" r="18" />
            <circle cx="30" cy="38" r="10" />
            <path d="M30 38V8" />
          </>
        )}
        {kind === 'forge' && (
          <path d="M10 28h34c3 0 5-2 6-4h6c-1 8-6 12-14 12v6h-4v4h10v6H16v-6h10v-4h-4c-7 0-12-6-12-14z" />
        )}
        {(kind === 'storage' || kind === 'locked') && (
          <>
            <path d="M10 30v-6c0-6 4-10 10-10h24c6 0 10 4 10 10v6" />
            <rect x="10" y="30" width="44" height="22" rx="3" />
            <path d="M10 30h44" />
          </>
        )}
        {kind === 'coop' && (
          <>
            <circle cx="24" cy="22" r="7" />
            <path d="M10 50c0-9 6-15 14-15s14 6 14 15" />
          </>
        )}
        {kind === 'done' && (
          <>
            <path d="M20 12h24l10 12-22 30L10 24z" />
            <path d="M10 24h44M26 12l-4 12 10 30 10-30-4-12" />
          </>
        )}
      </g>
      <g className="text-teal-400" {...line}>
        {kind === 'goals' && (
          <>
            <path d="M30 8l16 5-16 5z" fill="currentColor" fillOpacity="0.25" />
            <circle cx="30" cy="38" r="2.5" fill="currentColor" />
          </>
        )}
        {kind === 'forge' && (
          <path
            d="M30 6c5 4 7 8 4 13-1-3-2-4-4-5-1 3-4 3-3 6-4-4-3-9 3-14z"
            transform="translate(-9 -6) scale(1.3)"
            fill="currentColor"
            fillOpacity="0.25"
          />
        )}
        {kind === 'storage' && <rect x="28" y="26" width="8" height="9" rx="1.5" fill="currentColor" fillOpacity="0.25" />}
        {kind === 'locked' && (
          <>
            <rect x="38" y="38" width="18" height="15" rx="2.5" fill="rgb(var(--c-surface-surface))" />
            <rect x="38" y="38" width="18" height="15" rx="2.5" fill="currentColor" fillOpacity="0.2" />
            <path d="M42 38v-4a5 5 0 0110 0v4" />
          </>
        )}
        {kind === 'coop' && (
          <>
            <circle cx="42" cy="24" r="6" fill="currentColor" fillOpacity="0.2" />
            <path d="M34 50c0-8 3-13 8-13s10 5 10 13" />
          </>
        )}
        {kind === 'done' && <path d="M24 30l6 6 11-12" strokeWidth="2.5" />}
      </g>
    </svg>
  );
}

interface EmptyStateProps {
  art: EmptyArt;
  title?: string;
  text?: ReactNode;
  /** One clear next step. */
  action?: ReactNode;
  /** 'quiet' drops the panel background, for filling spare room under real content. */
  variant?: 'panel' | 'quiet';
  className?: string;
}

export function EmptyState({ art, title, text, action, variant = 'panel', className = '' }: EmptyStateProps) {
  const shell =
    variant === 'panel'
      ? 'panel px-6 py-9'
      : 'rounded-xl border border-dashed border-sky-border px-5 py-6';
  return (
    <div className={`${shell} flex flex-col items-center justify-center text-center gap-3 ${className}`}>
      <div className={variant === 'panel' ? 'w-14 h-14' : 'w-10 h-10'}>
        <Art kind={art} />
      </div>
      {title && <p className="text-base font-semibold text-slate-100">{title}</p>}
      {text && <div className="text-sm text-slate-400 max-w-sm leading-relaxed">{text}</div>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
