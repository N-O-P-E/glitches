import type React from 'react';

export type FormFieldStatus = 'idle' | 'loading' | 'success' | 'error';

export interface FormFieldProps {
  label?: string;
  subtitle?: React.ReactNode;
  status?: FormFieldStatus;
  message?: string;
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}

export const FormField = ({
  label,
  subtitle,
  status = 'idle',
  message,
  children,
  htmlFor,
  className,
}: FormFieldProps) => (
  <div className={`field-group${className ? ` ${className}` : ''}`}>
    {label && (
      <label htmlFor={htmlFor} className="field-group-label">
        {label}
      </label>
    )}
    {subtitle && <span className="field-group-subtitle">{subtitle}</span>}
    {children}
    {message && status !== 'loading' && (
      <span
        className={`field-group-helper${status === 'error' ? 'field-group-helper--error' : status === 'success' ? 'field-group-helper--success' : ''}`}>
        {message}
      </span>
    )}
    {status === 'loading' && (
      <span className="field-group-helper">
        <div className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
        Validating...
      </span>
    )}
  </div>
);
