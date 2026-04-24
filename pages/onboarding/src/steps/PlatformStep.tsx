import PlatformCard from '../components/PlatformCard';
import { useEffect, useState } from 'react';

interface PlatformStepProps {
  onNext: () => void;
  onBack: () => void;
  selectedPlatforms: string[];
  onTogglePlatform: (id: string) => void;
  workspaceJiraPreconfigured: boolean;
}

// "annotation-only" is a pseudo-platform — picking it means the user wants
// to skip connector setup entirely and treat Glitches as a standalone
// screenshot/annotation/recording tool. It's stored in selectedPlatforms
// alongside the real platforms so the rest of the state machine can read
// a single array. OnboardingApp handles the "skip ConnectStep" branch.
// Re-exported at the bottom of the file so the exports-last lint rule
// stays happy.
const ANNOTATION_ONLY = 'annotation-only';

const PLATFORMS = [
  {
    id: 'github',
    name: 'GitHub',
    icon: (
      <svg width="38" height="38" viewBox="0 0 24 24" fill="currentColor" className="text-text-primary">
        <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
      </svg>
    ),
  },
  {
    id: 'jira',
    name: 'Jira',
    icon: (
      <svg width="36" height="36" viewBox="0 0 24 24" fill="#2684FF">
        <path d="M11.571 11.513H0a5.218 5.218 0 0 0 5.232 5.215h2.13v2.057A5.215 5.215 0 0 0 12.575 24V12.518a1.005 1.005 0 0 0-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 0 0 5.215 5.214h2.129v2.058a5.218 5.218 0 0 0 5.215 5.214V6.758a1.001 1.001 0 0 0-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 0 0 5.215 5.215h2.129v2.057A5.215 5.215 0 0 0 24 12.483V1.005A1.001 1.001 0 0 0 23.013 0Z" />
      </svg>
    ),
  },
  {
    id: 'productive',
    name: 'Productive',
    icon: (
      <svg width="44" height="35" viewBox="0 0 114 90" fill="none">
        <path
          d="M22.2973 84.5224L0.627676 47.8974C-0.636624 45.7604 0.0689757 43.0064 2.20558 41.7424L19.3179 31.6178C21.4545 30.3535 24.2085 31.0592 25.4728 33.1958L37.6651 53.7974L50.318 32.0393C66.127 6.11602 82.504 34.7639 75.036 46.9464L53.278 84.3954C51.406 87.6104 47.9755 89.5994 44.261 89.6094L31.3631 89.6584C27.6388 89.6784 24.1889 87.7174 22.2973 84.5224Z"
          fill="url(#pg0)"
        />
        <path
          d="M113.946 57.0604C113.946 66.0384 106.664 73.3204 97.686 73.3204C88.708 73.3204 81.426 66.0384 81.426 57.0604C81.426 48.0834 88.708 40.8004 97.686 40.8004C106.664 40.8004 113.946 48.0834 113.946 57.0604ZM46.4962 68.7924C50.064 74.8494 58.835 74.8194 62.364 68.7434L75.026 46.9464C81.632 36.1749 89.091 30.412 98.421 29.1477C100.685 28.8439 102.9 28.3146 103.498 24.9137L106.958 5.48849C107.546 2.65599 105.389 0 102.498 0C85.494 0 65.725 6.743 50.299 32.0291L37.646 53.7874L46.4962 68.7924Z"
          fill="url(#pg1)"
        />
        <defs>
          <linearGradient id="pg0" x1="-5.657" y1="-1.637" x2="58.962" y2="80.635" gradientUnits="userSpaceOnUse">
            <stop stopColor="#AB40FF" />
            <stop offset="1" stopColor="#5D2BFF" />
          </linearGradient>
          <linearGradient id="pg1" x1="95.734" y1="7.395" x2="58.027" y2="68.741" gradientUnits="userSpaceOnUse">
            <stop stopColor="#AB40FF" />
            <stop offset="1" stopColor="#2D00AD" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
];

const ANNOTATION_TILE = {
  id: ANNOTATION_ONLY,
  name: 'Use as annotation tool only',
  icon: (
    // Paintbrush / annotation mark — distinct silhouette vs. the trackers
    // above so users can scan for it at a glance.
    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" className="text-text-primary">
      <path
        d="M18.3701 2.75L21.25 5.63L11.88 15H8.99997V12.12L18.3701 2.75Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 19.25C8 20.2165 7.2165 21 6.25 21C4.75 21 3.25 21 3.25 19.25C3.25 17.25 5.5 18 5.5 16C5.5 14.5 6.5 14 7.5 14C8.5 14 9.5 14.5 9.5 16C9.5 18 8 18 8 19.25Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
};

export default function PlatformStep({
  onNext,
  onBack,
  selectedPlatforms,
  onTogglePlatform,
  workspaceJiraPreconfigured,
}: PlatformStepProps) {
  const hasSelection = selectedPlatforms.length > 0;
  const annotationOnly = selectedPlatforms.includes(ANNOTATION_ONLY);
  const hasConnector = selectedPlatforms.some(p => p !== ANNOTATION_ONLY);

  // Pin-nudge persistence: remember once the user has clicked "Pin in Chrome"
  // (there's no way to truly detect the pin — we just dim the nudge when they
  // tell us they did it). Stored locally so it survives onboarding restarts.
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    chrome.storage.local.get('pinNudgeAcknowledged', r => setPinned(r.pinNudgeAcknowledged === true));
  }, []);
  const dismissPinNudge = () => {
    chrome.storage.local.set({ pinNudgeAcknowledged: true });
    setPinned(true);
  };

  return (
    <div className="fade-slide-in flex flex-col items-center">
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        <span className="text-accent mb-[var(--nope-space-sm)] text-sm font-semibold uppercase tracking-wider">
          Connectors
        </span>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Where do you track issues?</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Pick any trackers you’d like to push issues to, or use Glitches as a standalone annotation tool.
        </p>
      </div>

      <div className="mb-[var(--nope-space-lg)] grid w-full grid-cols-2 gap-[var(--nope-space-md)]">
        {PLATFORMS.map(platform => {
          // Jira tile hidden entirely for workspace members — their team Jira
          // is already connected at the workspace level and personal Jira
          // creds would conflict with that.
          if (platform.id === 'jira' && workspaceJiraPreconfigured) return null;

          const disabled = annotationOnly;
          return (
            <PlatformCard
              key={platform.id}
              name={platform.name}
              icon={platform.icon}
              selected={selectedPlatforms.includes(platform.id)}
              onToggle={() => onTogglePlatform(platform.id)}
              disabled={disabled}
            />
          );
        })}

        {/* Annotation-only tile sits alongside the trackers. Mutual exclusion
            is enforced here and in OnboardingApp.togglePlatform — selecting
            this tile clears all real platforms, and picking any real platform
            clears this one. */}
        <PlatformCard
          name={ANNOTATION_TILE.name}
          icon={ANNOTATION_TILE.icon}
          selected={annotationOnly}
          onToggle={() => onTogglePlatform(ANNOTATION_ONLY)}
          disabled={hasConnector}
        />
      </div>

      {workspaceJiraPreconfigured && (
        <div
          className="mb-[var(--nope-space-lg)] flex w-full items-start gap-[var(--nope-space-sm)] rounded-[var(--nope-input-radius)] border p-[var(--nope-card-padding)]"
          style={{ borderColor: 'var(--nope-border)', background: 'var(--nope-bg-secondary)' }}>
          <span
            aria-hidden
            className="mt-0.5 flex-shrink-0"
            style={{
              width: 8,
              height: 8,
              borderRadius: 999,
              background: 'var(--nope-accent-green)',
              boxShadow: '0 0 6px var(--nope-accent-green)',
            }}
          />
          <div>
            <span className="text-text-primary block text-sm font-medium">Jira is set up for your workspace</span>
            <span className="text-text-tertiary mt-0.5 block text-sm leading-relaxed">
              Your team’s Jira site is already connected. Tickets you file will post there — no personal token needed.
            </span>
          </div>
        </div>
      )}

      {/* Pin-extension nudge — inline, always visible on this step. We can't
          detect the pin state from the extension, so this is purely an
          illustration + "I pinned it" ack. */}
      <div
        className="mb-[var(--nope-space-lg)] w-full overflow-hidden rounded-[var(--nope-card-radius)] border"
        style={{
          borderColor: 'var(--nope-border)',
          background: 'var(--nope-bg-secondary)',
          opacity: pinned ? 0.7 : 1,
        }}>
        <div className="flex items-start gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)]">
          <div
            className="flex-shrink-0 rounded-[var(--nope-radius-md)] border"
            style={{
              borderColor: 'var(--nope-border)',
              background: 'var(--nope-bg)',
              padding: 'var(--nope-space-sm)',
              width: 120,
            }}>
            {/* Miniature of Chrome's extensions puzzle + pin tooltip */}
            <div
              className="flex items-center justify-between gap-1 rounded border px-1.5 py-1"
              style={{ borderColor: 'var(--nope-border)', background: 'var(--nope-bg-tertiary)' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="text-text-tertiary">
                <path
                  d="M9.75 3.75H7.75C6.64543 3.75 5.75 4.64543 5.75 5.75V18.25C5.75 19.3546 6.64543 20.25 7.75 20.25H18.25C19.3546 20.25 20.25 19.3546 20.25 18.25V5.75C20.25 4.64543 19.3546 3.75 18.25 3.75H16.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <rect x="8.75" y="1.75" width="6.5" height="4" rx="1" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              <div className="flex-1 border-b border-dashed" style={{ borderColor: 'var(--nope-border)' }} />
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ color: 'var(--nope-accent)' }}>
                <path
                  d="M12 3V13M12 13L12 21M12 13L8 17M12 13L16 17"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="6" r="3" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </div>
            <span className="text-text-tertiary text-micro mt-1 block text-center">Pin in Chrome</span>
          </div>
          <div className="flex-1">
            <span className="text-text-primary block text-sm font-medium">Pin Glitches to your toolbar</span>
            <span className="text-text-tertiary mt-0.5 block text-sm leading-relaxed">
              Click the puzzle icon in Chrome’s toolbar, then the pushpin next to Glitches. Pinned makes the extension
              one click away on every page.
            </span>
            <button
              onClick={dismissPinNudge}
              className="text-accent mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent p-0 text-sm underline-offset-2 hover:underline">
              {pinned ? 'Pinned ✓' : 'Done, I pinned it'}
            </button>
          </div>
        </div>
      </div>

      <nav className="flex w-full items-center justify-between">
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
        <button
          onClick={onNext}
          disabled={!hasSelection}
          className={`btn btn-primary ${hasSelection ? 'cursor-pointer hover:opacity-90' : 'cursor-not-allowed opacity-40'}`}>
          Continue
        </button>
      </nav>
    </div>
  );
}

export { ANNOTATION_ONLY };
