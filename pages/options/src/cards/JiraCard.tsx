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

const JiraCard = forwardRef<HTMLElement, Record<string, never>>((_, ref) => {
  const [jiraConnected, setJiraConnected] = useState(false);
  const [jiraDisplayName, setJiraDisplayName] = useState('');
  const [jiraMaskedToken, setJiraMaskedToken] = useState('');
  const [jiraKey, setJiraKey] = useState(0);
  const [changingJiraToken, setChangingJiraToken] = useState(false);
  const [jiraTokenInput, setJiraTokenInput] = useState('');
  const [jiraTokenError, setJiraTokenError] = useState('');
  const [jiraTokenValidating, setJiraTokenValidating] = useState(false);
  const [jiraDomain, setJiraDomain] = useState('');
  const [jiraEmail, setJiraEmail] = useState('');
  const [allJiraProjects, setAllJiraProjects] = useState<Array<{ key: string; name: string }>>([]);
  const [selectedJiraProjects, setSelectedJiraProjects] = useState<string[]>([]);
  const [jiraProjectsLoading, setJiraProjectsLoading] = useState(false);

  // Load from storage
  useEffect(() => {
    chrome.storage.local.get(
      ['jiraDomain', 'jiraEmail', 'jiraToken', 'selectedJiraProjects', 'selectedJiraProject', 'jiraProjectList'],
      result => {
        const jd = result.jiraDomain as string | undefined;
        const je = result.jiraEmail as string | undefined;
        const jt = result.jiraToken as string | undefined;
        if (jd) setJiraDomain(jd);
        if (je) setJiraEmail(je);
        if (jd && jt) {
          setJiraConnected(true);
          setJiraMaskedToken(`${jt.slice(0, 4)}····${jt.slice(-4)}`);
          fetch(`https://${jd}/rest/api/3/myself`, {
            headers: { Authorization: `Basic ${btoa(`${je}:${jt}`)}`, Accept: 'application/json' },
          })
            .then(res => (res.ok ? res.json() : null))
            .then(user => {
              if (user) setJiraDisplayName(user.displayName);
            })
            .catch(() => {});
        }

        const cachedProjects = result.jiraProjectList as Array<{ key: string; name: string }> | undefined;
        if (cachedProjects) setAllJiraProjects(cachedProjects);
        const multiProjects = result.selectedJiraProjects as string[] | undefined;
        const singleProject = result.selectedJiraProject as string | undefined;
        if (multiProjects && multiProjects.length > 0) {
          setSelectedJiraProjects(multiProjects);
        } else if (singleProject) {
          setSelectedJiraProjects([singleProject]);
        }
      },
    );
  }, []);

  // Fetch projects when connected
  useEffect(() => {
    if (!jiraConnected) return;
    setJiraProjectsLoading(true);
    chrome.runtime
      .sendMessage({ type: 'FETCH_JIRA_PROJECTS' })
      .then((response: { success: boolean; projects?: Array<{ key: string; name: string }> }) => {
        if (response?.success && response.projects) {
          setAllJiraProjects(response.projects);
          chrome.storage.local.set({ jiraProjectList: response.projects });
        }
        setJiraProjectsLoading(false);
      })
      .catch(() => setJiraProjectsLoading(false));
  }, [jiraConnected]);

  const handleJiraConnect = useCallback(
    async (token: string) => {
      const trimmedDomain = jiraDomain
        .trim()
        .replace(/^https?:\/\//, '')
        .replace(/\/$/, '');
      const trimmedEmail = jiraEmail.trim();
      if (!trimmedDomain || !trimmedEmail) {
        setJiraTokenError('Enter your domain and email first');
        return;
      }
      setJiraTokenValidating(true);
      setJiraTokenError('');
      try {
        const res = await fetch(`https://${trimmedDomain}/rest/api/3/myself`, {
          headers: { Authorization: `Basic ${btoa(`${trimmedEmail}:${token}`)}`, Accept: 'application/json' },
        });
        if (res.ok) {
          const user = await res.json();
          await chrome.storage.local.set({ jiraDomain: trimmedDomain, jiraEmail: trimmedEmail, jiraToken: token });
          setJiraConnected(true);
          setJiraDisplayName(user.displayName);
          setJiraMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
          setChangingJiraToken(false);
          setJiraTokenInput('');
        } else {
          setJiraTokenError('Authentication failed');
        }
      } catch {
        setJiraTokenError('Connection failed');
      }
      setJiraTokenValidating(false);
    },
    [jiraDomain, jiraEmail],
  );

  const handleJiraDisconnect = () => {
    chrome.storage.local.remove([
      'jiraDomain',
      'jiraEmail',
      'jiraToken',
      'selectedJiraProject',
      'selectedJiraProjects',
      'jiraProjectList',
    ]);
    setJiraConnected(false);
    setJiraDisplayName('');
    setJiraMaskedToken('');
    setJiraDomain('');
    setJiraEmail('');
    setAllJiraProjects([]);
    setSelectedJiraProjects([]);
    setJiraKey(k => k + 1);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  };

  const handleJiraProjectsChange = (projects: string[]) => {
    setSelectedJiraProjects(projects);
    chrome.storage.local.set({ selectedJiraProjects: projects, selectedJiraProject: projects[0] ?? '' });
  };

  const jiraProjectLabel = (key: string) => {
    const p = allJiraProjects.find(proj => proj.key === key);
    return p ? `${p.name} (${p.key})` : key;
  };

  return (
    <section ref={ref} key={`jira-${jiraKey}`}>
      <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
        {/* Header */}
        <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
          <StatusDot status={jiraConnected ? 'green' : 'red'} />
          <span className="text-text-primary text-sm font-medium">Jira</span>
          <span className="text-text-tertiary ml-auto text-xs">
            {jiraConnected ? (jiraDisplayName ? `${jiraDisplayName} · ${jiraDomain}` : jiraDomain) : 'Not connected'}
          </span>
        </div>

        {/* Domain & email */}
        <div className="border-border grid grid-cols-2 gap-[var(--nope-space-md)] border-b p-[var(--nope-card-padding)]">
          <div>
            <label htmlFor="settings-jira-domain" className="text-text-primary mb-0.5 block text-xs font-medium">
              Domain
            </label>
            <input
              id="settings-jira-domain"
              type="text"
              value={jiraDomain}
              onChange={e => setJiraDomain(e.target.value)}
              onBlur={() => {
                if (jiraConnected && jiraDomain.trim())
                  chrome.storage.local.set({
                    jiraDomain: jiraDomain
                      .trim()
                      .replace(/^https?:\/\//, '')
                      .replace(/\/$/, ''),
                  });
              }}
              placeholder="yourteam.atlassian.net"
              className="input w-full"
            />
          </div>
          <div>
            <label htmlFor="settings-jira-email" className="text-text-primary mb-0.5 block text-xs font-medium">
              Email
            </label>
            <input
              id="settings-jira-email"
              type="email"
              value={jiraEmail}
              onChange={e => setJiraEmail(e.target.value)}
              onBlur={() => {
                if (jiraConnected && jiraEmail.trim()) chrome.storage.local.set({ jiraEmail: jiraEmail.trim() });
              }}
              placeholder="you@company.com"
              className="input w-full"
            />
          </div>
        </div>

        {/* Token row */}
        <div className="p-[var(--nope-card-padding)]">
          <span className="text-text-primary mb-0.5 block text-xs font-medium">API Token</span>
          <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px] leading-relaxed">
            Used to create and manage Jira tickets.{' '}
            <a
              href="https://id.atlassian.com/manage/api-tokens"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline-offset-2 hover:underline">
              Create an API token at id.atlassian.com
            </a>
            .
          </span>
          <div>
            <div className="flex gap-[var(--nope-space-sm)]">
              <input
                type={jiraConnected && !changingJiraToken ? 'text' : 'password'}
                value={jiraConnected && !changingJiraToken ? jiraMaskedToken : jiraTokenInput}
                onChange={e => {
                  setJiraTokenInput(e.target.value);
                  if (jiraTokenError) setJiraTokenError('');
                }}
                onKeyDown={e => e.key === 'Enter' && !jiraConnected && handleJiraConnect(jiraTokenInput)}
                placeholder="Your Jira API token"
                disabled={(jiraConnected && !changingJiraToken) || jiraTokenValidating}
                className="input flex-1"
                style={
                  jiraTokenError
                    ? { borderColor: 'var(--nope-input-border-error)' }
                    : jiraConnected && !changingJiraToken
                      ? { opacity: 1 }
                      : undefined
                }
              />
              {jiraConnected && !changingJiraToken ? (
                <>
                  <button
                    onClick={() => setChangingJiraToken(true)}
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
                    onClick={handleJiraDisconnect}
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
                    onClick={() => handleJiraConnect(jiraTokenInput)}
                    disabled={jiraTokenValidating || !jiraTokenInput.trim()}
                    title="Save token"
                    className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
                    style={{
                      height: 32,
                      width: 32,
                      padding: 0,
                      borderRadius: 'var(--nope-input-radius)',
                      flexShrink: 0,
                      background: jiraTokenInput.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                      border: jiraTokenInput.trim() ? 'none' : '1px solid var(--nope-input-border)',
                      color: jiraTokenInput.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                    }}>
                    {jiraTokenValidating ? (
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
                    ) : (
                      <IconCheck />
                    )}
                  </button>
                  {changingJiraToken && (
                    <button
                      onClick={() => {
                        setChangingJiraToken(false);
                        setJiraTokenInput('');
                        setJiraTokenError('');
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
            {jiraTokenError && (
              <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
                <StatusDot status="red" />
                <span className="text-accent-red text-xs">{jiraTokenError}</span>
              </div>
            )}
            {!jiraConnected && (
              <button
                onClick={() => {
                  const el = document.getElementById('jira-help');
                  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
                }}
                className="text-text-tertiary mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-[10px] hover:underline">
                Need help?
              </button>
            )}
            <div
              id="jira-help"
              className="text-text-tertiary mt-[var(--nope-space-md)] space-y-1.5 text-xs"
              style={{ display: 'none' }}>
              <ol className="list-inside list-decimal space-y-1">
                <li>
                  Open{' '}
                  <a
                    href="https://id.atlassian.com/manage/api-tokens"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent underline underline-offset-2">
                    id.atlassian.com/manage/api-tokens
                  </a>
                </li>
                <li>
                  Click <span className={inlineCode}>Create API token</span>
                </li>
                <li>Copy the generated token</li>
              </ol>
            </div>
          </div>
        </div>

        {/* Projects */}
        {jiraConnected && (
          <div className="border-border border-t p-[var(--nope-card-padding)]">
            <span className="text-text-primary mb-0.5 block text-xs font-medium">Projects</span>
            <MultiPicker
              items={allJiraProjects.map(p => p.key)}
              selected={selectedJiraProjects}
              onChange={handleJiraProjectsChange}
              loading={jiraProjectsLoading}
              placeholder="Search projects..."
              renderLabel={jiraProjectLabel}
            />
          </div>
        )}
      </div>
    </section>
  );
});

JiraCard.displayName = 'JiraCard';

export { JiraCard };
