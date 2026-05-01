import SearchableSelect from './SearchableSelect';
import { useState, useEffect, useRef } from 'react';
import type { JiraIssueSummary } from '@extension/shared';

interface JiraIssueSelectProps {
  projectKey: string;
  selected: string;
  onChange: (issueKey: string) => void;
  error?: boolean;
}

export default function JiraIssueSelect({ projectKey, selected, onChange, error = false }: JiraIssueSelectProps) {
  const [issues, setIssues] = useState<JiraIssueSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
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
          error={error}
        />
      </div>
    </section>
  );
}
