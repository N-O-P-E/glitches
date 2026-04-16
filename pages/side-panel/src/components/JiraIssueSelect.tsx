import SearchableSelect from './SearchableSelect';
import { useState, useEffect, useRef } from 'react';
import type { JiraIssueSummary } from '@extension/shared';

interface JiraIssueSelectProps {
  projectKey: string;
  selected: string;
  onChange: (issueKey: string) => void;
}

const ISSUE_KEY_RE = /^[A-Z][A-Z0-9]+-\d+$/;

export default function JiraIssueSelect({ projectKey, selected, onChange }: JiraIssueSelectProps) {
  const [issues, setIssues] = useState<JiraIssueSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [pasteKey, setPasteKey] = useState('');
  const [pasteError, setPasteError] = useState('');
  const [pasteValidating, setPasteValidating] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setPasteKey('');
    setPasteError('');
    if (!projectKey) {
      setIssues([]);
      return;
    }

    setLoading(true);
    setIssues([]);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const fetchRecent = async () => {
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
        const jql = encodeURIComponent(`project = ${projectKey} ORDER BY updated DESC`);
        const res = await fetch(
          `https://${jiraDomain}/rest/api/3/search/jql?jql=${jql}&fields=summary,issuetype&maxResults=50`,
          { headers, signal: controller.signal },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            issues?: Array<{ key: string; fields: { summary: string; issuetype?: { name?: string } } }>;
          };
          const list = (data.issues ?? []).map(i => ({
            key: i.key,
            summary: i.fields.summary,
            issueType: i.fields.issuetype?.name,
          }));
          setIssues(list);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          console.error('[VIR] Issue fetch error:', err);
        }
      } finally {
        setLoading(false);
      }
    };
    void fetchRecent();
    return () => controller.abort();
  }, [projectKey]);

  const applyPaste = async () => {
    const raw = pasteKey.trim().toUpperCase();
    if (!raw) return;
    if (!ISSUE_KEY_RE.test(raw)) {
      setPasteError('Expected format like PROJ-123.');
      return;
    }
    const prefix = raw.split('-')[0];
    if (prefix !== projectKey.toUpperCase()) {
      setPasteError(`Key belongs to "${prefix}", not the selected project "${projectKey}".`);
      return;
    }
    setPasteValidating(true);
    setPasteError('');
    try {
      const { jiraDomain, jiraEmail, jiraToken } = await chrome.storage.local.get([
        'jiraDomain',
        'jiraEmail',
        'jiraToken',
      ]);
      const auth = btoa(`${jiraEmail}:${jiraToken}`);
      const res = await fetch(
        `https://${jiraDomain}/rest/api/3/issue/${encodeURIComponent(raw)}?fields=summary,issuetype`,
        {
          headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
        },
      );
      if (!res.ok) {
        setPasteError('Issue not found.');
        return;
      }
      const data = (await res.json()) as {
        key: string;
        fields: { summary: string; issuetype?: { name?: string } };
      };
      const issue: JiraIssueSummary = {
        key: data.key,
        summary: data.fields.summary,
        issueType: data.fields.issuetype?.name,
      };
      setIssues(prev => (prev.some(i => i.key === issue.key) ? prev : [issue, ...prev]));
      onChange(issue.key);
      setPasteKey('');
    } catch {
      setPasteError('Could not look up that issue.');
    } finally {
      setPasteValidating(false);
    }
  };

  const options = [
    { value: '', label: 'Select an issue…' },
    ...issues.map(i => ({
      value: i.key,
      label: `${i.key} — ${i.summary}`,
      searchText: `${i.key} ${i.summary}`,
    })),
  ];

  return (
    <section className="jira-epic-select">
      <span className="jira-epic-select-label">Existing ticket</span>
      <div className="jira-epic-select-col">
        <SearchableSelect
          value={selected}
          onChange={onChange}
          options={options}
          placeholder={loading ? 'Loading recent tickets…' : 'Select an issue…'}
          loading={loading}
        />
      </div>

      <div className="jira-epic-select-create" style={{ marginTop: 6 }}>
        <div className="jira-epic-select-create-row">
          <input
            type="text"
            placeholder="Or paste a key like PROJ-123"
            value={pasteKey}
            disabled={pasteValidating}
            onChange={e => {
              setPasteKey(e.target.value);
              setPasteError('');
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void applyPaste();
              }
            }}
            className="jira-epic-select-input"
          />
          <button
            type="button"
            disabled={pasteValidating || !pasteKey.trim()}
            onClick={() => void applyPaste()}
            className={`jira-epic-select-create-btn ${pasteValidating || !pasteKey.trim() ? 'jira-epic-select-create-btn--disabled' : ''}`}>
            {pasteValidating ? 'Checking…' : 'Use'}
          </button>
        </div>
        {pasteError && <p className="jira-epic-select-error">{pasteError}</p>}
      </div>
    </section>
  );
}
