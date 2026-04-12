interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}

export default function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-[18px] w-8 cursor-pointer items-center rounded-full"
      style={{
        background: checked ? 'var(--nope-accent)' : 'var(--nope-bg-tertiary)',
        border: `1px solid ${checked ? 'var(--nope-accent)' : 'var(--nope-border)'}`,
        transition: `background var(--nope-duration-normal) var(--nope-ease-out-cubic), border-color var(--nope-duration-normal) var(--nope-ease-out-cubic)`,
      }}>
      <span
        className="inline-block h-3 w-3 rounded-full shadow-sm"
        style={{
          background: checked ? '#fff' : 'var(--nope-text-tertiary)',
          transform: checked ? 'translateX(15px)' : 'translateX(3px)',
          transition: `transform var(--nope-duration-normal) var(--nope-ease-out-cubic), background var(--nope-duration-normal) var(--nope-ease-out-cubic)`,
        }}
      />
    </button>
  );
}
