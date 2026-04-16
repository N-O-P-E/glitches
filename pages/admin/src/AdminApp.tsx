import { Dashboard } from './Dashboard';
import { FirstRunSetup } from './FirstRunSetup';
import { useWorkspace } from './lib/useWorkspace';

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

const AdminApp = () => {
  const { state, refresh } = useWorkspace();

  return (
    <div
      className="min-h-screen"
      style={{ background: 'var(--nope-bg)', color: 'var(--nope-text-primary)', padding: '40px 24px' }}>
      <div className="mx-auto" style={{ maxWidth: 720 }}>
        <header style={{ marginBottom: 32 }}>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Workspace admin</h1>
          <p className="text-text-tertiary" style={{ margin: '4px 0 0', fontSize: 13 }}>
            Manage your team, invites, and Jira connection.
          </p>
        </header>

        {state.phase === 'loading' && <StatusText>Loading workspace…</StatusText>}
        {state.phase === 'error' && <StatusText tone="error">{state.message}</StatusText>}
        {state.phase === 'signed-out' && (
          <StatusText>Open the extension side panel first and sign in with Google, then refresh this page.</StatusText>
        )}
        {state.phase === 'no-workspace' && <FirstRunSetup onCreated={refresh} />}
        {state.phase === 'ready' && <Dashboard config={state.config} onChange={refresh} />}
      </div>
    </div>
  );
};

export default AdminApp;
