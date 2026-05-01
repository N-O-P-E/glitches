import { AccountCard } from './cards/AccountCard';
import { AutoFixCard } from './cards/AutoFixCard';
import { GitHubCard } from './cards/GitHubCard';
import { JiraCard } from './cards/JiraCard';
import { ProductiveCard } from './cards/ProductiveCard';
import { ThemeCard } from './cards/ThemeCard';
import { WorkspaceCard } from './cards/WorkspaceCard';
import { DotGridBackground } from './components/DotGridBackground';
import { Footer } from './components/Footer';
import { GreetingHeader } from './components/GreetingHeader';
import { useRef, useState, useEffect } from 'react';

const SectionHeading = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <div className="flex flex-col gap-[2px]">
    <span className="text-text-primary text-xs font-semibold uppercase tracking-[0.1em]">{title}</span>
    <span className="text-text-tertiary text-xxs leading-relaxed">{subtitle}</span>
  </div>
);

type ConnectorKey = 'github' | 'jira' | 'productive';

export default function OptionsApp() {
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);
  // Connection status per connector — drives the connected-first sort below.
  // Storage keys are the same the individual cards already read, so we just
  // subscribe to their writes and re-derive instead of duplicating logic.
  const [connections, setConnections] = useState<Record<ConnectorKey, boolean>>({
    github: false,
    jira: false,
    productive: false,
  });

  const accountRef = useRef<HTMLElement>(null);
  const githubRef = useRef<HTMLElement>(null);
  const jiraRef = useRef<HTMLElement>(null);
  const productiveRef = useRef<HTMLElement>(null);
  const appearanceRef = useRef<HTMLElement>(null);
  const autofixRef = useRef<HTMLElement>(null);

  const section = new URLSearchParams(window.location.search).get('section') ?? undefined;

  useEffect(() => {
    const STORAGE_KEYS = [
      'githubPat',
      'jiraDomain',
      'jiraEmail',
      'jiraToken',
      'productiveApiToken',
      'productiveOrgId',
    ] as const;

    const compute = (snapshot: Partial<Record<(typeof STORAGE_KEYS)[number], unknown>>) => ({
      github: typeof snapshot.githubPat === 'string' && snapshot.githubPat.length > 0,
      jira:
        typeof snapshot.jiraDomain === 'string' &&
        typeof snapshot.jiraEmail === 'string' &&
        typeof snapshot.jiraToken === 'string' &&
        snapshot.jiraDomain.length > 0 &&
        snapshot.jiraEmail.length > 0 &&
        snapshot.jiraToken.length > 0,
      productive:
        typeof snapshot.productiveApiToken === 'string' &&
        typeof snapshot.productiveOrgId === 'string' &&
        snapshot.productiveApiToken.length > 0 &&
        snapshot.productiveOrgId.length > 0,
    });

    chrome.storage.local.get([...STORAGE_KEYS], result => setConnections(compute(result)));

    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      if (!STORAGE_KEYS.some(k => k in changes)) return;
      chrome.storage.local.get([...STORAGE_KEYS], result => setConnections(compute(result)));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  useEffect(() => {
    if (!section) return;
    const refs: Record<string, React.RefObject<HTMLElement | null>> = {
      account: accountRef,
      github: githubRef,
      token: githubRef,
      repos: autofixRef,
      jira: jiraRef,
      productive: productiveRef,
      theme: appearanceRef,
      appearance: appearanceRef,
      autofix: autofixRef,
    };
    const ref = refs[section];
    if (ref?.current) setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [section]);

  // Connector cards in declared order; sort pushes connected ones to the top
  // while keeping the relative order within each group stable.
  const connectorOrder: ConnectorKey[] = ['github', 'jira', 'productive'];
  const sortedConnectors = [...connectorOrder].sort((a, b) => Number(connections[b]) - Number(connections[a]));

  const renderConnector = (key: ConnectorKey) => {
    if (key === 'github') {
      return (
        <GitHubCard key="github" ref={githubRef} onReposChange={setSelectedRepos}>
          <AutoFixCard ref={autofixRef} selectedRepos={selectedRepos} embedded />
        </GitHubCard>
      );
    }
    if (key === 'jira') return <JiraCard key="jira" ref={jiraRef} />;
    return <ProductiveCard key="productive" ref={productiveRef} />;
  };

  return (
    <div className="bg-bg relative min-h-screen font-sans" style={{ paddingBottom: 72 }}>
      <DotGridBackground />
      <div className="relative z-[1] mx-auto max-w-5xl px-6 pb-6 pt-12">
        <GreetingHeader />

        {/* Two-column settings layout. Left column groups every connector
            (GitHub, Jira, Productive, Auto-fix); right column holds
            account, appearance, and workspace. */}
        <div className="fade-slide-in flex flex-col gap-[var(--nope-space-xl)]">
          <div
            className="grid items-start gap-[var(--nope-space-xl)]"
            style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
            <div className="flex flex-col gap-[var(--nope-space-xl)]">
              <SectionHeading title="Connections" subtitle="Wire up the places your issues land." />
              {/* GitHub + Auto-fix share ONE SettingsCard — AutoFixCard
                  renders with `embedded` so its outer border is dropped
                  and its header sits directly on GitHub's content as a
                  divided sub-section. One visual unit, one border.
                  Connected connectors float to the top; non-connected
                  always sink to the bottom. */}
              {sortedConnectors.map(renderConnector)}
            </div>
            <div className="flex flex-col gap-[var(--nope-space-xl)]">
              <SectionHeading title="Account & appearance" subtitle="Who you are, how it looks." />
              <AccountCard ref={accountRef} />
              <ThemeCard ref={appearanceRef} />
              <WorkspaceCard />
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
