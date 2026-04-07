import { useState, useEffect } from 'react';
import type { JiraEpic } from '@extension/shared';

interface JiraEpicSelectProps {
  projectKey: string;
  selected: string;
  onChange: (epicKey: string) => void;
}

const CHEVRON_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none'%3E%3Cpath d='M5.75 9.5L12 15.75L18.25 9.5' stroke='%23888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`;

const baseSelectStyle: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-default)',
  borderRadius: 8,
  padding: '8px 10px',
  color: 'var(--text-primary)',
  fontSize: 13,
  outline: 'none',
  cursor: 'pointer',
  appearance: 'none' as const,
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
};

const baseInputStyle: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-default)',
  borderRadius: 8,
  padding: '8px 10px',
  color: 'var(--text-primary)',
  fontSize: 13,
  outline: 'none',
  boxSizing: 'border-box',
  lineHeight: '1.4',
};

export default function JiraEpicSelect({ projectKey, selected, onChange }: JiraEpicSelectProps) {
  const [epics, setEpics] = useState<JiraEpic[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newEpicName, setNewEpicName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    if (!projectKey) {
      setEpics([]);
      return;
    }

    setLoading(true);
    setEpics([]);
    setShowCreate(false);
    setCreateError('');

    chrome.runtime
      .sendMessage({ type: 'FETCH_JIRA_EPICS', payload: { projectKey } })
      .then((response: { success: boolean; epics?: JiraEpic[] }) => {
        if (response?.success && response.epics) {
          setEpics(response.epics);
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [projectKey]);

  const handleCreate = () => {
    const epicName = newEpicName.trim();
    if (!epicName) return;

    setCreating(true);
    setCreateError('');

    chrome.runtime
      .sendMessage({ type: 'CREATE_JIRA_EPIC', payload: { projectKey, epicName } })
      .then((response: { success: boolean; epic?: JiraEpic; error?: string }) => {
        if (response?.success && response.epic) {
          const newEpic = response.epic;
          setEpics(prev => [newEpic, ...prev]);
          onChange(newEpic.key);
          setNewEpicName('');
          setShowCreate(false);
        } else {
          setCreateError(response?.error ?? 'Failed to create epic');
        }
        setCreating(false);
      })
      .catch(() => {
        setCreateError('Failed to create epic');
        setCreating(false);
      });
  };

  return (
    <div>
      <span
        style={{
          fontSize: 12,
          color: 'var(--text-secondary)',
          marginBottom: 4,
          display: 'block',
        }}>
        Epic (optional)
      </span>

      {/* Select + toggle create button */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <select
          value={selected}
          disabled={loading}
          onChange={e => onChange(e.target.value)}
          style={{
            ...baseSelectStyle,
            color: loading ? 'var(--text-secondary)' : 'var(--text-primary)',
            cursor: loading ? 'default' : 'pointer',
          }}>
          <option value="">{loading ? 'Loading...' : 'None'}</option>
          {epics.map(epic => (
            <option key={epic.key} value={epic.key}>
              {epic.key} — {epic.summary}
            </option>
          ))}
        </select>

        {/* Toggle create form button */}
        <button
          type="button"
          title={showCreate ? 'Cancel' : 'Create new epic'}
          onClick={() => {
            setShowCreate(prev => !prev);
            setNewEpicName('');
            setCreateError('');
          }}
          style={{
            flexShrink: 0,
            width: 30,
            height: 30,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: showCreate ? 'var(--accent-10)' : 'var(--bg-input)',
            border: `1px solid ${showCreate ? 'var(--accent-link)' : 'var(--border-default)'}`,
            borderRadius: 8,
            color: showCreate ? 'var(--accent-link)' : 'var(--text-secondary)',
            fontSize: 18,
            lineHeight: 1,
            cursor: 'pointer',
            outline: 'none',
            transition: 'all 0.15s',
          }}>
          {showCreate ? (
            // X icon
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M6.25 6.25L17.75 17.75M17.75 6.25L6.25 17.75"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            '+'
          )}
        </button>
      </div>

      {/* Inline create form */}
      {showCreate && (
        <div style={{ marginTop: 6 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Epic name"
              value={newEpicName}
              disabled={creating}
              onChange={e => {
                setNewEpicName(e.target.value);
                setCreateError('');
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') handleCreate();
              }}
              style={baseInputStyle}
            />
            <button
              type="button"
              disabled={creating || !newEpicName.trim()}
              onClick={handleCreate}
              style={{
                flexShrink: 0,
                padding: '8px 12px',
                borderRadius: 8,
                background: creating || !newEpicName.trim() ? 'var(--accent-10)' : 'var(--accent-gradient)',
                border: 'none',
                color: creating || !newEpicName.trim() ? 'var(--text-secondary)' : 'var(--text-on-accent)',
                fontSize: 13,
                cursor: creating || !newEpicName.trim() ? 'default' : 'pointer',
                outline: 'none',
                transition: 'all 0.15s',
                whiteSpace: 'nowrap',
                lineHeight: '1.4',
              }}>
              {creating ? 'Creating...' : 'Create'}
            </button>
          </div>
          {createError && (
            <p
              style={{
                margin: '4px 0 0',
                fontSize: 12,
                color: 'var(--color-error, #e5534b)',
              }}>
              {createError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
