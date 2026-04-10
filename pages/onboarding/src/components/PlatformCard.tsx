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
  return (
    <button
      onClick={disabled ? undefined : onToggle}
      disabled={disabled}
      className={`bg-bg relative flex cursor-pointer flex-col items-center justify-center gap-[var(--nope-space-md)] overflow-hidden rounded-[var(--nope-radius-xl)] p-[var(--nope-space-lg)] transition-all duration-200 ${
        selected
          ? 'border-accent/50 border border-solid shadow-[0_0_20px_rgba(91,108,247,0.15),0_0_40px_rgba(91,108,247,0.08)]'
          : 'border-border-hover border border-dashed'
      } ${disabled ? 'cursor-default' : 'hover:border-border-hover'} `}>
      {selected && (
        <div className="absolute inset-0 rounded-[var(--nope-radius-xl)] bg-[radial-gradient(circle_at_50%_30%,rgba(91,108,247,0.12),transparent_70%)]" />
      )}
      {!comingSoon && (
        <div
          className={`absolute right-[var(--nope-space-md)] top-[var(--nope-space-md)] z-[1] flex h-5 w-5 items-center justify-center rounded-full transition-all ${
            selected
              ? 'bg-accent shadow-[0_0_10px_rgba(91,108,247,0.5)]'
              : 'border-border-hover border-[1.5px] border-dashed'
          }`}>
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
