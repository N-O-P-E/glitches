import { useCallback, useEffect, useRef } from 'react';

const DotGridBackground = () => {
  const highlightRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    const el = highlightRef.current;
    if (!el) return;
    const mask = `radial-gradient(300px circle at ${e.clientX}px ${e.clientY}px, black 0%, transparent 100%)`;
    el.style.maskImage = mask;
    (el.style as unknown as Record<string, string>).WebkitMaskImage = mask;
    el.style.opacity = '0.35';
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
        aria-hidden
        style={{
          pointerEvents: 'none',
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          opacity: 'var(--nope-grid-opacity)',
          backgroundImage: `radial-gradient(circle, var(--nope-grid-dot-color) var(--nope-grid-dot-size), transparent var(--nope-grid-dot-size))`,
          backgroundSize: 'var(--nope-grid-gap) var(--nope-grid-gap)',
        }}
      />
      <div
        ref={highlightRef}
        aria-hidden
        style={{
          pointerEvents: 'none',
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          opacity: 0,
          transition: `opacity var(--nope-duration-slow) var(--nope-ease-out-cubic)`,
          backgroundImage: `radial-gradient(circle, var(--nope-grid-dot-highlight) var(--nope-grid-dot-size), transparent var(--nope-grid-dot-size))`,
          backgroundSize: 'var(--nope-grid-gap) var(--nope-grid-gap)',
        }}
      />
    </>
  );
};

export { DotGridBackground };
