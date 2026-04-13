type StatusDotStatus = 'green' | 'orange' | 'red';

const STYLES: Record<StatusDotStatus, { bg: string; shadow: string }> = {
  green: { bg: 'var(--nope-dot-green-bg)', shadow: 'var(--nope-dot-green-shadow)' },
  orange: { bg: 'var(--nope-dot-orange-bg)', shadow: 'var(--nope-dot-orange-shadow)' },
  red: { bg: 'var(--nope-dot-red-bg)', shadow: 'var(--nope-dot-red-shadow)' },
};

interface StatusDotProps {
  status?: StatusDotStatus;
  size?: number;
  className?: string;
}

const StatusDot = ({ status = 'green', size = 8, className }: StatusDotProps) => {
  const s = STYLES[status];
  return (
    <div
      className={`flex-none rounded-full${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size, backgroundColor: s.bg, boxShadow: s.shadow, borderRadius: '9999px' }}
    />
  );
};

export type { StatusDotStatus, StatusDotProps };
export { StatusDot };
