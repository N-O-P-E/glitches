import { workspaceApi } from './workspaceApi';
import { useEffect, useState, useCallback } from 'react';
import type { WorkspaceConfigResponse } from '@extension/shared';

type WorkspaceState =
  | { phase: 'loading' }
  | { phase: 'signed-out' }
  | { phase: 'no-workspace' } // authenticated, has agency plan, hasn't created workspace yet
  | { phase: 'ready'; config: WorkspaceConfigResponse }
  | { phase: 'error'; message: string };

const useWorkspace = () => {
  const [state, setState] = useState<WorkspaceState>({ phase: 'loading' });

  const refresh = useCallback(async () => {
    try {
      const config = await workspaceApi.config();
      if (!config.workspace) {
        setState({ phase: 'no-workspace' });
      } else {
        setState({ phase: 'ready', config });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('not_signed_in') || msg.toLowerCase().includes('missing google')) {
        setState({ phase: 'signed-out' });
      } else {
        setState({ phase: 'error', message: msg });
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { state, refresh };
};

export { useWorkspace };
export type { WorkspaceState };
