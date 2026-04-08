import SearchableSelect from './SearchableSelect';
import { useState, useEffect } from 'react';
import type { JiraEpic } from '@extension/shared';

interface JiraEpicSelectProps {
  projectKey: string;
  selected: string;
  onChange: (epicKey: string) => void;
}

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

    // Fetch epics directly from the side panel to avoid service worker message issues
    const fetchEpics = async () => {
      try {
        const { jiraDomain, jiraEmail, jiraToken } = await chrome.storage.local.get([
          'jiraDomain',
          'jiraEmail',
          'jiraToken',
        ]);
        if (!jiraDomain || !jiraEmail || !jiraToken) {
          setLoading(false);
          return;
        }

        const auth = btoa(`${jiraEmail}:${jiraToken}`);
        const headers = { Authorization: `Basic ${auth}`, Accept: 'application/json' };
        const baseUrl = `https://${jiraDomain}`;

        // Try JQL search for epics
        const jql = encodeURIComponent(
          `project = ${projectKey} AND issuetype = Epic AND statusCategory != Done ORDER BY summary ASC`,
        );
        const res = await fetch(`${baseUrl}/rest/api/3/search/jql?jql=${jql}&fields=summary,issuetype&maxResults=200`, {
          headers,
        });

        if (res.ok) {
          const data = await res.json();
          const issues = data.issues ?? [];
          // Log for debugging
          console.log(`[VIR] Epic fetch for ${projectKey}: ${issues.length} results from JQL`);
          if (issues.length > 0) {
            setEpics(
              issues.map((i: { id: string; key: string; fields: { summary: string } }) => ({
                id: i.id,
                key: i.key,
                summary: i.fields.summary,
              })),
            );
            setLoading(false);
            return;
          }
        } else {
          const errText = await res.text();
          console.warn(`[VIR] Epic JQL failed (${res.status}):`, errText.slice(0, 200));
        }

        // Fallback: fetch all issues and filter by issuetype
        const allJql = encodeURIComponent(`project = ${projectKey} AND statusCategory != Done ORDER BY created DESC`);
        const allRes = await fetch(
          `${baseUrl}/rest/api/3/search/jql?jql=${allJql}&fields=summary,issuetype&maxResults=200`,
          { headers },
        );

        if (allRes.ok) {
          const allData = await allRes.json();
          const allIssues = allData.issues ?? [];

          // Log all issue types for debugging
          const typeNames = [
            ...new Set(
              allIssues.map(
                (i: { fields: { issuetype?: { name: string; hierarchyLevel?: number } } }) =>
                  `${i.fields.issuetype?.name} (level=${i.fields.issuetype?.hierarchyLevel})`,
              ),
            ),
          ];
          console.log(`[VIR] Issue types in ${projectKey}:`, typeNames);

          const epicIssues = allIssues.filter(
            (i: { fields: { issuetype?: { name: string; hierarchyLevel?: number } } }) => {
              const t = i.fields.issuetype;
              if (!t) return false;
              return (
                t.name.toLowerCase().includes('epic') || (typeof t.hierarchyLevel === 'number' && t.hierarchyLevel >= 1)
              );
            },
          );

          console.log(`[VIR] Filtered ${epicIssues.length} epics from ${allIssues.length} issues`);
          setEpics(
            epicIssues.map((i: { id: string; key: string; fields: { summary: string } }) => ({
              id: i.id,
              key: i.key,
              summary: i.fields.summary,
            })),
          );
        }

        setLoading(false);
      } catch (err) {
        console.error('[VIR] Epic fetch error:', err);
        setLoading(false);
      }
    };

    void fetchEpics();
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

  const options = [
    { value: '', label: 'None' },
    ...epics.map(epic => ({
      value: epic.key,
      label: `${epic.summary} (${epic.key})`,
    })),
  ];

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
        <div style={{ flex: 1, minWidth: 0 }}>
          <SearchableSelect
            value={selected}
            onChange={onChange}
            options={options}
            placeholder={loading ? 'Loading...' : 'None'}
            loading={loading}
          />
        </div>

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
