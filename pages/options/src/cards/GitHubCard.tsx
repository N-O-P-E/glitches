import { MultiPicker } from '../components/MultiPicker';
import { StatusDot } from '../components/StatusDot';
import { forwardRef, useState, useEffect, useCallback } from 'react';

const inlineCode = 'code-inline';

const IconEdit = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4.75 19.25L9 18.25L18.2929 8.95711C18.6834 8.56658 18.6834 7.93342 18.2929 7.54289L16.4571 5.70711C16.0666 5.31658 15.4334 5.31658 15.0429 5.70711L5.75 15L4.75 19.25Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.75 7.75L6.59115 17.4233C6.68102 18.4568 7.54622 19.25 8.58363 19.25H15.4164C16.4538 19.25 17.319 18.4568 17.4088 17.4233L18.25 7.75M9.75 7.5V6.75C9.75 5.64543 10.6454 4.75 11.75 4.75H12.25C13.3546 4.75 14.25 5.64543 14.25 6.75V7.5M4.75 7.75H19.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.75 12.75L9.25 16.25L18.25 7.75"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface GitHubCardProps {
  onReposChange: (repos: string[]) => void;
}

const GitHubCard = forwardRef<HTMLElement, GitHubCardProps>(({ onReposChange }, ref) => {
  const [githubConnected, setGithubConnected] = useState(false);
  const [githubUsername, setGithubUsername] = useState('');
  const [githubMaskedToken, setGithubMaskedToken] = useState('');
  const [githubKey, setGithubKey] = useState(0);
  const [changingGithubToken, setChangingGithubToken] = useState(false);
  const [githubTokenInput, setGithubTokenInput] = useState('');
  const [githubTokenError, setGithubTokenError] = useState('');
  const [githubTokenValidating, setGithubTokenValidating] = useState(false);
  const [allRepos, setAllRepos] = useState<string[]>([]);
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);
  const [reposLoading, setReposLoading] = useState(false);

  // Load from storage
  useEffect(() => {
    chrome.storage.local.get(
      ['githubToken', 'githubPat', 'githubPatUser', 'repoList', 'selectedRepos', 'selectedRepo'],
      result => {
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

        const repoList = (result.repoList as string[]) ?? [];
        if (repoList.length) setAllRepos(repoList);

        const multiRepos = result.selectedRepos as string[] | undefined;
        const singleRepo = result.selectedRepo as string | undefined;
        if (multiRepos && multiRepos.length > 0) {
          setSelectedRepos(multiRepos);
          onReposChange(multiRepos);
        } else if (singleRepo) {
          setSelectedRepos([singleRepo]);
          onReposChange([singleRepo]);
        }
      },
    );
  }, [onReposChange]);

  // Fetch repos when connected
  useEffect(() => {
    if (!githubConnected) return;
    setReposLoading(true);
    chrome.storage.local.get(['githubToken', 'githubPat'], result => {
      const token = (result.githubToken ?? result.githubPat) as string;
      if (!token) {
        setReposLoading(false);
        return;
      }
      fetch('https://api.github.com/user/repos?per_page=100&sort=updated', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      })
        .then(res => (res.ok ? res.json() : []))
        .then((data: Array<{ full_name: string }>) => {
          const names = data.map(r => r.full_name);
          setAllRepos(names);
          chrome.storage.local.set({ repoList: names });
          setReposLoading(false);
        })
        .catch(() => setReposLoading(false));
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
    setAllRepos([]);
    setSelectedRepos([]);
    setGithubKey(k => k + 1);
    onReposChange([]);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  };

  const handleReposChange = (repos: string[]) => {
    setSelectedRepos(repos);
    onReposChange(repos);
    chrome.storage.local.set({ selectedRepos: repos, selectedRepo: repos[0] ?? '' });
  };

  return (
    <section ref={ref} key={githubKey}>
      <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
        {/* Header */}
        <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
          <StatusDot status={githubConnected ? 'green' : 'red'} />
          <span className="text-text-primary text-sm font-medium">GitHub</span>
          <span className="text-text-tertiary ml-auto text-xs">
            {githubConnected ? `@${githubUsername} · repo scope` : 'Not connected'}
          </span>
        </div>

        {/* Token row */}
        <div className="p-[var(--nope-card-padding)]">
          <span className="text-text-primary mb-0.5 block text-xs font-medium">Personal Access Token</span>
          <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px] leading-relaxed">
            Used to create issues and upload screenshots.{' '}
            <a
              href="https://github.com/settings/tokens/new?scopes=repo&description=Visual+Issue+Reporter"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline-offset-2 hover:underline">
              Create a classic token with repo scope
            </a>
            .
          </span>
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
                    <IconEdit />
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
                    <IconTrash />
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
                      <IconCheck />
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
                <span className="text-accent-red text-xs">{githubTokenError}</span>
              </div>
            )}
            {!githubConnected && (
              <button
                onClick={() => {
                  const el = document.getElementById('github-help');
                  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
                }}
                className="text-text-tertiary mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-[10px] hover:underline">
                Need help?
              </button>
            )}
            <div
              id="github-help"
              className="text-text-tertiary mt-[var(--nope-space-md)] space-y-1.5 text-xs"
              style={{ display: 'none' }}>
              <ol className="list-inside list-decimal space-y-1">
                <li>
                  Open{' '}
                  <a
                    href="https://github.com/settings/tokens"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent underline underline-offset-2">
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
            </div>
          </div>
        </div>

        {/* Repositories */}
        {githubConnected && (
          <div className="border-border border-t p-[var(--nope-card-padding)]">
            <span className="text-text-primary mb-0.5 block text-xs font-medium">Repositories</span>
            <MultiPicker
              items={allRepos}
              selected={selectedRepos}
              onChange={handleReposChange}
              loading={reposLoading}
              placeholder="Search repositories..."
            />
          </div>
        )}
      </div>
    </section>
  );
});

GitHubCard.displayName = 'GitHubCard';

export type { GitHubCardProps };
export { GitHubCard };
