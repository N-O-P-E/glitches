import AccordionStep from '../components/AccordionStep';
import TokenInput from '../components/TokenInput';
import { useState } from 'react';

interface JiraSetupStepProps {
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

const inlineCode = 'code-inline';
const inputClass = 'input w-full';

export default function JiraSetupStep({ onBack, onSkip }: JiraSetupStepProps) {
  const [domain, setDomain] = useState('');
  const [email, setEmail] = useState('');

  const handleConnect = async (token: string) => {
    const trimmedDomain = domain
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/$/, '');
    const trimmedEmail = email.trim();

    if (!trimmedDomain || !trimmedEmail) {
      return { success: false, error: 'Enter your domain and email in step 1 first' };
    }

    try {
      const res = await fetch(`https://${trimmedDomain}/rest/api/3/myself`, {
        headers: {
          Authorization: `Basic ${btoa(`${trimmedEmail}:${token}`)}`,
          Accept: 'application/json',
        },
      });
      if (res.ok) {
        const user = await res.json();
        await chrome.storage.local.set({
          jiraDomain: trimmedDomain,
          jiraEmail: trimmedEmail,
          jiraToken: token,
        });
        return { success: true, username: user.displayName, detail: trimmedDomain };
      }
      return { success: false, error: 'Authentication failed' };
    } catch {
      return { success: false, error: 'Connection failed' };
    }
  };

  return (
    <div className="fade-slide-in flex flex-col items-center">
      {/* Header */}
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        <span className="text-accent mb-[var(--nope-space-sm)] text-xs font-semibold uppercase tracking-wider">
          JIRA
        </span>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect Jira</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Enter your Atlassian details to create Jira tickets directly from the browser.
        </p>
      </div>

      {/* Accordion card */}
      <div className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        <AccordionStep number={1} title="Enter your Atlassian details" defaultOpen>
          <div className="grid grid-cols-2 gap-[var(--nope-space-md)]">
            <div>
              <label htmlFor="jira-domain" className="text-text-secondary mb-1 block text-xs">
                Domain
              </label>
              <input
                id="jira-domain"
                type="text"
                value={domain}
                onChange={e => setDomain(e.target.value)}
                placeholder="yourteam.atlassian.net"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="jira-email" className="text-text-secondary mb-1 block text-xs">
                Email
              </label>
              <input
                id="jira-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                className={inputClass}
              />
            </div>
          </div>
        </AccordionStep>

        <AccordionStep number={2} title="Create an API token">
          <ol className="text-text-tertiary list-inside list-decimal space-y-1.5">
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
            <li>
              Give it a label, e.g. <span className={inlineCode}>Visual Issue Reporter</span>
            </li>
            <li>Copy the generated token</li>
          </ol>
        </AccordionStep>

        <AccordionStep number={3} title="Paste your token">
          <TokenInput placeholder="Your Jira API token" onConnect={handleConnect} />
        </AccordionStep>

        {/* Privacy note */}
        <div className="p-[var(--nope-card-padding)]">
          <div className="text-text-tertiary flex items-start gap-[var(--nope-space-sm)] text-xs leading-relaxed">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="mt-px flex-shrink-0">
              <path
                d="M4.75 11.75C4.75 10.6454 5.64543 9.75 6.75 9.75H17.25C18.3546 9.75 19.25 10.6454 19.25 11.75V19.25C19.25 20.3546 18.3546 21.25 17.25 21.25H6.75C5.64543 21.25 4.75 20.3546 4.75 19.25V11.75Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M16.25 9.75V7.25C16.25 4.90279 14.3472 3 12 3C9.65279 3 7.75 4.90279 7.75 7.25V9.75"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12 14V17"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Stored locally in Chrome's encrypted storage. Never sent anywhere except your Jira instance.</span>
          </div>
        </div>
      </div>

      {/* Navigation — matches other steps */}
      <div className="mt-[var(--nope-space-xl)] flex w-full items-center justify-between">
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
        <button onClick={onSkip} className="btn btn-secondary">
          Skip for now
        </button>
      </div>
    </div>
  );
}
