import { Icon } from '../primitives/Icon';
import { useRef, useEffect, useState } from 'react';
import type React from 'react';

export interface AccordionRowProps {
  title: string;
  open: boolean;
  onToggle: () => void;
  badge?: React.ReactNode;
  children: React.ReactNode;
}

export const AccordionRow = ({ title, open, onToggle, badge, children }: AccordionRowProps) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(open ? undefined : 0);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (open) {
      setHeight(el.scrollHeight);
      const timer = setTimeout(() => setHeight(undefined), 350);
      return () => clearTimeout(timer);
    }
    setHeight(el.scrollHeight);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setHeight(0));
    });
    return undefined;
  }, [open]);

  return (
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
      <div
        ref={contentRef}
        className="overflow-hidden"
        style={{
          height: height !== undefined ? height : 'auto',
          transition: `height var(--nope-duration-slow) var(--nope-ease-out-cubic)`,
        }}>
        <div
          className="px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)]"
          style={{
            opacity: open ? 1 : 0,
            filter: open ? 'blur(0)' : 'blur(var(--nope-anim-blur-amount))',
            transition: open
              ? `opacity var(--nope-duration-slow) var(--nope-ease-out-cubic), filter var(--nope-duration-slow) var(--nope-ease-out-cubic)`
              : `opacity var(--nope-duration-normal) var(--nope-ease-in-cubic), filter var(--nope-duration-normal) var(--nope-ease-in-cubic)`,
          }}>
          {children}
        </div>
      </div>
    </div>
  );
};
