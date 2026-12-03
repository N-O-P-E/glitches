import { DomainIssueSettings, defaultIssueSettings, getIssueDomain } from './domainIssueSettings';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SettingsStorage } from './domainIssueSettings';

const memoryStorage = (initial: Record<string, unknown> = {}) => {
  const data = structuredClone(initial);
  const writes: Record<string, unknown>[] = [];
  const storage = {
    get: async () => structuredClone(data),
    set: async (values: Record<string, unknown>) => {
      writes.push(structuredClone(values));
      Object.assign(data, structuredClone(values));
    },
  } as unknown as SettingsStorage;
  return { data, writes, storage };
};

const open = async (url: string, storage: SettingsStorage) => {
  const store = new DomainIssueSettings(getIssueDomain(url), storage);
  await store.load(url);
  return store;
};

test('all issue preferences survive reopening on another path, protocol, port and query', async () => {
  const { storage } = memoryStorage();
  const settings = {
    ...defaultIssueSettings,
    selectedRepo: 'studio/website',
    selectedBranch: 'release',
    selectedLabels: ['bug', 'frontend'],
    selectedAssignee: 'teammate',
    autoFixChecked: true,
    selectedJiraProject: 'SITE',
    selectedJiraEpic: 'SITE-1',
    jiraMode: 'comment' as const,
    selectedJiraIssue: 'SITE-42',
    commentIncludeEnvironment: true,
    selectedIssueType: '7',
    selectedJiraAssignee: 'account-123',
    selectedJiraPriority: '3',
    selectedProductiveProject: '100',
    selectedProductiveTaskList: '200',
    selectedProductiveAssignee: '300',
    githubEnabled: false,
    jiraEnabled: false,
    productiveEnabled: false,
  };
  const first = await open('https://www.example.com/first', storage);
  first.update(settings);
  await first.flush();
  const second = await open('http://EXAMPLE.com:8080/other/path?query=1#fragment', storage);
  assert.deepEqual(second.getSnapshot().settings, settings);
});

test('different domains and subdomains keep independent selections', async () => {
  const { storage } = memoryStorage();
  const first = await open('https://example.com/one', storage);
  first.update({ selectedRepo: 'studio/one', selectedAssignee: 'alice' });
  const second = await open('https://other.com/two', storage);
  second.update({ selectedRepo: 'studio/two', selectedAssignee: 'bob' });
  await Promise.all([first.flush(), second.flush()]);
  assert.equal((await open('https://example.com/three', storage)).getSnapshot().settings.selectedRepo, 'studio/one');
  assert.equal((await open('https://other.com/three', storage)).getSnapshot().settings.selectedAssignee, 'bob');
  assert.equal((await open('https://app.example.com/three', storage)).getSnapshot().settings.selectedRepo, '');
});

test('cleared fields and disabled toggles persist, even if global defaults change', async () => {
  const { storage, data } = memoryStorage({ autoFixSettings: { autoFixByDefault: true } });
  const store = await open('https://example.com', storage);
  store.update({ selectedAssignee: 'alice', selectedLabels: ['bug'] });
  store.update({ selectedAssignee: '', selectedLabels: [], autoFixChecked: false, githubEnabled: false });
  await store.flush();
  data.selectedRepo = 'another/global-repo';
  const reopened = (await open('https://example.com/next', storage)).getSnapshot().settings;
  assert.equal(reopened.selectedAssignee, '');
  assert.deepEqual(reopened.selectedLabels, []);
  assert.equal(reopened.autoFixChecked, false);
  assert.equal(reopened.githubEnabled, false);
  assert.equal(reopened.selectedRepo, '');
});

test('migrates the current path preference and existing connector defaults once', async () => {
  const { storage, data } = memoryStorage({
    createIssueUrlPresets: {
      'example.com/old': { selectedRepo: 'studio/old', selectedBranch: 'main' },
      'example.com/current': { selectedRepo: 'studio/current', selectedBranch: 'develop' },
    },
    jiraProjectPresets: { 'example.com': 'SITE' },
    connectorEnabledPresets: { 'example.com': { github: false, jira: true, productive: false } },
    selectedProductiveProject: '100',
    selectedProductiveTaskList: '200',
  });
  const store = await open('https://example.com/current/?a=1', storage);
  assert.equal(store.getSnapshot().settings.selectedRepo, 'studio/current');
  assert.equal(store.getSnapshot().settings.selectedBranch, 'develop');
  assert.equal(store.getSnapshot().settings.selectedJiraProject, 'SITE');
  assert.equal(store.getSnapshot().settings.githubEnabled, false);
  store.update({ selectedBranch: 'release' });
  await store.flush();
  data.createIssueUrlPresets = {};
  assert.equal((await open('https://example.com/old', storage)).getSnapshot().settings.selectedBranch, 'release');
});

