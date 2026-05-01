import StatusDot from '../components/StatusDot';
import TokenInput from '../components/TokenInput';
import { useEffect, useState } from 'react';

interface ConnectStepProps {
  selectedPlatforms: string[];
  workspaceJiraPreconfigured: boolean;
  onNext: () => void;
  onBack: () => void;
}

const inlineCode = 'code-inline';

// Shared className for every "Connect" action button on this step.
// Kept in sync with TokenInput's button so GitHub, Auto-fix, Jira, and
// Productive all render identical affordances (height, radius, padding,
// weight). Previously Auto-fix and Productive used `.btn.btn-primary`
// from global.css — that class ships a different height and a pill
// radius, which produced the inconsistency visible in the screenshot.
const CONNECT_BUTTON_CLASS =
  'bg-text-primary text-bg h-8 cursor-pointer rounded-[var(--nope-radius-md)] px-[var(--nope-space-lg)] text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50';

// Shared status-pill used in every connector section header.
const StatusPill = ({ connected }: { connected: boolean }) => (
  <span
    className="ml-auto flex items-center gap-1.5"
    style={{ color: connected ? 'var(--nope-accent-green)' : 'var(--nope-text-tertiary)' }}>
    <span
      aria-hidden
      style={{
        width: 7,
        height: 7,
        borderRadius: 999,
        background: connected ? 'var(--nope-accent-green)' : 'var(--nope-border)',
        boxShadow: connected ? '0 0 6px var(--nope-accent-green)' : 'none',
      }}
    />
    <span className="text-sm">{connected ? 'Connected' : 'Not connected'}</span>
  </span>
);

