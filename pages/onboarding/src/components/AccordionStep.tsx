import { useState, useRef, useEffect, useCallback } from 'react';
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
  const [closing, setClosing] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(defaultOpen ? undefined : 0);

  useEffect(() => {
    if (!contentRef.current) return;
    if (open && !closing) {
      setHeight(contentRef.current.scrollHeight);
      const timer = setTimeout(() => setHeight(undefined), 300);
      return () => clearTimeout(timer);
    }
    if (closing) {
      // First: set explicit height for transition
      setHeight(contentRef.current.scrollHeight);
      // Then: after fade-out completes, collapse
      const timer = setTimeout(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => setHeight(0));
        });
        // After collapse, finalize
        setTimeout(() => {
          setOpen(false);
          setClosing(false);
        }, 300);
      }, 200); // fade-out duration
      return () => clearTimeout(timer);
    }
  }, [open, closing]);

  const handleToggle = useCallback(() => {
    if (open && !closing) {
      setClosing(true);
    } else if (!open) {
      setClosing(false);
      setOpen(true);
    }
  }, [open, closing]);

  const isVisible = open || closing;

  return (
    <div className="border-border border-b last:border-b-0">
      <button
        onClick={handleToggle}
        className="group flex w-full cursor-pointer items-center gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)] text-left">
        <span
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
          style={{ background: 'var(--nope-accent)', color: '#fff', ...numberStyle }}>
          {number}
        </span>
        <span className="text-text-primary flex-1 text-sm font-medium">{title}</span>
        <svg
          width={12}
          height={12}
          viewBox="0 0 24 24"
          fill="none"
          className="text-text-tertiary group-hover:text-text-primary"
          style={{
            transform: open && !closing ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: `transform var(--nope-duration-normal) var(--nope-ease-out-cubic), color var(--nope-duration-normal) var(--nope-ease-out-cubic)`,
          }}>
          <path
            d="M20 9L12.707 16.293a1 1 0 01-1.414 0L4 9"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <div
        ref={contentRef}
        className="overflow-hidden"
        style={{
          height: isVisible ? (height !== undefined ? height : 'auto') : 0,
          transition: `height var(--nope-duration-slow) var(--nope-ease-out-cubic)`,
        }}>
        <div
          className="px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)] pl-12 text-xs leading-relaxed"
          style={{
            animation: closing
              ? `fade-out var(--nope-duration-normal) var(--nope-ease-out-cubic) both`
              : open
                ? `fade-in var(--nope-anim-fade-duration) var(--nope-anim-fade-easing) both`
                : undefined,
          }}>
          {children}
        </div>
      </div>
    </div>
  );
}
