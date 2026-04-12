import { Icon } from '../primitives/Icon';
import type { IconName, IconSize } from '../primitives/Icon';
import type React from 'react';

interface IconButtonConfig {
  icon: IconName;
  iconSize?: IconSize;
  onClick: () => void;
  title?: string;
  disabled?: boolean;
  variant?: 'default' | 'primary' | 'danger';
}

interface InputGroupProps {
  children: React.ReactNode;
  buttons: IconButtonConfig[];
  className?: string;
}

const VARIANT_STYLES: Record<string, React.CSSProperties> = {
  default: {
    background: 'var(--nope-input-bg)',
    border: '1px solid var(--nope-input-border)',
    color: 'var(--nope-text-tertiary)',
  },
  primary: { background: 'var(--nope-text-primary)', border: 'none', color: 'var(--nope-bg)' },
  danger: {
    background: 'var(--nope-input-bg)',
    border: '1px solid var(--nope-input-border)',
    color: 'var(--nope-accent-red)',
  },
};

const InputGroup = ({ children, buttons, className }: InputGroupProps) => (
  <div className={`flex gap-[var(--nope-space-sm)]${className ? ` ${className}` : ''}`}>
    {children}
    {buttons.map((btn, i) => (
      <button
        key={i}
        onClick={btn.onClick}
        disabled={btn.disabled}
        title={btn.title}
        className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
        style={{
          height: 32,
          width: 32,
          padding: 0,
          flexShrink: 0,
          borderRadius: 'var(--nope-input-radius)',
          ...VARIANT_STYLES[btn.variant ?? 'default'],
        }}>
        <Icon name={btn.icon} size={btn.iconSize ?? 'sm'} />
      </button>
    ))}
  </div>
);

export type { IconButtonConfig, InputGroupProps };
export { InputGroup };
