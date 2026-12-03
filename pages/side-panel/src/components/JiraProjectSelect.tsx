import SearchableSelect from './SearchableSelect';
import { useState, useEffect, useRef } from 'react';
import type { JiraProject } from '@extension/shared';

interface JiraProjectSelectProps {
  selected: string;
  onChange: (projectKey: string) => void;
  error?: boolean;
}

const sortJiraProjects = (list: JiraProject[]) =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

export default function JiraProjectSelect({ selected, onChange, error = false }: JiraProjectSelectProps) {
  const [projects, setProjects] = useState<JiraProject[]>([]);
  const [loading, setLoading] = useState(true);
  const latest = useRef({ selected, onChange });
  latest.current = { selected, onChange };

  useEffect(() => {
    let cancelled = false;
    // Load cached projects first
    chrome.storage.local.get('jiraProjectList', result => {
      if (cancelled) return;
      const cached: JiraProject[] | undefined = result.jiraProjectList;
      if (cached && cached.length > 0) {
        const sorted = sortJiraProjects(cached);
        setProjects(sorted);
        setLoading(false);
        // Only auto-select if neither the parent nor storage has set a value
        if (!latest.current.selected) {
          latest.current.selected = sorted[0].key;
          latest.current.onChange(sorted[0].key);
        }
      }
    });

    // Fetch fresh list
    chrome.runtime
      .sendMessage({ type: 'FETCH_JIRA_PROJECTS' })
      .then((response: { success: boolean; projects?: JiraProject[] }) => {
        if (cancelled) return;
        if (response?.success && response.projects && response.projects.length > 0) {
          const sorted = sortJiraProjects(response.projects);
          setProjects(sorted);
          chrome.storage.local.set({ jiraProjectList: sorted });
          setLoading(false);
          // Only auto-select if neither the parent nor storage has set a value
          if (!latest.current.selected) {
            latest.current.selected = sorted[0].key;
            latest.current.onChange(sorted[0].key);
          }
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const options = sortJiraProjects(projects).map(p => ({
    value: p.key,
    label: `${p.name} (${p.key})`,
  }));

  return (
    <SearchableSelect
      label="Project"
      value={selected}
      onChange={onChange}
      options={options}
      placeholder="Select a project"
      loading={loading && projects.length === 0}
      error={error}
    />
  );
}
