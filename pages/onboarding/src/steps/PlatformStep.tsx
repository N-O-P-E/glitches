import PlatformCard from '../components/PlatformCard';

interface PlatformStepProps {
  onNext: () => void;
  onBack: () => void;
  selectedPlatforms: string[];
  onTogglePlatform: (id: string) => void;
}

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
  {
    id: 'notion',
    name: 'Notion',
    comingSoon: true,
    disabled: true,
    icon: (
      <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor" className="text-text-tertiary">
        <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
      </svg>
    ),
  },
];

export default function PlatformStep({ onNext, onBack, selectedPlatforms, onTogglePlatform }: PlatformStepProps) {
  const hasSelection = selectedPlatforms.length > 0;

  return (
    <div className="animate-in flex flex-col items-center">
      {/* Header */}
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        <span className="text-accent mb-[var(--nope-space-sm)] text-xs font-semibold uppercase tracking-wider">
          Connectors
        </span>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Where do you track issues?</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Select the platforms you use. You can always add more later from Settings.
        </p>
      </div>

      {/* Platform grid */}
      <div className="mb-[var(--nope-space-xl)] grid w-full grid-cols-2 gap-[var(--nope-space-md)]">
        {PLATFORMS.map(platform => (
          <PlatformCard
            key={platform.id}
            name={platform.name}
            icon={platform.icon}
            selected={selectedPlatforms.includes(platform.id)}
            onToggle={() => onTogglePlatform(platform.id)}
            disabled={platform.disabled}
            comingSoon={platform.comingSoon}
          />
        ))}
      </div>

      {/* Navigation buttons */}
      <div className="flex w-full items-center justify-between">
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
          onClick={onNext}
          disabled={!hasSelection}
          className={`bg-text-primary text-bg h-9 rounded-[var(--nope-radius-md)] px-[var(--nope-space-xl)] text-[13px] font-medium transition-opacity ${
            hasSelection ? 'cursor-pointer hover:opacity-90' : 'cursor-not-allowed opacity-40'
          }`}>
          Continue
        </button>
      </div>
    </div>
  );
}
