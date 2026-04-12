import type React from 'react';

interface FormSectionProps {
  columns?: 1 | 2 | 3;
  divided?: boolean;
  children: React.ReactNode;
  className?: string;
}

const GRID: Record<number, string> = {
  1: '',
  2: 'grid grid-cols-2 gap-[var(--nope-space-md)]',
  3: 'grid grid-cols-3 gap-[var(--nope-space-md)]',
};

const FormSection = ({ columns = 1, divided = false, children, className }: FormSectionProps) => (
  <div
    className={`card-section${divided ? 'card-section--divided' : ''}${columns > 1 ? ` ${GRID[columns]}` : ''}${className ? ` ${className}` : ''}`}>
    {children}
  </div>
);

export type { FormSectionProps };
export { FormSection };
