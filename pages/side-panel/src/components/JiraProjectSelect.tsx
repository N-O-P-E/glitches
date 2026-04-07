import { useState, useEffect } from 'react';
import type { JiraProject } from '@extension/shared';

interface JiraProjectSelectProps {
  selected: string;
  onChange: (projectKey: string) => void;
}

const CHEVRON_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none'%3E%3Cpath d='M5.75 9.5L12 15.75L18.25 9.5' stroke='%23888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`;

const selectStyle: React.CSSProperties = {
  width: '100%',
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

export default function JiraProjectSelect({ selected, onChange }: JiraProjectSelectProps) {
  const [projects, setProjects] = useState<JiraProject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load cached projects first
    chrome.storage.local.get('jiraProjectList', result => {
      const cached: JiraProject[] | undefined = result.jiraProjectList;
      if (cached && cached.length > 0) {
        setProjects(cached);
        setLoading(false);
        if (!selected) {
          onChange(cached[0].key);
        }
      }
    });

    // Fetch fresh list
    chrome.runtime
      .sendMessage({ type: 'FETCH_JIRA_PROJECTS' })
      .then((response: { success: boolean; projects?: JiraProject[] }) => {
        if (response?.success && response.projects && response.projects.length > 0) {
          setProjects(response.projects);
          chrome.storage.local.set({ jiraProjectList: response.projects });
          setLoading(false);
          if (!selected) {
            onChange(response.projects[0].key);
          }
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        setLoading(false);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <span
        style={{
          fontSize: 12,
          color: 'var(--text-secondary)',
          marginBottom: 4,
          display: 'block',
        }}>
        Project
      </span>
      <select
        value={selected}
        disabled={loading && projects.length === 0}
        onChange={e => onChange(e.target.value)}
        style={{
          ...selectStyle,
          color: loading && projects.length === 0 ? 'var(--text-secondary)' : 'var(--text-primary)',
          cursor: loading && projects.length === 0 ? 'default' : 'pointer',
        }}>
        {loading && projects.length === 0 ? (
          <option value="">Loading...</option>
        ) : (
          projects.map(p => (
            <option key={p.key} value={p.key}>
              {p.key} — {p.name}
            </option>
          ))
        )}
      </select>
    </div>
  );
}
