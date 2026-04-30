interface ToggleFieldProps {
  label: string;
  subtitle?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

const ToggleField = ({ label, subtitle, checked, onChange, disabled, className }: ToggleFieldProps) => (
  <div
    className={`flex items-center gap-[var(--nope-space-md)] rounded-[var(--nope-radius-sm)] border border-border bg-bg-secondary p-[var(--nope-space-md)]${disabled ? 'opacity-50' : ''}${className ? ` ${className}` : ''}`}>
    <div className="flex-1">
      <div className="text-xs font-medium text-text-primary">{label}</div>
      {subtitle && <div className="mt-px text-xxs text-text-tertiary">{subtitle}</div>}
    </div>
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className="relative h-5 w-9 flex-shrink-0 rounded-full"
      style={{
        background: checked ? 'var(--nope-accent)' : 'var(--nope-border-hover)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        transition: `background var(--nope-duration-fast) var(--nope-ease-out-cubic)`,
        border: 'none',
        padding: 0,
      }}>
      <div
        className="absolute top-0.5 h-4 w-4 rounded-full bg-white"
        style={{
          left: checked ? 18 : 2,
          boxShadow: 'var(--nope-shadow-toggle)',
          transition: `left var(--nope-duration-fast) var(--nope-ease-out-cubic)`,
        }}
      />
    </button>
  </div>
);

export type { ToggleFieldProps };
export { ToggleField };