// ------------------------------------------------------------
// GitHub section — token paste only. Auto-fix lives in its own sibling
// card (AutoFixSection) so the two read as side-by-side setup panels on
// the wider connect step, matching the settings-page layout.
// ------------------------------------------------------------
const GitHubSection = () => {
  const [connected, setConnected] = useState(false);
  const [existingInfo, setExistingInfo] = useState<
    { username: string; maskedToken: string; detail: string } | undefined
  >();

  const validateToken = (token: string) =>
    new Promise<{ success: boolean; login?: string; error?: string }>(resolve => {
      chrome.runtime.sendMessage({ type: 'VALIDATE_TOKEN', payload: { token } }, response => {
        if (chrome.runtime.lastError) {
          resolve({ success: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response as { success: boolean; login?: string; error?: string });
      });
    });

  useEffect(() => {
    (async () => {
      const current = await new Promise<{ connected: boolean; login?: string }>(resolve => {
        chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, response => {
          if (chrome.runtime.lastError) {
            resolve({ connected: false });
            return;
          }
          resolve((response as { connected: boolean; login?: string } | undefined) ?? { connected: false });
        });
      });
      if (current.connected) {
        // Read the raw PAT directly so the input can render the same
        // `ghp_····XXXX` mask shape as the post-connect TokenInput state,
        // instead of a generic "Stored in extension" placeholder.
        const { githubPat } = await chrome.storage.local.get('githubPat');
        const pat = typeof githubPat === 'string' ? githubPat : '';
        setExistingInfo({
          username: current.login ?? 'Connected',
          maskedToken: pat ? `${pat.slice(0, 4)}····${pat.slice(-4)}` : '',
          detail: 'repo scope',
        });
        setConnected(true);
      }
    })();
  }, []);

  const handleConnect = async (token: string) => {
    const result = await validateToken(token);
    if (result.success) {
      await chrome.storage.local.remove(['githubToken']);
      return { success: true, username: result.login ?? 'Connected', detail: 'repo scope' };
    }
    return { success: false, error: result.error ?? 'Invalid or expired token' };
  };

  return (
    <section
      className="border-border bg-bg flex h-full flex-col overflow-hidden rounded-[var(--nope-card-radius)] border"
      aria-label="GitHub setup">
      <header className="border-border flex items-center gap-[var(--nope-space-sm)] border-b p-[var(--nope-card-padding)]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className="text-text-primary">
          <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
        </svg>
        <span className="text-text-primary text-sm font-semibold">GitHub</span>
        <StatusPill connected={connected} />
      </header>

      <div className="flex-1 p-[var(--nope-card-padding)]">
        <span className="text-text-primary mb-0.5 block text-sm font-medium">Personal Access Token</span>
        <span className="text-text-tertiary mb-[var(--nope-space-sm)] block text-sm leading-relaxed">
          Create one at{' '}
          <a
            href="https://github.com/settings/tokens"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline underline-offset-2">
            github.com/settings/tokens
          </a>{' '}
          with the <span className={inlineCode}>repo</span> scope.
        </span>
        <TokenInput
          placeholder="ghp_xxxxxxxxxxxx"
          onConnect={handleConnect}
          onConnected={() => setConnected(true)}
          connectedInfo={existingInfo}
        />
      </div>
    </section>
  );
};

// ------------------------------------------------------------
// Auto-fix section — sits next to GitHubSection as a sibling card. Requires
// an Anthropic API key; full repo-mapping + workflow YAML live in Settings.
// ------------------------------------------------------------
const AutoFixSection = () => {
  const [anthropicKey, setAnthropicKey] = useState('');
  const [anthropicKeyMasked, setAnthropicKeyMasked] = useState('');
  const [anthropicStatus, setAnthropicStatus] = useState<'idle' | 'validating' | 'valid' | 'invalid'>('idle');
  // Anthropic's regular API doesn't return a user-facing org NAME (that lives
  // behind the Admin API). It does return an `anthropic-organization-id`
  // response header — a UUID. We persist it for parity with the GitHub
  // identity row, but render a friendly label as the headline.
  const [orgId, setOrgId] = useState('');

  const isConnected = anthropicStatus === 'valid';

  useEffect(() => {
    chrome.storage.local.get('autoFixSettings', result => {
      const existing = result.autoFixSettings as { anthropicApiKey?: string; anthropicOrgId?: string } | undefined;
      if (existing?.anthropicApiKey) {
        setAnthropicKey(existing.anthropicApiKey);
        setAnthropicKeyMasked(`${existing.anthropicApiKey.slice(0, 7)}····${existing.anthropicApiKey.slice(-4)}`);
        setAnthropicStatus('valid');
        if (existing.anthropicOrgId) setOrgId(existing.anthropicOrgId);
      }
    });
  }, []);

  const validateAnthropic = async () => {
    if (!anthropicKey.trim()) return;
    setAnthropicStatus('validating');
    try {
      const res = await fetch('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': anthropicKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
      });
      if (res.ok) {
        const k = anthropicKey.trim();
        const org = res.headers.get('anthropic-organization-id') ?? '';
        setAnthropicStatus('valid');
        setAnthropicKeyMasked(`${k.slice(0, 7)}····${k.slice(-4)}`);
        setOrgId(org);
        chrome.storage.local.set({
          autoFixSettings: { enabled: true, anthropicApiKey: k, anthropicOrgId: org },
        });
      } else {
        setAnthropicStatus('invalid');
      }
    } catch {
      setAnthropicStatus('invalid');
    }
  };

  const handleChange = () => {
    setAnthropicStatus('idle');
    setAnthropicKey('');
    setAnthropicKeyMasked('');
    setOrgId('');
  };

  return (
    <section
      className="border-border bg-bg flex h-full flex-col overflow-hidden rounded-[var(--nope-card-radius)] border"
      aria-label="Auto-fix setup">
      <header className="border-border flex items-center gap-[var(--nope-space-sm)] border-b p-[var(--nope-card-padding)]">
        {/* Claude Code "tools" mark — orange silhouette with two inset blocks.
            Matches the welcome-page AutoFixIcon and the marketing site. */}
        <svg width="28" height="18.67" viewBox="0 0 60 40" fill="none" aria-hidden="true">
          <path
            d="M49.729 9.9458H59.6748V19.8916H49.729V39.7832H45.0876V29.1743H39.7832V39.7832H35.1418V29.1743H24.533V39.7832H19.8916V29.1743H14.5872L14.5872 39.7832H9.9458L9.9458 19.8916H0L0 9.9458H9.9458V0L49.729 0V9.9458Z"
            fill="#DB7858"
          />
          <path d="M19.8916 9.9458H14.5872V4.64137L19.8916 4.64137V9.9458Z" fill="#0B0002" />
          <path d="M45.0876 9.9458H39.7832V4.64137H45.0876V9.9458Z" fill="#0B0002" />
        </svg>
        <span className="text-text-primary text-sm font-semibold">Auto-fix with Claude Code</span>
        {isConnected ? <StatusPill connected /> : <span className="text-text-tertiary ml-auto text-sm">Optional</span>}
      </header>

      <div className="flex-1 p-[var(--nope-card-padding)]">
        <span className="text-text-primary mb-0.5 block text-sm font-medium">Anthropic API key</span>
        <span className="text-text-tertiary mb-[var(--nope-space-sm)] block text-sm leading-relaxed">
          Issues you create in GitHub can trigger Claude Code to open fix PRs automatically. Add repos and tune the
          prompt later from Settings.
        </span>
        <div className="flex gap-[var(--nope-space-sm)]">
          <input
            type={isConnected ? 'text' : 'password'}
            value={isConnected ? anthropicKeyMasked : anthropicKey}
            onChange={e => {
              setAnthropicKey(e.target.value);
              setAnthropicStatus('idle');
            }}
            onKeyDown={e => e.key === 'Enter' && void validateAnthropic()}
            placeholder="sk-ant-…"
            disabled={isConnected || anthropicStatus === 'validating'}
            className="input flex-1"
            style={isConnected ? { borderColor: 'var(--nope-input-border-success)' } : undefined}
          />
          <button
            onClick={isConnected ? handleChange : () => void validateAnthropic()}
            disabled={anthropicStatus === 'validating' || (!isConnected && !anthropicKey.trim())}
            className={CONNECT_BUTTON_CLASS}>
            {anthropicStatus === 'validating' ? '…' : isConnected ? 'Change' : 'Connect'}
          </button>
        </div>
        {isConnected && (
          <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
            <StatusDot status="green" />
            <span className="text-text-secondary text-xs">
              <strong className="text-text-primary font-medium">Anthropic API</strong>
              {orgId && ` · org ${orgId.slice(0, 8)}`}
            </span>
          </div>
        )}
        {anthropicStatus === 'invalid' && (
          <span className="text-accent-red mt-[var(--nope-space-sm)] block text-sm">
            Invalid key — check and try again.
          </span>
        )}
      </div>
    </section>
  );
};

