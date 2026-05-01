import { useState } from 'react';
import type { ReactNode } from 'react';

interface PlatformCardProps {
  name: string;
  icon: ReactNode;
  selected: boolean;
  onToggle: () => void;
  disabled?: boolean;
  comingSoon?: boolean;
}

export default function PlatformCard({ name, icon, selected, onToggle, disabled, comingSoon }: PlatformCardProps) {
  const [hovered, setHovered] = useState(false);

  const borderColor = selected
    ? 'var(--nope-accent-50)'
    : hovered && !disabled
      ? 'var(--nope-accent-25)'
      : 'var(--nope-accent-15)';

  const boxShadow = selected ? 'var(--nope-card-active-glow)' : 'none';

  // Mutual-exclusion fade: when the user picks Annotation-only the trackers
  // get `disabled` (and vice versa). Dropping opacity + saturation makes the
  // disabled set visually recede so the active choice stands out. `selected`
  // stays fully opaque even if `disabled` sneaks through — we never want a
  // live selection to look inert.
  const mutedByExclusion = disabled && !selected && !comingSoon;

  return (
    <button
      onClick={disabled ? undefined : onToggle}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex cursor-pointer flex-col items-center justify-center gap-[var(--nope-space-md)] overflow-hidden rounded-[var(--nope-radius-xl)]"
      style={{
        background: 'var(--nope-bg)',
        border: `1px solid ${borderColor}`,
        boxShadow,
        padding: 'var(--nope-space-2xl) var(--nope-space-lg)',
        cursor: disabled ? 'default' : 'pointer',
        opacity: mutedByExclusion ? 0.4 : 1,
        filter: mutedByExclusion ? 'saturate(0.6)' : 'none',
        transition:
          'border-color var(--nope-duration-normal) var(--nope-ease-out-cubic), box-shadow var(--nope-duration-slow) var(--nope-ease-out-cubic), opacity var(--nope-duration-normal) var(--nope-ease-out-cubic), filter var(--nope-duration-normal) var(--nope-ease-out-cubic)',
      }}>
      {/* Glow effect — visible on selected and hover. Positioned just under
          the checkbox in the top-right so the glow ties visually to the
          selection indicator instead of the icon. */}
      {(selected || (hovered && !disabled)) && (
        <div
          className="absolute inset-0 rounded-[var(--nope-radius-xl)]"
          style={{
            background: 'radial-gradient(circle at 85% 25%, var(--nope-accent-15) 0%, transparent 60%)',
          }}
        />
      )}

      {/* Checkmark circle */}
      {!comingSoon && (
        <div
          className="absolute z-[1] flex h-5 w-5 items-center justify-center rounded-full"
          style={{
            right: 'var(--nope-card-checkbox-inset)',
            top: 'var(--nope-card-checkbox-inset)',
            background: selected ? 'var(--nope-accent)' : 'transparent',
            border: selected ? 'none' : `1px solid ${borderColor}`,
            boxShadow: selected ? '0 0 10px var(--nope-accent-50)' : 'none',
            transition: 'all var(--nope-duration-normal) var(--nope-ease-out-cubic)',
          }}>
          {selected && (
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
              <path d="M4.75 12.75L10 18.25L19.25 5.75" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          )}
        </div>
      )}

      <div className={`relative z-[1] ${comingSoon ? 'opacity-60 blur-[1.5px]' : ''}`}>{icon}</div>
      <span
        className={`relative z-[1] text-sm font-medium ${comingSoon ? 'text-text-tertiary opacity-60 blur-[1.5px]' : 'text-text-primary'}`}>
        {name}
      </span>
    </button>
  );
}
