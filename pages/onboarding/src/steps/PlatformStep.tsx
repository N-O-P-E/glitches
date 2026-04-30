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
    // Sparkle-pen mark — evokes "freeform / AI-assisted annotation" and has
    // a distinct silhouette vs. the tracker logos above.
    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" className="text-text-primary">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M16.9699 3.46967C17.9531 2.48642 19.5473 2.48642 20.5305 3.46967C21.5138 4.45292 21.5138 6.04708 20.5305 7.03033L7.03052 20.5303C6.04727 21.5136 4.45311 21.5136 3.46986 20.5303C2.48661 19.5471 2.48661 17.9529 3.46986 16.9697L16.9699 3.46967ZM19.4699 4.53033C19.0724 4.13287 18.428 4.13287 18.0305 4.53033L15.3108 7.25L16.7502 8.68934L19.4699 5.96967C19.8673 5.57221 19.8673 4.92779 19.4699 4.53033ZM15.6895 9.75L14.2502 8.31066L4.53052 18.0303C4.13306 18.4278 4.13306 19.0722 4.53052 19.4697C4.92798 19.8671 5.5724 19.8671 5.96986 19.4697L15.6895 9.75Z"
        fill="currentColor"
      />
      <path
        d="M9.85027 2.07454C9.94703 2.02616 10.0255 1.9477 10.0739 1.85094L10.5521 0.894435C10.7364 0.525911 11.2623 0.525911 11.4466 0.894435L11.9248 1.85094C11.9732 1.9477 12.0517 2.02616 12.1484 2.07454L13.1049 2.55279C13.4734 2.73706 13.4734 3.26296 13.1049 3.44722L12.1484 3.92547C12.0517 3.97385 11.9732 4.05232 11.9248 4.14908L11.4466 5.10558C11.2623 5.47411 10.7364 5.47411 10.5521 5.10558L10.0739 4.14908C10.0255 4.05232 9.94703 3.97385 9.85027 3.92547L8.89377 3.44722C8.52525 3.26296 8.52525 2.73706 8.89377 2.55279L9.85027 2.07454Z"
        fill="currentColor"
      />
      <path
        d="M18.8503 13.0745C18.947 13.0262 19.0255 12.9477 19.0739 12.8509L19.5521 11.8944C19.7364 11.5259 20.2623 11.5259 20.4466 11.8944L20.9248 12.8509C20.9732 12.9477 21.0517 13.0262 21.1484 13.0745L22.1049 13.5528C22.4734 13.7371 22.4734 14.263 22.1049 14.4472L21.1484 14.9255C21.0517 14.9739 20.9732 15.0523 20.9248 15.1491L20.4466 16.1056C20.2623 16.4741 19.7364 16.4741 19.5521 16.1056L19.0739 15.1491C19.0255 15.0523 18.947 14.9739 18.8503 14.9255L17.8938 14.4472C17.5252 14.263 17.5252 13.7371 17.8938 13.5528L18.8503 13.0745Z"
        fill="currentColor"
      />
      <path
        d="M4.85027 7.07454C4.94704 7.02616 5.0255 6.9477 5.07388 6.85094L5.55213 5.89443C5.73639 5.52591 6.26229 5.52591 6.44656 5.89444L6.92481 6.85094C6.97319 6.9477 7.05165 7.02616 7.14841 7.07454L8.10492 7.55279C8.47344 7.73706 8.47344 8.26296 8.10492 8.44722L7.14841 8.92547C7.05165 8.97385 6.97319 9.05232 6.92481 9.14908L6.44656 10.1056C6.26229 10.4741 5.73639 10.4741 5.55213 10.1056L5.07388 9.14908C5.0255 9.05232 4.94704 8.97385 4.85027 8.92547L3.89377 8.44722C3.52525 8.26296 3.52525 7.73706 3.89377 7.55279L4.85027 7.07454Z"
        fill="currentColor"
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
        <span className="mb-[var(--nope-space-sm)] text-sm font-semibold uppercase tracking-wider text-accent">
          Connectors
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Where do you track issues?</h1>
        <p className="mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed text-text-secondary">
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
            <span className="block text-sm font-medium text-text-primary">Jira is set up for your workspace</span>
            <span className="mt-0.5 block text-sm leading-relaxed text-text-tertiary">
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
          {/* Real Chrome extensions-menu row — the user already sees this
              literal view when they click the puzzle icon, so showing a
              miniature of it removes any ambiguity about where to click. */}
          <img
            src="./pin-glitches.png"
            alt="Glitches row in Chrome's extensions menu, showing the pin icon"
            className="flex-shrink-0 rounded-[var(--nope-radius-md)] border"
            style={{
              borderColor: 'var(--nope-border)',
              background: 'var(--nope-bg)',
              width: 180,
              height: 'auto',
              display: 'block',
            }}
          />
          <div className="flex-1">
            <span className="block text-sm font-medium text-text-primary">Pin Glitches to your toolbar</span>
            <span className="mt-0.5 block text-sm leading-relaxed text-text-tertiary">
              Click the puzzle icon in Chrome’s toolbar, then the pushpin next to Glitches. Pinned makes the extension
              one click away on every page.
            </span>
            <button
              onClick={dismissPinNudge}
              className="mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent p-0 text-sm text-accent underline-offset-2 hover:underline">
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