// ------------------------------------------------------------
// Jira section — same VALIDATE_JIRA_TOKEN message flow as the old step,
// but with explicit "personal token only" framing so owners/solo users
// know this is separate from the workspace Jira connection.
// ------------------------------------------------------------
const JiraSection = () => {
  const [connected, setConnected] = useState(false);
  const [existingInfo, setExistingInfo] = useState<
    { username: string; maskedToken: string; detail: string } | undefined
  >();
  const [domain, setDomain] = useState('');
  const [email, setEmail] = useState('');

  const normalizeDomain = (value: string) =>
    value
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/$/, '');

  const validateToken = (jiraDomain: string, jiraEmail: string, jiraToken: string) =>
    new Promise<{ success: boolean; displayName?: string; error?: string }>(resolve => {
      chrome.runtime.sendMessage(
        { type: 'VALIDATE_JIRA_TOKEN', payload: { domain: jiraDomain, email: jiraEmail, token: jiraToken } },
        response => {
          if (chrome.runtime.lastError) {
            resolve({ success: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(response as { success: boolean; displayName?: string; error?: string });
        },
      );
    });

  useEffect(() => {
    (async () => {
      const result = await chrome.storage.local.get(['jiraDomain', 'jiraEmail', 'jiraToken', 'jiraUser']);
      const rawDomain = result.jiraDomain as string | undefined;
      const jiraEmail = result.jiraEmail as string | undefined;
      const jiraToken = result.jiraToken as string | undefined;
      const jiraUser = result.jiraUser as string | undefined;
      if (!rawDomain || !jiraEmail || !jiraToken) return;

      const jiraDomain = normalizeDomain(rawDomain);
      setDomain(jiraDomain);
      setEmail(jiraEmail);

      const validated = await validateToken(jiraDomain, jiraEmail, jiraToken);
      if (!validated.success) return;

      setExistingInfo({
        username: validated.displayName || jiraUser || jiraEmail,
        maskedToken: `${jiraToken.slice(0, 4)}····${jiraToken.slice(-4)}`,
        detail: jiraDomain,
      });
      setConnected(true);
    })();
  }, []);

  const handleConnect = async (token: string) => {
    const trimmedDomain = normalizeDomain(domain);
    const trimmedEmail = email.trim();
    if (!trimmedDomain || !trimmedEmail) {
      return { success: false, error: 'Enter your domain and email first' };
    }
    const validated = await validateToken(trimmedDomain, trimmedEmail, token);
    if (validated.success) {
      return { success: true, username: validated.displayName || trimmedEmail, detail: trimmedDomain };
    }
    return { success: false, error: validated.error || 'Authentication failed' };
  };

  return (
    <section
      className="border-border bg-bg overflow-hidden rounded-[var(--nope-card-radius)] border"
      aria-label="Jira setup">
      <header className="border-border flex items-center gap-[var(--nope-space-sm)] border-b p-[var(--nope-card-padding)]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="#2684FF">
          <path d="M11.571 11.513H0a5.218 5.218 0 0 0 5.232 5.215h2.13v2.057A5.215 5.215 0 0 0 12.575 24V12.518a1.005 1.005 0 0 0-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 0 0 5.215 5.214h2.129v2.058a5.218 5.218 0 0 0 5.215 5.214V6.758a1.001 1.001 0 0 0-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 0 0 5.215 5.215h2.129v2.057A5.215 5.215 0 0 0 24 12.483V1.005A1.001 1.001 0 0 0 23.013 0Z" />
        </svg>
        <span className="text-text-primary text-sm font-semibold">Jira</span>
        <span className="text-text-tertiary text-sm">(personal token)</span>
        <span
          className="ml-auto flex items-center gap-1.5"
          style={{ color: connected ? 'var(--nope-accent-green)' : 'var(--nope-text-tertiary)' }}>
          <span
            aria-hidden
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: connected ? 'var(--nope-accent-green)' : 'var(--nope-border)',
              boxShadow: connected ? '0 0 6px var(--nope-accent-green)' : 'none',
            }}
          />
          <span className="text-sm">{connected ? 'Connected' : 'Not connected'}</span>
        </span>
      </header>

      <div className="border-border grid grid-cols-2 gap-[var(--nope-space-md)] border-b p-[var(--nope-card-padding)]">
        <div>
          <label htmlFor="jira-domain" className="text-text-secondary mb-1 block text-sm">
            Domain
          </label>
          <input
            id="jira-domain"
            type="text"
            value={domain}
            onChange={e => setDomain(e.target.value)}
            placeholder="yourteam.atlassian.net"
            className="input w-full"
          />
        </div>
        <div>
          <label htmlFor="jira-email" className="text-text-secondary mb-1 block text-sm">
            Email
          </label>
          <input
            id="jira-email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="input w-full"
          />
        </div>
      </div>

      <div className="p-[var(--nope-card-padding)]">
        <span className="text-text-primary mb-0.5 block text-sm font-medium">API token</span>
        <span className="text-text-tertiary mb-[var(--nope-space-sm)] block text-sm leading-relaxed">
          Generate one at{' '}
          <a
            href="https://id.atlassian.com/manage/api-tokens"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline underline-offset-2">
            id.atlassian.com/manage/api-tokens
          </a>
          .
        </span>
        <TokenInput
          placeholder="Your Jira API token"
          onConnect={handleConnect}
          onConnected={() => setConnected(true)}
          connectedInfo={existingInfo}
        />
      </div>
    </section>
  );
};

