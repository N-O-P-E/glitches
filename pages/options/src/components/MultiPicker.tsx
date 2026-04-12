import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';

export interface MultiPickerProps {
  items: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  loading?: boolean;
  placeholder?: string;
  renderLabel?: (item: string) => string;
}

export const MultiPicker = ({
  items,
  selected,
  onChange,
  loading,
  placeholder = 'Search...',
  renderLabel,
}: MultiPickerProps) => {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const updateDropdownPosition = useCallback(() => {
    if (!inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    setDropdownStyle({
      position: 'fixed',
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      zIndex: 9999,
    });
  }, []);

  useEffect(() => {
    if (open) updateDropdownPosition();
  }, [open, updateDropdownPosition]);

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

  const label = renderLabel ?? ((item: string) => item);
  const available = items.filter(i => !selected.includes(i));
  const filtered = search ? available.filter(i => label(i).toLowerCase().includes(search.toLowerCase())) : available;

  const add = (item: string) => {
    onChange([...selected, item]);
    setSearch('');
  };

  const remove = (item: string) => {
    onChange(selected.filter(s => s !== item));
  };

  return (
    <div ref={containerRef}>
      {/* Selected pills */}
      {selected.length > 0 && (
        <div className="mb-[var(--nope-space-sm)] flex flex-wrap gap-[var(--nope-space-xs)]">
          {selected.map((item, i) => (
            <span
              key={item}
              className="bg-bg-tertiary text-text-primary inline-flex max-w-full items-center gap-1.5 rounded-[var(--nope-radius-sm)] px-2 py-1 text-xs"
              style={{ minWidth: 0 }}>
              {i === 0 && (
                <span className="text-accent text-micro flex-shrink-0 font-semibold uppercase tracking-wider">
                  Default
                </span>
              )}
              <span className="truncate">{label(item)}</span>
              <button
                onClick={() => remove(item)}
                className="text-text-tertiary hover:text-text-primary -mr-0.5 cursor-pointer border-none bg-transparent p-0 transition-colors">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search input */}
      <input
        ref={inputRef}
        type="text"
        value={search}
        onChange={e => {
          setSearch(e.target.value);
          if (!open) setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={loading ? 'Loading...' : placeholder}
        disabled={loading}
        className="input w-full"
      />

      {/* Dropdown — portal so overflow-hidden on parent doesn't clip it */}
      {open &&
        filtered.length > 0 &&
        createPortal(
          <div
            className="bg-bg-secondary overflow-y-auto rounded-[var(--nope-radius-md)] border"
            style={{
              ...dropdownStyle,
              maxHeight: 192,
              borderColor: 'var(--nope-border-hover)',
              boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
            }}>
            {filtered.slice(0, 20).map(item => (
              <button
                key={item}
                onMouseDown={e => {
                  e.preventDefault(); // prevent blur closing before click
                  add(item);
                }}
                className="text-text-primary hover:bg-bg-tertiary w-full cursor-pointer border-none bg-transparent px-[var(--nope-space-md)] py-2 text-left text-xs transition-colors"
                style={{ fontFamily: 'var(--nope-font-sans)' }}>
                {label(item)}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
};
