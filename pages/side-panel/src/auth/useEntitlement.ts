// useEntitlement.ts
import { getOrCreateDeviceId } from './deviceId';
import { fetchEntitlement } from '../lib/backendClient';
import { useCallback, useEffect, useState } from 'react';
import type { Entitlement } from '../lib/backendClient';

const CACHE_KEY = 'auth.entitlementCache';
type Cache = { token: string; claims: Entitlement; expiresAt: number };

export type EntitlementState =
  | { status: 'loading' }
  | { status: 'loaded'; claims: Entitlement }
  | { status: 'error'; code?: string; message: string };

export const useEntitlement = (googleAccessToken: string | null) => {
  const [state, setState] = useState<EntitlementState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    if (!googleAccessToken) {
      setState({ status: 'loading' });
      return;
    }
    const cached = (await chrome.storage.local.get(CACHE_KEY))[CACHE_KEY] as Cache | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      setState({ status: 'loaded', claims: cached.claims });
      return;
    }
    try {
      const deviceId = await getOrCreateDeviceId();
      const { token, claims, expiresIn } = await fetchEntitlement({ googleAccessToken, deviceId });
      const next: Cache = { token, claims, expiresAt: Date.now() + expiresIn * 1000 };
      await chrome.storage.local.set({ [CACHE_KEY]: next });
      setState({ status: 'loaded', claims });
    } catch (e) {
      const err = e as { code?: string; message: string };
      setState({ status: 'error', code: err.code, message: err.message });
    }
  }, [googleAccessToken]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { state, refresh };
};
