import { FormField } from './FormField';
import { InputGroup } from './InputGroup';
import { StatusDot } from '../primitives/StatusDot';
import { useState } from 'react';
import type React from 'react';

export type TokenFieldStatus = 'idle' | 'validating' | 'connected' | 'error';

export interface TokenFieldProps {
  label: string;
  subtitle?: React.ReactNode;
  placeholder?: string;
  status: TokenFieldStatus;
  maskedValue?: string;
  connectedInfo?: string;
  errorMessage?: string;
  onSave: (value: string) => void;
  onRemove: () => void;
  helpContent?: React.ReactNode;
}

export const TokenField = ({
  label,
  subtitle,
  placeholder,
  status,
  maskedValue,
  connectedInfo,
  errorMessage,
  onSave,
  onRemove,
  helpContent,
}: TokenFieldProps) => {
  const [changing, setChanging] = useState(false);
  const [value, setValue] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const isConnected = status === 'connected' && !changing;
  const isValidating = status === 'validating';
  const hasValue = value.trim().length > 0;

  const formStatus = status === 'error' ? 'error' : isValidating ? 'loading' : 'idle';

  return (
    <FormField
      label={label}
      subtitle={subtitle}
      status={formStatus}
      message={status === 'error' ? errorMessage : undefined}>
      <InputGroup
        buttons={
          isConnected
            ? [
                {
                  icon: 'edit',
                  title: 'Change',
                  variant: 'default',
                  onClick: () => {
                    setChanging(true);
                    setValue('');
                  },
                },
                { icon: 'trash', title: 'Remove', variant: 'danger', onClick: onRemove },
              ]
            : [
                {
                  icon: isValidating ? 'refresh' : 'check',
                  title: isValidating ? 'Validating...' : 'Save',
                  variant: hasValue ? 'primary' : 'default',
                  disabled: isValidating || !hasValue,
                  onClick: () => onSave(value),
                },
                ...(changing
                  ? [
                      {
                        icon: 'cross' as const,
                        title: 'Cancel',
                        variant: 'default' as const,
                        onClick: () => {
                          setChanging(false);
                          setValue('');
                        },
                      },
                    ]
                  : []),
              ]
        }>
        <input
          type={isConnected ? 'text' : 'password'}
          value={isConnected ? (maskedValue ?? '') : value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && hasValue && !isConnected) onSave(value);
          }}
          placeholder={placeholder}
          disabled={isConnected || isValidating}
          className="input flex-1"
          style={isConnected ? { opacity: 1 } : undefined}
        />
      </InputGroup>
      {isConnected && connectedInfo && (
        <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
          <StatusDot status="green" size={6} />
          <span className="text-text-secondary text-xxs">{connectedInfo}</span>
        </div>
      )}
      {!isConnected && helpContent && (
        <>
          <button
            onClick={() => setHelpOpen(o => !o)}
            className="text-text-tertiary text-micro mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent hover:underline">
            Need help?
          </button>
          {helpOpen && <div className="text-text-tertiary mt-[var(--nope-space-md)] text-xs">{helpContent}</div>}
        </>
      )}
    </FormField>
  );
};
