import SearchableSelect from './SearchableSelect';
import { useState, useEffect } from 'react';

interface LabelSelectProps {
  repo: string;
  selected: string[];
  onChange: (labels: string[]) => void;
}

interface Label {
  name: string;
  color: string;
}

export default function LabelSelect({ repo, selected, onChange }: LabelSelectProps) {
  const [labels, setLabels] = useState<Label[]>([]);
  const [loading, setLoading] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [fallbackValue, setFallbackValue] = useState('');

  useEffect(() => {
    if (!repo) return;
    let cancelled = false;
    setLoading(true);
    setLabels([]);
    setFallback(false);
    chrome.runtime
      .sendMessage({ type: 'FETCH_LABELS', payload: { repo } })
      .then((response: { success: boolean; labels?: Label[] }) => {
        if (cancelled) return;
        if (response?.success && response.labels) {
          const sorted = [...response.labels].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
          );
          setLabels(sorted);
          setLoading(false);
        } else {
          setFallback(true);
          setLoading(false);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setFallback(true);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repo]);

  const handleFallbackKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && fallbackValue.trim()) {
      const label = fallbackValue.trim();
      if (!selected.includes(label)) {
        onChange([...selected, label]);
      }
      setFallbackValue('');
    }
  };

  if (fallback) {
    return (
      <div className="label-select-fallback">
        <label htmlFor="label-fallback-input" className="create-issue-field-label">
          Labels
        </label>
        <input
          id="label-fallback-input"
          type="text"
          placeholder="Type label, press Enter"
          value={fallbackValue}
          onChange={e => setFallbackValue(e.target.value)}
          onKeyDown={handleFallbackKeyDown}
          className="label-select-fallback-input"
        />
        {selected.length > 0 && (
          <div className="label-select-tags">
            {selected.map(label => (
              <button
                key={label}
                type="button"
                onClick={() => onChange(selected.filter(l => l !== label))}
                className="label-select-tag">
                {label}{' '}
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="label-select-tag-icon">
                  <path
                    d="M6.25 6.25L17.75 17.75M17.75 6.25L6.25 17.75"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <SearchableSelect
      label="Labels"
      multiple
      values={selected}
      onChangeValues={onChange}
      options={labels.map(label => ({
        value: label.name,
        label: label.name,
        searchText: `${label.name} ${label.color}`,
      }))}
      placeholder="Select labels"
      loading={loading}
      emptyMessage="No labels found"
      renderValue={selectedOptions =>
        selectedOptions.length === 0
          ? 'Select labels'
          : selectedOptions.length === 1
            ? selectedOptions[0].label
            : `${selectedOptions.length} labels`
      }
      renderOption={option => (
        <>
          <span className="label-select-option-dot" />
          <span className="searchable-select-option-text">{option.label}</span>
        </>
      )}
    />
  );
}
