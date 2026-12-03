/** Preferences belong to a hostname, independent of protocol, port, path, query or fragment. */
const getIssueDomain = (pageUrl: string): string => {
  try {
    return new URL(pageUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

const defaultIssueSettings = {
  selectedRepo: '',
  selectedBranch: '',
  selectedLabels: [] as string[],
  selectedAssignee: '',
  autoFixChecked: false,
  selectedJiraProject: '',
  selectedJiraEpic: '',
  jiraMode: 'create' as 'create' | 'comment',
  selectedJiraIssue: '',
  commentIncludeEnvironment: false,
  selectedIssueType: '',
  selectedJiraAssignee: '',
  selectedJiraPriority: '',
  selectedProductiveProject: '',
  selectedProductiveTaskList: '',
  selectedProductiveAssignee: '',
  githubEnabled: true,
  jiraEnabled: true,
  productiveEnabled: true,
};

type IssueSettings = typeof defaultIssueSettings;
type SettingsStorage = Pick<chrome.storage.StorageArea, 'get' | 'set'>;

const pickSettings = (raw: unknown): Partial<IssueSettings> => {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, unknown> = {};
  for (const [key, fallback] of Object.entries(defaultIssueSettings)) {
    const value = (raw as Record<string, unknown>)[key];
    if (Array.isArray(fallback)) {
      if (Array.isArray(value) && value.every(item => typeof item === 'string')) result[key] = value;
    } else if (typeof value === typeof fallback) {
      if (key !== 'jiraMode' || value === 'create' || value === 'comment') result[key] = value;
    }
  }
  return result as Partial<IssueSettings>;
};

/** One storage entry per domain avoids read/modify/write races between different sites. */
class DomainIssueSettings {
  readonly storageKey: string;
  private listeners = new Set<() => void>();
  private pending: Promise<void> = Promise.resolve();
  private loading?: Promise<void>;
  private snapshot = { settings: { ...defaultIssueSettings }, ready: false, error: '' };

  constructor(
    readonly domain: string,
    private storage: SettingsStorage,
  ) {
    this.storageKey = `createIssueDomainSettings:${domain}`;
  }

  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private emit() {
    this.listeners.forEach(listener => listener());
  }

  load(pageUrl: string): Promise<void> {
    return (this.loading ??= this.hydrate(pageUrl));
  }

  private async hydrate(pageUrl: string) {
    if (!this.domain) return;
    try {
      const stored = await this.storage.get([
        this.storageKey,
        'createIssueUrlPresets',
        'jiraProjectPresets',
        'connectorEnabledPresets',
        'selectedJiraProject',
        'selectedProductiveProject',
        'selectedProductiveTaskList',
        'autoFixSettings',
      ]);
      let settings: IssueSettings;
      if (stored[this.storageKey]) {
        settings = { ...defaultIssueSettings, ...pickSettings(stored[this.storageKey]) };
      } else {
        const url = new URL(pageUrl);
        const legacyKey = `${this.domain}${url.pathname.replace(/\/+$/, '') || '/'}`;
        const legacy = stored.createIssueUrlPresets ?? {};
        // Older versions saved empty entries for new paths. Prefer an actual saved repo.
        const currentPreset = pickSettings(legacy[legacyKey]);
        const repoPreset = currentPreset.selectedRepo
          ? currentPreset
          : (Object.entries(legacy).find(
              ([key, value]) => key.startsWith(`${this.domain}/`) && !!pickSettings(value).selectedRepo,
            )?.[1] ?? currentPreset);
        const connectors = stored.connectorEnabledPresets?.[this.domain];
        settings = {
          ...defaultIssueSettings,
          ...pickSettings({
            ...pickSettings(repoPreset),
            selectedJiraProject: stored.jiraProjectPresets?.[this.domain] ?? stored.selectedJiraProject,
            selectedProductiveProject: stored.selectedProductiveProject,
            selectedProductiveTaskList: stored.selectedProductiveTaskList,
            autoFixChecked: stored.autoFixSettings?.autoFixByDefault,
            githubEnabled: connectors?.github,
            jiraEnabled: connectors?.jira,
            productiveEnabled: connectors?.productive,
          }),
        };
        // Migrate once, including empty/false choices. Never import another site's global repo/branch.
      }
      await this.persist(settings);
      this.snapshot = { settings, ready: true, error: '' };
    } catch {
      this.snapshot = { ...this.snapshot, error: 'Could not load saved issue settings. Reopen the panel to retry.' };
    }
    this.emit();
  }

  update = (patch: Partial<IssueSettings>) => {
    if (!this.snapshot.ready) return;
    if (
      !this.snapshot.error &&
      Object.entries(patch).every(([key, value]) =>
        Object.is(this.snapshot.settings[key as keyof IssueSettings], value),
      )
    )
      return;
    const settings = { ...this.snapshot.settings, ...patch };
    this.snapshot = { settings, ready: true, error: '' };
    this.emit();
    // Start saving immediately. Serialize writes so a slower old write cannot replace a newer selection.
    this.pending = this.pending
      .then(() => this.persist(settings))
      .catch(() => {
        this.snapshot = {
          ...this.snapshot,
          error: 'Could not save issue settings. Please select your settings again.',
        };
        this.emit();
      });
  };

  private persist(settings: IssueSettings) {
    return this.storage.set({
      [this.storageKey]: settings,
      // Compatibility for the extension's existing issue lookup/defaults consumers.
      selectedRepo: settings.selectedRepo,
      selectedBranch: settings.selectedBranch,
      selectedJiraProject: settings.selectedJiraProject,
      selectedProductiveProject: settings.selectedProductiveProject,
      selectedProductiveTaskList: settings.selectedProductiveTaskList,
    });
  }

  flush = () => this.pending;
}

export { DomainIssueSettings, defaultIssueSettings, getIssueDomain };
export type { IssueSettings, SettingsStorage };