test('migrates from another saved path on the same exact domain when opening a new path', async () => {
  const { storage } = memoryStorage({
    createIssueUrlPresets: {
      'example.com/new': { selectedRepo: '', selectedBranch: '' },
      'example.com.evil/': { selectedRepo: 'wrong/repo' },
      'example.com/previous': { selectedRepo: 'studio/site', selectedBranch: 'staging' },
    },
  });
  const store = await open('https://example.com/new', storage);
  assert.equal(store.getSnapshot().settings.selectedRepo, 'studio/site');
  assert.equal(store.getSnapshot().settings.selectedBranch, 'staging');
});

test('does not overwrite stored preferences before asynchronous hydration completes', async () => {
  const { storage, data } = memoryStorage({
    'createIssueDomainSettings:example.com': { selectedRepo: 'studio/saved', selectedBranch: 'release' },
  });
  let resolve!: (value: Record<string, unknown>) => void;
  storage.get = (() =>
    new Promise<Record<string, unknown>>(r => {
      resolve = r;
    })) as SettingsStorage['get'];
  const store = new DomainIssueSettings('example.com', storage);
  const loading = store.load('https://example.com');
  store.update({ selectedRepo: '' });
  resolve(data);
  await loading;
  assert.equal(store.getSnapshot().settings.selectedRepo, 'studio/saved');
});

test('rapid changes are written in order and persist after the view unsubscribes', async () => {
  const { storage, data } = memoryStorage();
  const store = await open('https://example.com', storage);
  const unsubscribe = store.subscribe(() => {});
  const originalSet = storage.set;
  let finishFirst!: () => void;
  let first = true;
  storage.set = (async (values: Record<string, unknown>) => {
    if (first) {
      first = false;
      await new Promise<void>(resolve => {
        finishFirst = resolve;
      });
    }
    await originalSet(values);
  }) as SettingsStorage['set'];
  store.update({ selectedBranch: 'old' });
  store.update({ selectedBranch: 'new' });
  unsubscribe();
  await Promise.resolve();
  finishFirst();
  await store.flush();
  assert.equal((data[store.storageKey] as typeof defaultIssueSettings).selectedBranch, 'new');
});

test('malformed stored values fall back to valid defaults', async () => {
  const { storage } = memoryStorage({
    'createIssueDomainSettings:example.com': {
      selectedRepo: 42,
      selectedLabels: ['bug', 3],
      githubEnabled: 'false',
      jiraMode: 'invalid',
      selectedAssignee: 'alice',
    },
  });
  const store = await open('https://example.com', storage);
  assert.deepEqual(store.getSnapshot().settings, { ...defaultIssueSettings, selectedAssignee: 'alice' });
});

test('storage failures are surfaced and subsequent changes can save successfully', async () => {
  const { storage } = memoryStorage();
  const store = await open('https://example.com', storage);
  const originalSet = storage.set;
  storage.set = (async () => {
    throw new Error('Storage unavailable');
  }) as SettingsStorage['set'];
  store.update({ selectedAssignee: 'alice' });
  await store.flush();
  assert.match(store.getSnapshot().error, /Could not save/);
  storage.set = originalSet;
  store.update({ selectedAssignee: 'bob' });
  await store.flush();
  assert.equal(store.getSnapshot().error, '');
  assert.equal((await open('https://example.com', storage)).getSnapshot().settings.selectedAssignee, 'bob');
});

test('failed hydration never saves empty settings over existing data', async () => {
  const { storage, writes } = memoryStorage();
  storage.get = (async () => {
    throw new Error('Storage unavailable');
  }) as SettingsStorage['get'];
  const store = await open('https://example.com', storage);
  store.update({ selectedRepo: 'studio/site' });
  assert.equal(store.getSnapshot().ready, false);
  assert.match(store.getSnapshot().error, /Could not load/);
  assert.equal(writes.length, 0);
});

test('missing URL never reads or writes global preferences', async () => {
  const { storage, writes } = memoryStorage();
  const store = await open('', storage);
  store.update({ selectedRepo: 'studio/site' });
  assert.equal(getIssueDomain('invalid'), '');
  assert.equal(store.getSnapshot().ready, false);
  assert.equal(writes.length, 0);
});

test('reopening a domain restores the matching repo for existing extension consumers', async () => {
  const { storage, data } = memoryStorage({
    selectedRepo: 'studio/other-domain',
    selectedBranch: 'main',
    'createIssueDomainSettings:example.com': { selectedRepo: 'studio/site', selectedBranch: 'release' },
  });
  await open('https://example.com/any/path', storage);
  assert.equal(data.selectedRepo, 'studio/site');
  assert.equal(data.selectedBranch, 'release');
});
