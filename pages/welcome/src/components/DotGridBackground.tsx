import { useCallback, useEffect, useRef } from 'react';

// Ported directly from glitches-website/src/components/DotGridBackground.tsx
// so the welcome surface matches the marketing site exactly. Two fixed layers
// behind the content: a base dot grid at low opacity, and a brighter layer
// revealed through a radial mask that tracks the cursor.
const DOT_COLOR = 'rgba(255, 255, 255, 0.18)';
// Hover highlight is intentionally muted — half the brightness of the
// marketing-site dot so the cursor trail is a subtle tell rather than a
// glare against the navy background.
const DOT_HIGHLIGHT = 'rgba(255, 255, 255, 0.225)';
const DOT_SIZE = '1px';
const GAP = '20px';
const HIGHLIGHT_RADIUS = 360;

export default function DotGridBackground() {
  const highlightRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    const el = highlightRef.current;
    if (!el) return;
    const mask = `radial-gradient(${HIGHLIGHT_RADIUS}px circle at ${e.clientX}px ${e.clientY}px, black 0%, transparent 100%)`;
    el.style.maskImage = mask;
    (el.style as unknown as Record<string, string>).WebkitMaskImage = mask;
    el.style.opacity = '1';
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (highlightRef.current) highlightRef.current.style.opacity = '0';
  }, []);

  useEffect(() => {
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [handleMouseMove, handleMouseLeave]);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        style={{
          backgroundImage: `radial-gradient(circle, ${DOT_COLOR} ${DOT_SIZE}, transparent ${DOT_SIZE})`,
          backgroundSize: `${GAP} ${GAP}`,
        }}
      />
      <div
        ref={highlightRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-0 transition-opacity duration-300 ease-out"
        style={{
          backgroundImage: `radial-gradient(circle, ${DOT_HIGHLIGHT} ${DOT_SIZE}, transparent ${DOT_SIZE})`,
          backgroundSize: `${GAP} ${GAP}`,
        }}
      />
    </>
  );
}
