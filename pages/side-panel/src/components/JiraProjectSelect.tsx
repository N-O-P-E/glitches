import SearchableSelect from './SearchableSelect';
import { useState, useEffect, useRef } from 'react';
import type { JiraProject } from '@extension/shared';

interface JiraProjectSelectProps {
  selected: string;
  onChange: (projectKey: string) => void;
}

export default function JiraProjectSelect({ selected, onChange }: JiraProjectSelectProps) {
  const [projects, setProjects] = useState<JiraProject[]>([]);
  const [loading, setLoading] = useState(true);
  // Track whether the parent has provided a meaningful selection via props or storage
  const initialSelectedRef = useRef(selected);

  useEffect(() => {
    // Update ref if parent provides a non-empty value later (e.g. from storage)
    if (selected) {
      initialSelectedRef.current = selected;
    }
  }, [selected]);

  useEffect(() => {
    // Load cached projects first
    chrome.storage.local.get('jiraProjectList', result => {
      const cached: JiraProject[] | undefined = result.jiraProjectList;
      if (cached && cached.length > 0) {
        setProjects(cached);
        setLoading(false);
        // Only auto-select if neither the parent nor storage has set a value
        if (!initialSelectedRef.current && !selected) {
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
          // Only auto-select if neither the parent nor storage has set a value
          if (!initialSelectedRef.current && !selected) {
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

  const options = projects.map(p => ({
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
    />
  );
}
