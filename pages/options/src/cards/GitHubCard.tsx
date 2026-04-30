import { AccordionRow, FormField, Icon, SettingsCard, StatusDot } from '@extension/ui';
import { forwardRef, useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';

const inlineCode = 'code-inline';

interface GitHubCardProps {
  /** Optional slot rendered inside the same SettingsCard after the token
   *  section — used on the options page to nest AutoFixCard (embedded) so
   *  GitHub + Auto-fix read as one card instead of two siblings. */
  children?: ReactNode;
}

const GitHubCard = forwardRef<HTMLElement, GitHubCardProps>(({ children }, ref) => {
  const [githubConnected, setGithubConnected] = useState(false);
  const [githubUsername, setGithubUsername] = useState('');
  const [githubMaskedToken, setGithubMaskedToken] = useState('');
  const [githubKey, setGithubKey] = useState(0);
  const [changingGithubToken, setChangingGithubToken] = useState(false);
  const [githubTokenInput, setGithubTokenInput] = useState('');
  const [githubTokenError, setGithubTokenError] = useState('');
  const [githubTokenValidating, setGithubTokenValidating] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Load from storage
  useEffect(() => {
    chrome.storage.local.get(['githubToken', 'githubPat', 'githubPatUser'], result => {
      const ghToken = (result.githubToken ?? result.githubPat) as string | undefined;
      if (ghToken) {
        if (!result.githubToken || !result.githubPat) {
          chrome.storage.local.set({ githubToken: ghToken, githubPat: ghToken });
        }
        setGithubConnected(true);
        setGithubMaskedToken(`${ghToken.slice(0, 4)}····${ghToken.slice(-4)}`);
        fetch('https://api.github.com/user', {
          headers: { Authorization: `Bearer ${ghToken}`, Accept: 'application/vnd.github+json' },
        })
          .then(res => (res.ok ? res.json() : null))
          .then(user => {
            if (user) setGithubUsername(user.login);
          })
          .catch(() => {});
      }
    });
  }, []);

  // Fetch repos when connected (feeds repoList in storage for Auto-fix card MultiPicker)
  useEffect(() => {
    if (!githubConnected) return;
    chrome.storage.local.get(['githubToken', 'githubPat'], result => {
      const token = (result.githubToken ?? result.githubPat) as string;
      if (!token) return;
      fetch('https://api.github.com/user/repos?per_page=100&sort=updated', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      })
        .then(res => (res.ok ? res.json() : []))
        .then((data: Array<{ full_name: string }>) => {
          const names = data.map(r => r.full_name);
          chrome.storage.local.set({ repoList: names });
        })
        .catch(() => {});
    });
  }, [githubConnected]);

  const handleGitHubConnect = useCallback(async (token: string) => {
    setGithubTokenValidating(true);
    setGithubTokenError('');
    try {
      const res = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      });
      if (res.ok) {
        const user = await res.json();
        await chrome.storage.local.set({ githubToken: token, githubPat: token, githubPatUser: user.login });
        setGithubConnected(true);
        setGithubUsername(user.login);
        setGithubMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
        setChangingGithubToken(false);
        setGithubTokenInput('');
      } else {
        setGithubTokenError('Invalid or expired token');
      }
    } catch {
      setGithubTokenError('Connection failed');
    }
    setGithubTokenValidating(false);
  }, []);

  const handleGitHubDisconnect = () => {
    chrome.storage.local.remove([
      'githubToken',
      'githubPat',
      'githubPatUser',
      'repoList',
      'selectedRepo',
      'selectedRepos',
    ]);
    setGithubConnected(false);
    setGithubUsername('');
    setGithubMaskedToken('');
    setGithubKey(k => k + 1);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  };

  return (
    <section ref={ref} key={githubKey}>
      <SettingsCard
        title="GitHub"
        status={githubConnected ? 'green' : 'red'}
        headerRight={
          <span className="text-xs text-text-tertiary">
            {githubConnected ? `@${githubUsername} · repo scope` : 'Not connected'}
          </span>
        }>
        {/* Token row */}
        <div className="card-section">
          <FormField label="Personal Access Token">
            <div>
              <div className="flex gap-[var(--nope-space-sm)]">
                <input
                  type={githubConnected && !changingGithubToken ? 'text' : 'password'}
                  value={githubConnected && !changingGithubToken ? githubMaskedToken : githubTokenInput}
                  onChange={e => {
                    setGithubTokenInput(e.target.value);
                    if (githubTokenError) setGithubTokenError('');
                  }}
                  onKeyDown={e => e.key === 'Enter' && !githubConnected && handleGitHubConnect(githubTokenInput)}
                  placeholder="ghp_xxxxxxxxxxxx"
                  disabled={(githubConnected && !changingGithubToken) || githubTokenValidating}
                  className="input flex-1"
                  style={
                    githubTokenError
                      ? { borderColor: 'var(--nope-input-border-error)' }
                      : githubConnected && !changingGithubToken
                        ? { opacity: 1 }
                        : undefined
                  }
                />
                {githubConnected && !changingGithubToken ? (
                  <>
                    <button
                      onClick={() => setChangingGithubToken(true)}
                      title="Change token"
                      className="btn btn-secondary flex items-center justify-center"
                      style={{
                        height: 32,
                        width: 32,
                        padding: 0,
                        borderRadius: 'var(--nope-input-radius)',
                        flexShrink: 0,
                        background: 'var(--nope-input-bg)',
                      }}>
                      <Icon name="edit" size="sm" />
                    </button>
                    <button
                      onClick={handleGitHubDisconnect}
                      title="Remove token"
                      className="btn btn-secondary flex items-center justify-center"
                      style={{
                        height: 32,
                        width: 32,
                        padding: 0,
                        borderRadius: 'var(--nope-input-radius)',
                        flexShrink: 0,
                        color: 'var(--nope-accent-red)',
                      }}>
                      <Icon name="trash" size="sm" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => handleGitHubConnect(githubTokenInput)}
                      disabled={githubTokenValidating || !githubTokenInput.trim()}
                      title="Save token"
                      className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
                      style={{
                        height: 32,
                        width: 32,
                        padding: 0,
                        borderRadius: 'var(--nope-input-radius)',
                        flexShrink: 0,
                        background: githubTokenInput.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                        border: githubTokenInput.trim() ? 'none' : '1px solid var(--nope-input-border)',
                        color: githubTokenInput.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                      }}>
                      {githubTokenValidating ? (
                        <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
                      ) : (
                        <Icon name="check" size="sm" />
                      )}
                    </button>
                    {changingGithubToken && (
                      <button
                        onClick={() => {
                          setChangingGithubToken(false);
                          setGithubTokenInput('');
                          setGithubTokenError('');
                        }}
                        title="Cancel"
                        className="btn btn-secondary flex items-center justify-center"
                        style={{
                          height: 32,
                          width: 32,
                          padding: 0,
                          borderRadius: 'var(--nope-input-radius)',
                          flexShrink: 0,
                        }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                          <path
                            d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                    )}
                  </>
                )}
              </div>
              {githubTokenError && (
                <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
                  <StatusDot status="red" />
                  <span className="text-xs text-accent-red">{githubTokenError}</span>
                </div>
              )}
            </div>
          </FormField>
        </div>

        {!githubConnected && (
          <AccordionRow title="Need help?" open={helpOpen} onToggle={() => setHelpOpen(o => !o)}>
            <ol className="list-inside list-decimal space-y-1 text-xxs text-text-tertiary">
              <li>
                Open{' '}
                <a
                  href="https://github.com/settings/tokens"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-primary underline underline-offset-2">
                  github.com/settings/tokens
                </a>
              </li>
              <li>
                Click <span className={inlineCode}>Generate new token</span> &rarr;{' '}
                <span className={inlineCode}>Classic</span>
              </li>
              <li>
                Select the <span className={inlineCode}>repo</span> scope
              </li>
              <li>
                Copy the token starting with <span className={inlineCode}>ghp_</span>
              </li>
            </ol>
          </AccordionRow>
        )}

        {/* Optional nested slot — the options page passes AutoFixCard here
            with `embedded` so it renders as a sibling section inside this
            same SettingsCard, giving GitHub + Auto-fix a single border. */}
        {children}
      </SettingsCard>
    </section>
  );
});

GitHubCard.displayName = 'GitHubCard';

export { GitHubCard };
