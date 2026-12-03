import SearchableSelect from './SearchableSelect';
import { useState, useEffect } from 'react';

interface AssigneeSelectProps {
  repo: string;
  selected: string;
  onChange: (assignee: string) => void;
}

interface Assignee {
  login: string;
  avatar_url: string;
}

export default function AssigneeSelect({ repo, selected, onChange }: AssigneeSelectProps) {
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [loading, setLoading] = useState(false);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    if (!repo) return;
    let cancelled = false;
    setLoading(true);
    setAssignees([]);
    setFallback(false);
    chrome.runtime
      .sendMessage({ type: 'FETCH_ASSIGNEES', payload: { repo } })
      .then((response: { success: boolean; assignees?: Assignee[] }) => {
        if (cancelled) return;
        if (response?.success && response.assignees) {
          const sorted = [...response.assignees].sort((a, b) =>
            a.login.localeCompare(b.login, undefined, { sensitivity: 'base' }),
          );
          setAssignees(sorted);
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

  if (fallback) {
    return (
      <div className="assignee-select-fallback">
        <label htmlFor="assignee-fallback-input" className="create-issue-field-label">
          Assignee
        </label>
        <input
          id="assignee-fallback-input"
          type="text"
          placeholder="GitHub username"
          value={selected}
          onChange={e => onChange(e.target.value)}
          className="assignee-select-fallback-input"
        />
      </div>
    );
  }

  return (
    <SearchableSelect
      label="Assignee"
      value={selected}
      onChange={onChange}
      options={[
        { value: '', label: 'Unassigned' },
        ...assignees.map(assignee => ({
          value: assignee.login,
          label: assignee.login,
          searchText: assignee.login,
        })),
      ]}
      placeholder="Select assignee"
      loading={loading}
      emptyMessage="No assignees found"
      renderOption={option => {
        const assignee = assignees.find(item => item.login === option.value);
        return (
          <>
            {assignee?.avatar_url ? (
              <img src={assignee.avatar_url} alt={assignee.login} className="assignee-select-avatar" />
            ) : null}
            <span className="searchable-select-option-text">{option.label}</span>
          </>
        );
      }}
    />
  );
}
