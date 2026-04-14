/**
 * ConnectorFieldsWrap — animated accordion container for connector field groups.
 *
 * Uses the same scrollHeight-based height transition as AccordionRow in @extension/ui,
 * ensuring consistent expand/collapse animation across the app.
 *
 * Tokens used:
 *   --nope-duration-slow   (300ms) — expand
 *   --nope-duration-normal (200ms) — collapse
 *   --nope-ease-out-cubic  — height easing
 *   --nope-anim-blur-amount — content blur on collapse
 */
import { useRef, useEffect, useState } from 'react';
import type React from 'react';

interface ConnectorFieldsWrapProps {
  open: boolean;
  /** Suppress animation on initial paint (used when restoring saved state) */
  animate: boolean;
  children: React.ReactNode;
  className?: string;
}

export default function ConnectorFieldsWrap({ open, animate, children, className }: ConnectorFieldsWrapProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(open ? undefined : 0);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    if (!animate) {
      // No animation — snap to correct state immediately
      setHeight(open ? undefined : 0);
      return;
    }

    if (open) {
      // Expand: measure content, transition to it, then release to auto
      setHeight(el.scrollHeight);
      const timer = setTimeout(() => setHeight(undefined), 350);
      return () => clearTimeout(timer);
    }

    // Collapse: measure current height, then animate to 0
    setHeight(el.scrollHeight);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setHeight(0));
    });
    return undefined;
  }, [open, animate]);

  return (
    <div
      ref={contentRef}
      className={className}
      style={{
        overflow: 'hidden',
        height: height !== undefined ? height : 'auto',
        transition: animate ? `height var(--nope-duration-slow) var(--nope-ease-out-cubic)` : 'none',
      }}>
      <div
        style={{
          opacity: open ? 1 : 0,
          filter: open ? 'blur(0)' : 'blur(var(--nope-anim-blur-amount, 4px))',
          transition: animate
            ? open
              ? `opacity var(--nope-duration-slow) var(--nope-ease-out-cubic), filter var(--nope-duration-slow) var(--nope-ease-out-cubic)`
              : `opacity var(--nope-duration-normal) var(--nope-ease-in-cubic), filter var(--nope-duration-normal) var(--nope-ease-in-cubic)`
            : 'none',
        }}>
        {children}
      </div>
    </div>
  );
}
