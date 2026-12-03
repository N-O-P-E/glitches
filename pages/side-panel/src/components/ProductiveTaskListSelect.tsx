// pages/side-panel/src/components/ProductiveTaskListSelect.tsx
import SearchableSelect from './SearchableSelect';
import { useState, useEffect, useRef } from 'react';
import type { ProductiveTaskList } from '@extension/shared';

interface ProductiveTaskListSelectProps {
  projectId: string;
  selected: string;
  onChange: (taskListId: string) => void;
  error?: boolean;
}

export default function ProductiveTaskListSelect({
  projectId,
  selected,
  onChange,
  error = false,
}: ProductiveTaskListSelectProps) {
  const [taskLists, setTaskLists] = useState<ProductiveTaskList[]>([]);
  const [loading, setLoading] = useState(false);

  const latest = useRef({ selected, onChange });
  latest.current = { selected, onChange };

  useEffect(() => {
    let cancelled = false;
    if (!projectId) {
      setTaskLists([]);
      return;
    }
    setLoading(true);
    setTaskLists([]);
    chrome.runtime
      .sendMessage({ type: 'FETCH_PRODUCTIVE_TASK_LISTS', payload: { projectId } })
      .then((response: { success: boolean; taskLists?: ProductiveTaskList[] }) => {
        if (cancelled) return;
        if (response?.success && response.taskLists) {
          setTaskLists(response.taskLists);
          // Auto-select first task list if nothing selected
          if (!latest.current.selected && response.taskLists.length > 0) {
            latest.current.onChange(response.taskLists[0].id);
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
  }, [projectId]);

  return (
    <SearchableSelect
      label="Task List"
      value={selected}
      onChange={onChange}
      options={taskLists.map(tl => ({ value: tl.id, label: tl.name }))}
      placeholder={projectId ? 'Select task list...' : 'Select a project first'}
      loading={loading}
      disabled={!projectId}
      error={error}
    />
  );
}
