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

export default function OptionsApp() {
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);

  const accountRef = useRef<HTMLElement>(null);
  const githubRef = useRef<HTMLElement>(null);
  const jiraRef = useRef<HTMLElement>(null);
  const productiveRef = useRef<HTMLElement>(null);
  const appearanceRef = useRef<HTMLElement>(null);
  const autofixRef = useRef<HTMLElement>(null);

  const section = new URLSearchParams(window.location.search).get('section') ?? undefined;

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
              {/* GitHub + Auto-fix stack with a tighter gap than the rest
                  of the column, so proximity groups them as one logical
                  unit (Auto-fix requires the GitHub token + borrows its
                  repo list) while Jira / Productive remain clearly
                  separate connectors below. */}
              <div className="flex flex-col gap-[var(--nope-space-md)]">
                <GitHubCard ref={githubRef} onReposChange={setSelectedRepos} />
                <AutoFixCard ref={autofixRef} selectedRepos={selectedRepos} />
              </div>
              <JiraCard ref={jiraRef} />
              <ProductiveCard ref={productiveRef} />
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
