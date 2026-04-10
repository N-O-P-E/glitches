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

  const borderStyle = selected
    ? '1.5px solid rgba(91,108,247,0.5)'
    : hovered && !disabled
      ? '1.5px solid rgba(91,108,247,0.3)'
      : '1.5px dashed var(--nope-border-hover)';

  const boxShadow = selected
    ? '0 0 24px rgba(91,108,247,0.12), 0 0 48px rgba(91,108,247,0.06)'
    : hovered && !disabled
      ? '0 0 16px rgba(91,108,247,0.06)'
      : 'none';

  return (
    <button
      onClick={disabled ? undefined : onToggle}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex cursor-pointer flex-col items-center justify-center gap-[var(--nope-space-md)] overflow-hidden rounded-[var(--nope-radius-xl)] p-[var(--nope-space-lg)]"
      style={{
        background: 'var(--nope-bg)',
        border: borderStyle,
        boxShadow,
        cursor: disabled ? 'default' : 'pointer',
        transition: `border var(--nope-duration-slow) var(--nope-ease-out-quart), box-shadow var(--nope-duration-slow) var(--nope-ease-out-quart)`,
      }}>
      {/* Glow effect — visible on selected and hover */}
      {(selected || (hovered && !disabled)) && (
        <div
          className="absolute inset-0 rounded-[var(--nope-radius-xl)]"
          style={{
            background: 'radial-gradient(circle at 50% 30%, rgba(91,108,247,0.12) 0%, transparent 70%)',
          }}
        />
      )}

      {/* Checkmark circle */}
      {!comingSoon && (
        <div
          className="absolute right-[var(--nope-space-md)] top-[var(--nope-space-md)] z-[1] flex h-5 w-5 items-center justify-center rounded-full transition-all"
          style={
            selected
              ? { background: 'var(--nope-accent)', boxShadow: '0 0 10px rgba(91,108,247,0.5)' }
              : { border: '1.5px dashed var(--nope-border-hover)' }
          }>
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