// ------------------------------------------------------------
// Productive section — API-token + org-id pair, same background message
// as the standalone ProductiveSetupStep.
// ------------------------------------------------------------
const ProductiveSection = () => {
  type TokenState = 'default' | 'validating' | 'connected' | 'error';
  const [connected, setConnected] = useState(false);
  const [orgId, setOrgId] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [tokenState, setTokenState] = useState<TokenState>('default');
  const [maskedToken, setMaskedToken] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    chrome.storage.local.get(['productiveApiToken', 'productiveOrgId', 'productiveUser'], result => {
      const token = result.productiveApiToken as string | undefined;
      const org = result.productiveOrgId as string | undefined;
      const user = result.productiveUser as string | undefined;
      if (token && org) {
        setOrgId(org);
        setMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
        setDisplayName(user || 'Productive User');
        setTokenState('connected');
        setConnected(true);
      }
    });
  }, []);

  const handleConnect = async () => {
    const trimmedOrgId = orgId.trim();
    const trimmedToken = apiToken.trim();
    if (!trimmedOrgId || !trimmedToken) return;

    setTokenState('validating');
    setError('');

    const res = await new Promise<{ success: boolean; displayName?: string; error?: string }>(resolve => {
      chrome.runtime.sendMessage(
        { type: 'VALIDATE_PRODUCTIVE_TOKEN', payload: { apiToken: trimmedToken, orgId: trimmedOrgId } },
        response => {
          if (chrome.runtime.lastError) {
            resolve({ success: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(response as { success: boolean; displayName?: string; error?: string });
        },
      );
    });

    if (res.success) {
      setMaskedToken(`${trimmedToken.slice(0, 4)}····${trimmedToken.slice(-4)}`);
      setDisplayName(res.displayName || 'Productive User');
      setApiToken('');
      setTokenState('connected');
      setConnected(true);
    } else {
      setTokenState('error');
      setError(res.error || 'Authentication failed');
    }
  };

  return (
    <section
      className="border-border bg-bg overflow-hidden rounded-[var(--nope-card-radius)] border"
      aria-label="Productive setup">
      <header className="border-border flex items-center gap-[var(--nope-space-sm)] border-b p-[var(--nope-card-padding)]">
        {/* Full gradient Productive mark — same SVG used in the PlatformStep
            connectors grid so both onboarding screens read as one brand. */}
        <svg width="22" height="18" viewBox="0 0 114 90" fill="none" aria-hidden="true">
          <path
            d="M22.2973 84.5224L0.627676 47.8974C-0.636624 45.7604 0.0689757 43.0064 2.20558 41.7424L19.3179 31.6178C21.4545 30.3535 24.2085 31.0592 25.4728 33.1958L37.6651 53.7974L50.318 32.0393C66.127 6.11602 82.504 34.7639 75.036 46.9464L53.278 84.3954C51.406 87.6104 47.9755 89.5994 44.261 89.6094L31.3631 89.6584C27.6388 89.6784 24.1889 87.7174 22.2973 84.5224Z"
            fill="url(#connect-pg0)"
          />
          <path
            d="M113.946 57.0604C113.946 66.0384 106.664 73.3204 97.686 73.3204C88.708 73.3204 81.426 66.0384 81.426 57.0604C81.426 48.0834 88.708 40.8004 97.686 40.8004C106.664 40.8004 113.946 48.0834 113.946 57.0604ZM46.4962 68.7924C50.064 74.8494 58.835 74.8194 62.364 68.7434L75.026 46.9464C81.632 36.1749 89.091 30.412 98.421 29.1477C100.685 28.8439 102.9 28.3146 103.498 24.9137L106.958 5.48849C107.546 2.65599 105.389 0 102.498 0C85.494 0 65.725 6.743 50.299 32.0291L37.646 53.7874L46.4962 68.7924Z"
            fill="url(#connect-pg1)"
          />
          <defs>
            <linearGradient
              id="connect-pg0"
              x1="-5.657"
              y1="-1.637"
              x2="58.962"
              y2="80.635"
              gradientUnits="userSpaceOnUse">
              <stop stopColor="#AB40FF" />
              <stop offset="1" stopColor="#5D2BFF" />
            </linearGradient>
            <linearGradient
              id="connect-pg1"
              x1="95.734"
              y1="7.395"
              x2="58.027"
              y2="68.741"
              gradientUnits="userSpaceOnUse">
              <stop stopColor="#AB40FF" />
              <stop offset="1" stopColor="#2D00AD" />
            </linearGradient>
          </defs>
        </svg>
        <span className="text-text-primary text-sm font-semibold">Productive</span>
        <span
          className="ml-auto flex items-center gap-1.5"
          style={{ color: connected ? 'var(--nope-accent-green)' : 'var(--nope-text-tertiary)' }}>
          <span
            aria-hidden
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: connected ? 'var(--nope-accent-green)' : 'var(--nope-border)',
              boxShadow: connected ? '0 0 6px var(--nope-accent-green)' : 'none',
            }}
          />
          <span className="text-sm">{connected ? 'Connected' : 'Not connected'}</span>
        </span>
      </header>

      <div className="border-border border-b p-[var(--nope-card-padding)]">
        <label htmlFor="productive-org-id" className="text-text-secondary mb-1 block text-sm font-medium">
          Organization ID
        </label>
        <input
          id="productive-org-id"
          type="text"
          value={orgId}
          onChange={e => setOrgId(e.target.value)}
          placeholder="12345"
          disabled={tokenState === 'connected'}
          className="input w-full"
        />
        <p className="text-text-tertiary mt-1.5 text-sm">
          The number in your URL: <code className={inlineCode}>app.productive.io/12345/…</code>
        </p>
      </div>

      <div className="p-[var(--nope-card-padding)]">
        <label htmlFor="productive-api-token" className="text-text-secondary mb-1 block text-sm font-medium">
          API token
        </label>
        {tokenState === 'connected' ? (
          <div className="flex items-center gap-[var(--nope-space-sm)]">
            <input
              type="text"
              value={maskedToken}
              readOnly
              className="input flex-1"
              style={{ borderColor: 'var(--nope-input-border-success)' }}
            />
            <span className="text-text-tertiary text-sm">{displayName}</span>
          </div>
        ) : (
          <>
            <div className="flex gap-[var(--nope-space-sm)]">
              <input
                id="productive-api-token"
                type="password"
                value={apiToken}
                onChange={e => {
                  setApiToken(e.target.value);
                  if (tokenState === 'error') setTokenState('default');
                }}
                onKeyDown={e => e.key === 'Enter' && void handleConnect()}
                placeholder="Your Productive API token"
                disabled={tokenState === 'validating'}
                className="input flex-1"
                style={tokenState === 'error' ? { borderColor: 'var(--nope-input-border-error)' } : undefined}
              />
              <button
                onClick={() => void handleConnect()}
                disabled={tokenState === 'validating' || !orgId.trim() || !apiToken.trim()}
                className={CONNECT_BUTTON_CLASS}>
                {tokenState === 'validating' ? '…' : tokenState === 'error' ? 'Retry' : 'Connect'}
              </button>
            </div>
            {error && <span className="text-accent-red mt-[var(--nope-space-sm)] block text-sm">{error}</span>}
          </>
        )}
      </div>
    </section>
  );
};

