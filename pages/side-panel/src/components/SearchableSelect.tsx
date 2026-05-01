import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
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
  /** When true, renders the trigger with the form-error styling. Used to flag fields the user must fill before submitting. */
  error?: boolean;
  emptyMessage?: string;
  renderOption?: (option: SearchableSelectOption) => ReactNode;
  renderValue?: (selectedOptions: SearchableSelectOption[]) => ReactNode;
}

const DROPDOWN_GAP_PX = 4;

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
  error = false,
  emptyMessage = 'No options',
  renderOption,
  renderValue,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedValues = multiple ? (values ?? []) : value ? [value] : [];

  const updateMenuPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const top = r.bottom + DROPDOWN_GAP_PX;
    const maxHeight = Math.max(80, Math.min(200, window.innerHeight - top - 8));
    setMenuPos({ top, left: r.left, width: r.width, maxHeight });
  }, []);

  // Close on click outside (include portaled menu)
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (containerRef.current?.contains(t)) return;
      if (dropdownRef.current?.contains(t)) return;
      setOpen(false);
      setSearch('');
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }
    updateMenuPosition();
    const ro = new ResizeObserver(updateMenuPosition);
    if (containerRef.current) {
      ro.observe(containerRef.current);
    }

    const scrollables: Element[] = [];
    let p: Element | null = containerRef.current;
    while (p) {
      scrollables.push(p);
      p = p.parentElement;
    }
    scrollables.forEach(el => el.addEventListener('scroll', updateMenuPosition, { passive: true }));
    window.addEventListener('resize', updateMenuPosition);

    return () => {
      ro.disconnect();
      scrollables.forEach(el => el.removeEventListener('scroll', updateMenuPosition));
      window.removeEventListener('resize', updateMenuPosition);
    };
  }, [open, updateMenuPosition]);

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

  const dropdownBody =
    filtered.length === 0 ? (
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
    );

  return (
    <div ref={containerRef} className="searchable-select">
      {label && <span className="searchable-select-label">{label}</span>}

      {!open ? (
        <button
          type="button"
          onClick={() => {
            if (!loading && !disabled) setOpen(true);
          }}
          disabled={disabled}
          title={typeof triggerValue === 'string' ? triggerValue : undefined}
          className={`searchable-select-trigger ${loading || !hasSelection ? 'searchable-select-trigger--muted' : ''} ${disabled ? 'searchable-select-trigger--disabled' : ''} ${error ? 'searchable-select-trigger--error' : ''}`}>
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

      {open &&
        menuPos &&
        createPortal(
          <div
            ref={dropdownRef}
            className="searchable-select-dropdown searchable-select-dropdown--portal"
            style={{
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              maxHeight: menuPos.maxHeight,
            }}>
            {dropdownBody}
          </div>,
          document.body,
        )}
    </div>
  );
}
