import { DomainIssueSettings, getIssueDomain, defaultIssueSettings } from './domainIssueSettings';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { IssueSettings } from './domainIssueSettings';
import type { SetStateAction } from 'react';

type Setters = {
  [K in keyof IssueSettings as `set${Capitalize<K>}`]: (value: SetStateAction<IssueSettings[K]>) => void;
};

const useDomainIssueSettings = (pageUrl: string) => {
  const domain = getIssueDomain(pageUrl);
  const store = useMemo(() => new DomainIssueSettings(domain, chrome.storage.local), [domain]);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useEffect(() => {
    void store.load(pageUrl);
  }, [store, pageUrl]);
  const setters = useMemo(() => {
    const result: Record<string, (value: unknown) => void> = {};
    for (const key of Object.keys(defaultIssueSettings) as (keyof IssueSettings)[]) {
      result[`set${key[0].toUpperCase()}${key.slice(1)}`] = value => {
        const current = store.getSnapshot().settings[key];
        store.update({ [key]: typeof value === 'function' ? value(current) : value });
      };
    }
    return result as Setters;
  }, [store]);
  return {
    ...snapshot.settings,
    ...setters,
    settingsReady: snapshot.ready,
    settingsError: snapshot.error,
    updateSettings: store.update,
  };
};

export { useDomainIssueSettings };
