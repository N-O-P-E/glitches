// useEntitlement.ts
import { localActivation } from '@extension/shared';
import { useCallback, useEffect, useState } from 'react';
import type { Entitlement } from '../lib/backendClient';

type EntitlementState =
  | { status: 'loading' }
  | { status: 'loaded'; claims: Entitlement }
  | { status: 'error'; code: string; message: string };

type Cache = { claims: Entitlement; expiresAt: number };

const ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate';

const useEntitlement = () => {
  const [state, setState] = useState<EntitlementState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    setState({ status: 'loading' });

    const stored = (await chrome.storage.local.get([
      'auth.email',
      'auth.key',
      'auth.deviceId',
      'auth.entitlementCache',
    ])) as {
      'auth.email'?: string;
      'auth.key'?: string;
      'auth.deviceId'?: string;
      'auth.entitlementCache'?: Cache;
    };

    const email = stored['auth.email'];
    const key = stored['auth.key'];
    const deviceId = stored['auth.deviceId'];
    const cache = stored['auth.entitlementCache'];

    if (!email || !key || !deviceId) {
      setState({ status: 'error', code: 'not_activated', message: 'No credentials on device' });
      return;
    }

    if (cache && cache.expiresAt > Date.now()) {
      setState({ status: 'loaded', claims: cache.claims });
      return;
    }

    try {
      const local = localActivation(email, key, deviceId);
      const res = local
        ? undefined
        : await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email, key, deviceId }),
          });
      const json = local ?? (await res?.json());
      if (res && !res.ok) {
        setState({
          status: 'error',
          code: json.error ?? 'unknown',
          message: json.detail ?? json.error ?? 'Activation failed',
        });
        return;
      }
      await chrome.storage.local.set({
        'auth.jwt': json.token,
        'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
      });
      setState({ status: 'loaded', claims: json.claims });
    } catch (e) {
      setState({ status: 'error', code: 'network', message: String(e) });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Re-check entitlement whenever any auth key changes in storage. Without
  // this, signing out from the options page leaves the side panel rendered
  // with stale claims until the user manually reloads the panel — `Gate`
  // can't do its "redirect to welcome" fallback if it never notices the
  // sign-out. `AccountCard.handleSignOut` removes these exact keys.
  useEffect(() => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      const touched =
        'auth.email' in changes || 'auth.key' in changes || 'auth.jwt' in changes || 'auth.entitlementCache' in changes;
      if (touched) void refresh();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [refresh]);

  return { state, refresh };
};

export { useEntitlement };
export type { EntitlementState };
