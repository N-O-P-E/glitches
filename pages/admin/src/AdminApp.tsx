import { Footer } from './components/Footer';
import { GreetingHeader } from './components/GreetingHeader';
import { Dashboard } from './Dashboard';
import { FirstRunSetup } from './FirstRunSetup';
import { useWorkspace } from './lib/useWorkspace';
import { DotGridBackground } from '@extension/ui';

const StatusText = ({ children, tone }: { children: React.ReactNode; tone?: 'error' }) => (
  <div
    style={{
      padding: 20,
      borderRadius: 12,
      background: 'var(--nope-input-bg)',
      border: '1px solid var(--nope-input-border)',
      color: tone === 'error' ? 'var(--nope-accent-red)' : 'var(--nope-text-secondary)',
      fontSize: 13,
    }}>
    {children}
  </div>
);

const goBackToSettings = () => {
  window.location.href = chrome.runtime.getURL('options/index.html');
};

const AdminApp = () => {
  const { state, refresh } = useWorkspace();

  return (
    <div className="relative min-h-screen bg-bg font-sans" style={{ paddingBottom: 72 }}>
      <DotGridBackground />
      <div className="relative z-[1] mx-auto max-w-5xl px-6 pb-6 pt-12">
        <button
          onClick={goBackToSettings}
          className="mb-[var(--nope-space-md)] inline-flex cursor-pointer items-center gap-[6px] border-none bg-transparent px-0"
          style={{ color: 'var(--nope-text-tertiary)', fontSize: 12 }}
          onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.color = 'var(--nope-text-primary)')}
          onMouseLeave={e => ((e.currentTarget as HTMLButtonElement).style.color = 'var(--nope-text-tertiary)')}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M14 6l-6 6 6 6"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back to settings
        </button>

        <GreetingHeader />

        <section
          className="fade-slide-in"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--nope-space-xl)',
            maxWidth: 720,
          }}>
          <div className="flex flex-col gap-[2px]">
            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-text-primary">Workspace admin</span>
            <span className="text-xxs leading-relaxed text-text-tertiary">
              Manage your team, invites, and Jira connection.
            </span>
          </div>

          {state.phase === 'loading' && <StatusText>Loading workspace…</StatusText>}
          {state.phase === 'error' && <StatusText tone="error">{state.message}</StatusText>}
          {state.phase === 'signed-out' && (
            <StatusText>
              Open the extension side panel first and sign in with Google, then refresh this page.
            </StatusText>
          )}
          {state.phase === 'no-workspace' && <FirstRunSetup onCreated={refresh} />}
          {state.phase === 'ready' && <Dashboard config={state.config} onChange={refresh} />}
        </section>
      </div>
      <Footer />
    </div>
  );
};

export default AdminApp;
