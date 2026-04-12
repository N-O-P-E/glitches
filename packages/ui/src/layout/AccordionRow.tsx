import { Icon } from '../primitives/Icon';
import type React from 'react';

export interface AccordionRowProps {
  title: string;
  open: boolean;
  onToggle: () => void;
  badge?: React.ReactNode;
  children: React.ReactNode;
}

export const AccordionRow = ({ title, open, onToggle, badge, children }: AccordionRowProps) => (
  <div className="border-border border-t">
    <button
      onClick={onToggle}
      className="group flex w-full cursor-pointer items-center justify-between border-none bg-transparent p-[var(--nope-card-padding)] text-left">
      <div className="flex items-center gap-[var(--nope-space-sm)]">
        <span className="text-text-primary text-xs font-medium">{title}</span>
        {badge}
      </div>
      <Icon
        name="chevron-down"
        size="xs"
        className="text-text-tertiary group-hover:text-text-primary flex-shrink-0 transition-colors"
        style={{
          transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
          transition: `transform var(--nope-duration-normal) var(--nope-ease-out-cubic), color var(--nope-duration-fast) var(--nope-ease-out-cubic)`,
        }}
      />
    </button>
    {open && (
      <div className="border-border border-t px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)] pt-[var(--nope-space-md)]">
        {children}
      </div>
    )}
  </div>
);
