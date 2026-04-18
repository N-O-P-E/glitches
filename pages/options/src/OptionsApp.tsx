import { AboutCard } from './cards/AboutCard';
import { AccountCard } from './cards/AccountCard';
import { AutoFixCard } from './cards/AutoFixCard';
import { GitHubCard } from './cards/GitHubCard';
import { JiraCard } from './cards/JiraCard';
import { ProductiveCard } from './cards/ProductiveCard';
import { ThemeCard } from './cards/ThemeCard';
import { WorkspaceCard } from './cards/WorkspaceCard';
import { DotGridBackground } from './components/DotGridBackground';
import { useRef, useState, useEffect } from 'react';

export default function OptionsApp() {
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);

  const accountRef = useRef<HTMLElement>(null);
  const githubRef = useRef<HTMLElement>(null);
  const jiraRef = useRef<HTMLElement>(null);
  const productiveRef = useRef<HTMLElement>(null);
  const appearanceRef = useRef<HTMLElement>(null);
  const autofixRef = useRef<HTMLElement>(null);
  const aboutRef = useRef<HTMLElement>(null);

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
      about: aboutRef,
    };
    const ref = refs[section];
    if (ref?.current) setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [section]);

  const version = chrome.runtime.getManifest().version;

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />
      <div className="relative z-[1] mx-auto max-w-5xl px-6 py-12">
        {/* Page header */}
        <div className="fade-slide-in mb-[var(--nope-space-2xl)] flex flex-col items-center text-center">
          <div
            className="border-border bg-bg-secondary mb-[var(--nope-space-lg)] flex h-10 w-10 items-center justify-center rounded-[var(--nope-radius-md)]"
            style={{ borderWidth: 1 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-text-primary">
              <path
                d="M7.878 5.21415L7.17474 5.05186C6.58003 4.91462 5.95657 5.09343 5.525 5.525C5.09343 5.95657 4.91462 6.58003 5.05186 7.17474L5.21415 7.878C5.40122 8.6886 5.06696 9.53036 4.37477 9.99182L3.51965 10.5619C3.03881 10.8825 2.75 11.4221 2.75 12C2.75 12.5779 3.03881 13.1175 3.51965 13.4381L4.37477 14.0082C5.06696 14.4696 5.40122 15.3114 5.21415 16.122L5.05186 16.8253C4.91462 17.42 5.09343 18.0434 5.525 18.475C5.95657 18.9066 6.58003 19.0854 7.17474 18.9481L7.878 18.7858C8.6886 18.5988 9.53036 18.933 9.99182 19.6252L10.5619 20.4804C10.8825 20.9612 11.4221 21.25 12 21.25C12.5779 21.25 13.1175 20.9612 13.4381 20.4804L14.0082 19.6252C14.4696 18.933 15.3114 18.5988 16.122 18.7858L16.8253 18.9481C17.42 19.0854 18.0434 18.9066 18.475 18.475C18.9066 18.0434 19.0854 17.42 18.9481 16.8253L18.7858 16.122C18.5988 15.3114 18.933 14.4696 19.6252 14.0082L20.4804 13.4381C20.9612 13.1175 21.25 12.5779 21.25 12C21.25 11.4221 20.9612 10.8825 20.4804 10.5619L19.6252 9.99182C18.933 9.53036 18.5988 8.6886 18.7858 7.878L18.9481 7.17473C19.0854 6.58003 18.9066 5.95657 18.475 5.525C18.0434 5.09343 17.42 4.91462 16.8253 5.05186L16.122 5.21415C15.3114 5.40122 14.4696 5.06696 14.0082 4.37477L13.4381 3.51965C13.1175 3.03881 12.5779 2.75 12 2.75C11.4221 2.75 10.8825 3.03881 10.5619 3.51965L9.99182 4.37477C9.53036 5.06696 8.6886 5.40122 7.878 5.21415Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M14.75 12C14.75 13.5188 13.5188 14.75 12 14.75C10.4812 14.75 9.25 13.5188 9.25 12C9.25 10.4812 10.4812 9.25 12 9.25C13.5188 9.25 14.75 10.4812 14.75 12Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
            Manage your connections, appearance, and preferences.
          </p>
        </div>

        <div className="fade-slide-in grid grid-cols-3 items-start gap-[var(--nope-space-xl)]">
          <AccountCard ref={accountRef} />
          <GitHubCard ref={githubRef} onReposChange={setSelectedRepos} />
          <JiraCard ref={jiraRef} />
          <ProductiveCard ref={productiveRef} />
          <ThemeCard ref={appearanceRef} />
          <AutoFixCard
            ref={autofixRef}
            className="col-span-2"
            style={{ gridColumn: 'span 2' }}
            selectedRepos={selectedRepos}
          />
          <WorkspaceCard />
          <AboutCard ref={aboutRef} className="col-span-3" version={version} />
        </div>
      </div>
    </div>
  );
}
