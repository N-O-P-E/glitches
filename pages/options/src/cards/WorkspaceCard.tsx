import { FormField, Icon, SettingsCard, StatusDot } from '@extension/ui';
import { useEffect, useState } from 'react';
import type { WorkspaceRole } from '@extension/shared';

// Reads from cached entitlement JWT claims. Keeps this card independent of the
// side-panel hook so options can render without side-panel's auth state.
interface CachedClaims {
  plan: 'solo' | 'team' | 'enterprise' | 'personal' | 'agency' | 'key' | null;
  workspace_id: string | null;
  workspace_role: WorkspaceRole | null;
  workspace_site_name: string | null;
  workspace_plan_status: 'trialing' | 'active' | 'past_due' | 'canceled' | null;
  is_workspace_owner: boolean;
}

const CACHE_KEY = 'auth.entitlementCache';

const WorkspaceCard = () => {
  const [claims, setClaims] = useState<CachedClaims | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const load = () => {
      chrome.storage.local.get(CACHE_KEY).then(result => {
        const cached = result[CACHE_KEY] as { claims?: CachedClaims } | undefined;
        setClaims(cached?.claims ?? null);
        setLoaded(true);
      });
    };
    load();
    // Re-render when sign-in/out or a fresh entitlement lands — otherwise the card
    // keeps showing the previous user's state after switching Google accounts.
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (CACHE_KEY in changes) load();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const openAdminDashboard = () => {
    // Route in the same tab so the header/footer carry over without
    // fragmenting the user across multiple settings tabs.
    window.location.href = chrome.runtime.getURL('admin/index.html');
  };

  if (!loaded) return null;

  // Client role doesn't need the workspace card — their UI is already locked.
  if (claims?.workspace_role === 'client') return null;

  if (claims?.workspace_role === 'admin') {
    return (
      <section>
        <SettingsCard
          title="Workspace"
          status="green"
          headerRight={
            <span className="text-text-tertiary text-xs">
              {claims.workspace_site_name ?? 'Agency'}
              {claims.is_workspace_owner ? ' · owner' : ''}
            </span>
          }>
          <div className="card-section">
            <FormField
              label="Admin dashboard"
              subtitle="Manage members, invites, Jira connection, and billing for your workspace.">
              <button
                onClick={openAdminDashboard}
                className="flex cursor-pointer items-center justify-center gap-[var(--nope-space-sm)]"
                style={{
                  height: 32,
                  padding: '0 var(--nope-space-md)',
                  borderRadius: 'var(--nope-input-radius)',
                  background: 'var(--nope-text-primary)',
                  color: 'var(--nope-bg)',
                  border: 'none',
                  fontSize: 12,
                  fontWeight: 500,
                }}>
                <Icon name="settings" size="sm" />
                Open admin dashboard
              </button>
            </FormField>
          </div>
        </SettingsCard>
      </section>
    );
  }

  if (claims?.workspace_role === 'employee') {
    return (
      <section>
        <SettingsCard
          title="Workspace"
          status="green"
          headerRight={<span className="text-text-tertiary text-xs">{claims.workspace_site_name ?? 'Agency'}</span>}>
          <div className="card-section">
            <div className="flex items-center gap-[var(--nope-space-sm)]">
              <StatusDot status="green" />
              <span className="text-xs">
                You&apos;re on a company workspace. Jira is preconfigured to{' '}
                <strong>{claims.workspace_site_name}</strong>.
              </span>
            </div>
          </div>
        </SettingsCard>
      </section>
    );
  }

  // Team/Enterprise subscriber without a workspace yet — offer first-run setup.
  const isWorkspacePlan = claims?.plan === 'team' || claims?.plan === 'enterprise' || claims?.plan === 'agency';
  if (isWorkspacePlan && !claims?.workspace_role) {
    const tierLabel = claims?.plan === 'team' ? 'Team' : 'Enterprise';
    return (
      <section>
        <SettingsCard
          title="Workspace"
          status="orange"
          headerRight={<span className="text-text-tertiary text-xs">{tierLabel} · setup pending</span>}>
          <div className="card-section">
            <FormField
              label="Finish setting up your workspace"
              subtitle="Your Agency subscription is active. Name your workspace and connect Jira to start inviting members.">
              <button
                onClick={openAdminDashboard}
                className="flex cursor-pointer items-center justify-center gap-[var(--nope-space-sm)]"
                style={{
                  height: 32,
                  padding: '0 var(--nope-space-md)',
                  borderRadius: 'var(--nope-input-radius)',
                  background: 'var(--nope-text-primary)',
                  color: 'var(--nope-bg)',
                  border: 'none',
                  fontSize: 12,
                  fontWeight: 500,
                }}>
                <Icon name="settings" size="sm" />
                Create workspace
              </button>
            </FormField>
          </div>
        </SettingsCard>
      </section>
    );
  }

  // B2C user — no workspace. Placeholder info box about invite links.
  return (
    <section>
      <SettingsCard title="Workspace">
        <div className="card-section">
          <FormField
            label="Got an invite link?"
            subtitle="If your company uses Glitches, open the invite link they sent you — it'll set up everything automatically.">
            <span className="text-text-tertiary text-xxs block">Contact your admin if you need a fresh invite.</span>
          </FormField>
        </div>
      </SettingsCard>
    </section>
  );
};

export { WorkspaceCard };
