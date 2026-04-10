type Status = 'green' | 'orange' | 'red';

const styles: Record<Status, { bg: string; shadow: string }> = {
  green: { bg: 'var(--nope-dot-green-bg)', shadow: 'var(--nope-dot-green-shadow)' },
  orange: { bg: 'var(--nope-dot-orange-bg)', shadow: 'var(--nope-dot-orange-shadow)' },
  red: { bg: 'var(--nope-dot-red-bg)', shadow: 'var(--nope-dot-red-shadow)' },
};

export default function StatusDot({ status = 'green', size = 8 }: { status?: Status; size?: number }) {
  const s = styles[status];
  return (
    <div
      className="flex-none rounded-full"
      style={{ width: size, height: size, backgroundColor: s.bg, boxShadow: s.shadow }}
    />
  );
}
