import { useCallback, useRef } from 'react';

export default function DotGridBackground() {
  const highlightRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const el = highlightRef.current;
    if (!el) return;
    const mask = `radial-gradient(300px circle at ${e.clientX}px ${e.clientY}px, black 0%, transparent 100%)`;
    el.style.maskImage = mask;
    (el.style as unknown as Record<string, string>).WebkitMaskImage = mask;
    el.style.opacity = '0.6';
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (highlightRef.current) highlightRef.current.style.opacity = '0';
  }, []);

  return (
    <div onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave} className="fixed inset-0 z-0">
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.18) 1px, transparent 1px)',
          backgroundSize: '16px 16px',
        }}
      />
      <div
        ref={highlightRef}
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.4) 1px, transparent 1px)',
          backgroundSize: '16px 16px',
        }}
      />
    </div>
  );
}
