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
  const [tokenUser, setTokenUser] = useState('');

  useEffect(() => {
    // Get the authenticated user's login to put them first
    chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, (response: { connected: boolean; login?: string }) => {
      if (response?.login) setTokenUser(response.login);
    });
  }, []);

  useEffect(() => {
    if (!repo) return;
    setLoading(true);
    setAssignees([]);
    setFallback(false);
    chrome.runtime
      .sendMessage({ type: 'FETCH_ASSIGNEES', payload: { repo } })
      .then((response: { success: boolean; assignees?: Assignee[] }) => {
        if (response?.success && response.assignees) {
          // Sort: token user first, then alphabetical
          const sorted = [...response.assignees].sort((a, b) => {
            if (a.login === tokenUser) return -1;
            if (b.login === tokenUser) return 1;
            return a.login.localeCompare(b.login);
          });
          setAssignees(sorted);
          setLoading(false);
          // Pre-select the token user if nothing selected yet
          if (!selected && tokenUser && sorted.some(a => a.login === tokenUser)) {
            onChange(tokenUser);
          }
        } else {
          setFallback(true);
          setLoading(false);
        }
      })
      .catch(() => {
        setFallback(true);
        setLoading(false);
      });
  }, [repo, tokenUser]); // eslint-disable-line react-hooks/exhaustive-deps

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
      options={assignees.map(assignee => ({
        value: assignee.login,
        label: assignee.login,
        searchText: assignee.login,
      }))}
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
