import AccordionStep from '../components/AccordionStep';
import TokenInput from '../components/TokenInput';
import { useState } from 'react';

interface JiraSetupStepProps {
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

const inlineCode = 'bg-bg-tertiary px-1.5 py-0.5 rounded text-[11px] text-text-primary font-mono';
const inputClass =
  'w-full h-8 px-[var(--nope-space-md)] bg-bg-secondary border border-border rounded-[var(--nope-radius-md)] text-sm text-text-primary placeholder:text-text-tertiary outline-none';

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
          <ol className="text-text-secondary list-inside list-decimal space-y-2 text-sm leading-relaxed">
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
          <p className="text-text-tertiary text-xs leading-relaxed">
            Stored locally in Chrome's encrypted storage. Never sent anywhere except your Jira instance.
          </p>
        </div>
      </div>

      {/* Navigation — matches other steps */}
      <div className="mt-[var(--nope-space-xl)] flex w-full items-center justify-between">
        <button
          onClick={onBack}
          className="bg-bg-tertiary text-text-primary border-border flex h-9 cursor-pointer items-center gap-1 rounded-[var(--nope-radius-md)] border px-[var(--nope-space-lg)] text-[13px] font-medium transition-opacity hover:opacity-90">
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
        <button
          onClick={onSkip}
          className="text-text-tertiary h-9 cursor-pointer text-[13px] font-medium transition-opacity hover:opacity-80">
          Skip for now
        </button>
      </div>
    </div>
  );
}
