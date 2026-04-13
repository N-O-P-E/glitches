import { useState, useRef, useEffect } from 'react';

interface SearchableSelectOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  loading?: boolean;
  label?: string;
}

export default function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  loading = false,
  label,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  const selectedOption = options.find(o => o.value === value);
  const filtered = search ? options.filter(o => o.label.toLowerCase().includes(search.toLowerCase())) : options;

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setSearch('');
  };

  const CHEVRON_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none'%3E%3Cpath d='M5.75 9.5L12 15.75L18.25 9.5' stroke='%23888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`;

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {label && (
        <span
          style={{
            fontSize: 11,
            fontWeight: 500,
            color: 'var(--nope-text-tertiary)',
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            marginBottom: 6,
            display: 'block',
            fontFamily: 'var(--nope-font-sans)',
          }}>
          {label}
        </span>
      )}

      {/* Trigger button */}
      {!open ? (
        <button
          type="button"
          onClick={() => {
            if (!loading) setOpen(true);
          }}
          style={{
            width: '100%',
            backgroundColor: 'var(--nope-input-bg)',
            border: '1px solid var(--nope-input-border)',
            borderRadius: 'var(--nope-radius-md)',
            padding: '8px 10px',
            color: loading
              ? 'var(--nope-text-tertiary)'
              : selectedOption
                ? 'var(--nope-text-primary)'
                : 'var(--nope-text-tertiary)',
            fontSize: 13,
            outline: 'none',
            cursor: loading ? 'default' : 'pointer',
            textAlign: 'left',
            backgroundImage: CHEVRON_SVG,
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'right 8px center',
            backgroundSize: '10px 10px',
            paddingRight: 26,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            boxSizing: 'border-box',
            lineHeight: '1.4',
            fontFamily: 'var(--nope-font-sans)',
          }}>
          {loading ? 'Loading...' : selectedOption ? selectedOption.label : placeholder}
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
            }
          }}
          placeholder={selectedOption ? selectedOption.label : placeholder}
          style={{
            width: '100%',
            backgroundColor: 'var(--nope-input-bg)',
            border: '1px solid var(--nope-accent-25)',
            borderRadius: 'var(--nope-radius-md)',
            padding: '8px 10px',
            color: 'var(--nope-text-primary)',
            fontSize: 13,
            outline: 'none',
            boxSizing: 'border-box',
            lineHeight: '1.4',
            fontFamily: 'var(--nope-font-sans)',
          }}
        />
      )}

      {/* Dropdown */}
      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            minWidth: '100%',
            width: 'max-content',
            maxWidth: 320,
            marginTop: 4,
            backgroundColor: 'var(--nope-bg-secondary)',
            border: '1px solid var(--nope-border)',
            borderRadius: 'var(--nope-radius-md)',
            maxHeight: 200,
            overflowY: 'auto',
            zIndex: 9999,
            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
          }}>
          {filtered.length === 0 ? (
            <div
              style={{
                padding: '10px 12px',
                fontSize: 13,
                color: 'var(--text-secondary)',
              }}>
              {search ? 'No matches' : 'No options'}
            </div>
          ) : (
            filtered.map(option => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleSelect(option.value)}
                  style={{
                    width: '100%',
                    display: 'block',
                    padding: '8px 12px',
                    fontSize: 13,
                    color: isSelected ? 'var(--accent-link)' : 'var(--text-primary)',
                    backgroundColor: isSelected ? 'var(--accent-10)' : 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    lineHeight: '1.4',
                    fontFamily: 'var(--font-body)',
                    transition: 'background 0.1s',
                  }}
                  onMouseEnter={e => {
                    if (!isSelected) (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--bg-hover)';
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLElement).style.backgroundColor = isSelected
                      ? 'var(--accent-10)'
                      : 'transparent';
                  }}>
                  {option.label}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
