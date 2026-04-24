import { useState, useRef, useEffect } from 'react';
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
  const contentRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(defaultOpen ? undefined : 0);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (open) {
      setHeight(el.scrollHeight);
      const timer = setTimeout(() => setHeight(undefined), 300);
      return () => clearTimeout(timer);
    } else {
      setHeight(el.scrollHeight);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setHeight(0));
      });
    }
    return undefined;
  }, [open]);

  return (
    <li className="border-border list-none border-b last:border-b-0">
      <button
        onClick={() => setOpen(o => !o)}
        className="group flex w-full cursor-pointer items-center gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)] text-left">
        <span
          className="text-micro flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full font-semibold"
          style={{ background: 'var(--nope-accent)', color: '#fff', ...numberStyle }}>
          {number}
        </span>
        <h2 className="text-text-primary flex-1 text-sm font-medium">{title}</h2>
        <svg
          width={12}
          height={12}
          viewBox="0 0 24 24"
          fill="none"
          className="text-text-tertiary group-hover:text-text-primary"
          style={{
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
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
          height: height !== undefined ? height : 'auto',
          transition: `height var(--nope-duration-slow) var(--nope-ease-out-cubic)`,
        }}>
        <div
          ref={innerRef}
          className="px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)] pl-12 text-xs leading-relaxed"
          style={{
            opacity: open ? 1 : 0,
            filter: open ? 'blur(0)' : `blur(var(--nope-anim-blur-amount))`,
            transition: open
              ? `opacity var(--nope-duration-slow) var(--nope-ease-out-cubic), filter var(--nope-duration-slow) var(--nope-ease-out-cubic)`
              : `opacity var(--nope-duration-normal) var(--nope-ease-in-cubic), filter var(--nope-duration-normal) var(--nope-ease-in-cubic)`,
          }}>
          {children}
        </div>
      </div>
    </li>
  );
}