export default function ConnectStep({
  selectedPlatforms,
  workspaceJiraPreconfigured,
  onNext,
  onBack,
}: ConnectStepProps) {
  // workspaceJiraPreconfigured: hide the personal-Jira section entirely for
  // workspace members — their Jira is connected at the team level.
  const showGithub = selectedPlatforms.includes('github');
  const showJira = selectedPlatforms.includes('jira') && !workspaceJiraPreconfigured;
  const showProductive = selectedPlatforms.includes('productive');

  return (
    <div className="fade-slide-in flex flex-col items-center">
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        <span className="text-accent mb-[var(--nope-space-sm)] text-sm font-semibold uppercase tracking-wider">
          Connect your trackers
        </span>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Set up your connections</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Paste your credentials for each tracker. Everything is stored locally in Chrome — we never see your tokens.
        </p>
      </div>

      <div className="flex w-full flex-col gap-[var(--nope-space-lg)]">
        {showGithub && (
          <div className="grid grid-cols-1 gap-[var(--nope-space-lg)] lg:grid-cols-2">
            <GitHubSection />
            <AutoFixSection />
          </div>
        )}
        {showJira && <JiraSection />}
        {showProductive && <ProductiveSection />}
      </div>

      <p className="text-text-tertiary mt-[var(--nope-space-md)] text-center text-sm">
        You can come back to fill any of these in later from Settings — nothing here is required to finish.
      </p>

      <nav className="mt-[var(--nope-space-lg)] flex w-full items-center justify-between">
        <button onClick={onBack} className="btn btn-secondary">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M15 20L7.707 12.707a1 1 0 010-1.414L15 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          Back
        </button>
        <button onClick={onNext} className="btn btn-primary">
          Finish
        </button>
      </nav>
    </div>
  );
}
