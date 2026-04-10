import { useState } from 'react';
import type { ReactNode } from 'react';

interface AccordionStepProps {
  number: number | ReactNode;
  title: string | ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  numberStyle?: React.CSSProperties;
}

export default function AccordionStep({
  number,
  title,
  defaultOpen = false,
  children,
  numberStyle,
}: AccordionStepProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-border border-b last:border-b-0">
      <button
        onClick={() => setOpen(!open)}
        className="hover:bg-bg-secondary flex w-full cursor-pointer items-center gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)] text-left transition-colors">
        <span
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
          style={{ background: 'var(--nope-border-hover)', color: 'var(--nope-text-primary)', ...numberStyle }}>
          {number}
        </span>
        <span className="text-text-primary flex-1 text-sm">{title}</span>
        <svg
          width={12}
          height={12}
          viewBox="0 0 24 24"
          fill="none"
          className={`text-text-tertiary transition-transform duration-200 ${open ? 'rotate-180' : ''}`}>
          <path
            d="M20 9L12.707 16.293a1 1 0 01-1.414 0L4 9"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {open && (
        <div className="px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)] pl-12 text-xs leading-relaxed">
          {children}
        </div>
      )}
    </div>
  );
}
