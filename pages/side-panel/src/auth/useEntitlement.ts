// useEntitlement.ts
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
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, key, deviceId }),
      });
      const json = await res.json();
      if (!res.ok) {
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

  return { state, refresh };
};

export { useEntitlement };
export type { EntitlementState };
