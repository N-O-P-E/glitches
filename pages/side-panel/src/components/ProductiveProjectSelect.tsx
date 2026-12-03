// pages/side-panel/src/components/ProductiveProjectSelect.tsx
import SearchableSelect from './SearchableSelect';
import { useState, useEffect, useRef } from 'react';
import type { ProductiveProject } from '@extension/shared';

interface ProductiveProjectSelectProps {
  selected: string;
  onChange: (projectId: string) => void;
  error?: boolean;
}

export default function ProductiveProjectSelect({ selected, onChange, error = false }: ProductiveProjectSelectProps) {
  const [projects, setProjects] = useState<ProductiveProject[]>([]);
  const [loading, setLoading] = useState(true);
  const calledOnChange = useRef(false);

  const latest = useRef({ selected, onChange });
  latest.current = { selected, onChange };

  useEffect(() => {
    let cancelled = false;
    // Load cached projects first for instant render
    chrome.storage.local.get('productiveProjectList', result => {
      if (cancelled) return;
      const cached = result.productiveProjectList as ProductiveProject[] | undefined;
      if (cached && cached.length > 0) {
        setProjects(cached);
        setLoading(false);
      }
    });

    // Fetch fresh list from background
    chrome.runtime
      .sendMessage({ type: 'FETCH_PRODUCTIVE_PROJECTS' })
      .then((response: { success: boolean; projects?: ProductiveProject[] }) => {
        if (cancelled) return;
        if (response?.success && response.projects && response.projects.length > 0) {
          setProjects(response.projects);
          chrome.storage.local.set({ productiveProjectList: response.projects });
          // Auto-select first project if nothing selected yet
          if (!latest.current.selected && !calledOnChange.current) {
            calledOnChange.current = true;
            latest.current.onChange(response.projects[0].id);
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <SearchableSelect
      label="Project"
      value={selected}
      onChange={onChange}
      options={projects.map(p => ({ value: p.id, label: p.name }))}
      placeholder="Select project..."
      loading={loading && projects.length === 0}
      error={error}
    />
  );
}
