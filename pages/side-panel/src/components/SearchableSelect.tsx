import { useState, useRef, useEffect } from 'react';
import type { ReactNode } from 'react';

interface SearchableSelectOption {
  value: string;
  label: string;
  searchText?: string;
}

interface SearchableSelectProps {
  value?: string;
  onChange?: (value: string) => void;
  values?: string[];
  onChangeValues?: (values: string[]) => void;
  multiple?: boolean;
  options: SearchableSelectOption[];
  placeholder?: string;
  loading?: boolean;
  label?: string;
  disabled?: boolean;
  emptyMessage?: string;
  renderOption?: (option: SearchableSelectOption) => ReactNode;
  renderValue?: (selectedOptions: SearchableSelectOption[]) => ReactNode;
}

export default function SearchableSelect({
  value,
  onChange,
  values,
  onChangeValues,
  multiple = false,
  options,
  placeholder = 'Select...',
  loading = false,
  label,
  disabled = false,
  emptyMessage = 'No options',
  renderOption,
  renderValue,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedValues = multiple ? (values ?? []) : value ? [value] : [];

  // Close on click outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Focus input when opening
  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const selectedOptions = options.filter(o => selectedValues.includes(o.value));
  const filtered = search
    ? options.filter(o => (o.searchText ?? o.label).toLowerCase().includes(search.toLowerCase()))
    : options;

  const handleSelect = (val: string) => {
    if (multiple) {
      const currentValues = values ?? [];
      const nextValues = currentValues.includes(val) ? currentValues.filter(v => v !== val) : [...currentValues, val];
      onChangeValues?.(nextValues);
      return;
    }

    onChange?.(val);
    setOpen(false);
    setSearch('');
  };

  const hasSelection = selectedOptions.length > 0;
  const triggerValue =
    renderValue?.(selectedOptions) ??
    (multiple
      ? selectedOptions.length === 0
        ? placeholder
        : selectedOptions.length === 1
          ? selectedOptions[0].label
          : `${selectedOptions.length} selected`
      : (selectedOptions[0]?.label ?? placeholder));

  return (
    <div ref={containerRef} className="searchable-select">
      {label && <span className="searchable-select-label">{label}</span>}

      {/* Trigger button */}
      {!open ? (
        <button
          type="button"
          onClick={() => {
            if (!loading && !disabled) setOpen(true);
          }}
          disabled={disabled}
          title={typeof triggerValue === 'string' ? triggerValue : undefined}
          className={`searchable-select-trigger ${loading || !hasSelection ? 'searchable-select-trigger--muted' : ''} ${disabled ? 'searchable-select-trigger--disabled' : ''}`}>
          {loading ? 'Loading...' : triggerValue}
        </button>
      ) : (
        <input
          ref={inputRef}
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              setOpen(false);
              setSearch('');
            } else if (e.key === 'Enter' && filtered.length === 1) {
              handleSelect(filtered[0].value);
              if (multiple) setSearch('');
            }
          }}
          placeholder={multiple ? 'Search...' : (selectedOptions[0]?.label ?? placeholder)}
          className="searchable-select-input"
        />
      )}

      {/* Dropdown */}
      {open && (
        <div className="searchable-select-dropdown">
          {filtered.length === 0 ? (
            <div className="searchable-select-empty">{search ? 'No matches' : emptyMessage}</div>
          ) : (
            filtered.map(option => {
              const isSelected = selectedValues.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleSelect(option.value)}
                  title={option.label}
                  className={`searchable-select-option ${isSelected ? 'searchable-select-option--selected' : ''}`}>
                  {renderOption ? (
                    renderOption(option)
                  ) : (
                    <span className="searchable-select-option-text">{option.label}</span>
                  )}
                  {isSelected && <span className="searchable-select-check">&#10003;</span>}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
