// import InviteCodeSection from '../components/InviteCodeSection';

interface WelcomeStepProps {
  onNext: () => void;
  // onBrandApplied?: (brand: { name: string; accent: string }) => void;
}

const FEATURES = [
  {
    title: 'Annotated Screenshots',
    description: 'Select, draw, and comment on exactly what\u2019s wrong',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path
          d="M3.75 5.75C3.75 5.19772 4.19772 4.75 4.75 4.75H19.25C19.8023 4.75 20.25 5.19772 20.25 5.75V17.25C20.25 17.8023 19.8023 18.25 19.25 18.25H4.75C4.19772 18.25 3.75 17.8023 3.75 17.25V5.75Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M7.75 21.25H16.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path
          d="M8.75 9.75L11.25 12.25L8.75 14.75"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    title: 'Screen Recording',
    description: 'Record your screen with voice narration to show the issue',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <circle
          cx="12"
          cy="12"
          r="8.25"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="3.25" fill="currentColor" />
      </svg>
    ),
  },
  {
    title: 'Multi-Platform',
    description: 'Submit issues to GitHub, JIRA, or both at once',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path
          d="M9.75027 5.52371L10.7168 4.55722C13.1264 2.14759 17.0332 2.14759 19.4428 4.55722C21.8524 6.96684 21.8524 10.8736 19.4428 13.2832L18.4742 14.2519M5.52886 9.74513L4.55722 10.7168C2.14759 13.1264 2.1476 17.0332 4.55722 19.4428C6.96684 21.8524 10.8736 21.8524 13.2832 19.4428L14.2478 18.4782M9.5 14.5L14.5 9.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    title: 'Auto-fix with Claude Code',
    description: 'GitHub issues can trigger automatic fixes via Claude Code',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path
          d="M3.75 20.2497L11.5 12.4998"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M17.8386 5.50854C18.2497 5.33894 18.6611 5.75028 18.4915 6.16142L17.2278 9.22477C17.1563 9.3981 17.1878 9.59686 17.3094 9.73961L19.4578 12.2625C19.7461 12.6012 19.482 13.1195 19.0386 13.0852L15.7347 12.83C15.5478 12.8156 15.3685 12.907 15.2703 13.0667L13.5347 15.8896C13.3018 16.2685 12.7272 16.1775 12.6228 15.7452L11.8445 12.5241C11.8004 12.3419 11.6581 12.1996 11.4759 12.1555L8.25484 11.3772C7.82253 11.2728 7.73153 10.6982 8.1104 10.4653L10.9333 8.72974C11.093 8.63154 11.1844 8.45224 11.17 8.2653L10.9148 4.96139C10.8805 4.51796 11.3989 4.25386 11.7375 4.54221L14.2604 6.69064C14.4031 6.8122 14.6019 6.84368 14.7752 6.77218L17.8386 5.50854Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
];

export default function WelcomeStep({ onNext }: WelcomeStepProps) {
  return (
    <div className="animate-in flex flex-col items-center">
      {/* Header area (above the container) */}
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        {/* Robot icon */}
        <div
          className="mb-[var(--nope-space-lg)] flex h-12 w-12 items-center justify-center rounded-[var(--nope-radius-md)]"
          style={{
            background: 'var(--nope-accent-10)',
            border: '1px solid var(--nope-accent-15)',
            color: 'var(--nope-accent)',
          }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-text-primary">
            <path
              d="M12 3.75H6.78125C5.67668 3.75 4.78125 4.64543 4.78125 5.75V11.25C4.78125 12.3546 5.67668 13.25 6.78125 13.25H17.2188C18.3233 13.25 19.2188 12.3546 19.2188 11.25V5.75C19.2188 4.64543 18.3233 3.75 17.2188 3.75H12ZM12 3.75V1.75M8.75 7.75V9.25M15.25 7.75V9.25M5.75 13.25V14.25M5.75 14.25V15C5.75 18.4518 8.54822 21.25 12 21.25C15.4518 21.25 18.25 18.4518 18.25 15V14.25M5.75 14.25L3.75 16.25M18.25 14.25V13.25M18.25 14.25L20.25 16.25"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Welcome to Visual Issue Reporter</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Report visual bugs directly from your browser with annotated screenshots, screen recordings, and full context
          — straight to your issue tracker.
        </p>
      </div>

      {/* Bordered container: features + invite + CTA */}
      <div
        className="bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)]"
        style={{ border: '1px solid var(--nope-accent-10)' }}>
        {/* Feature rows */}
        <div
          className="stagger-in divide-y"
          style={{ '--tw-divide-opacity': 1, borderColor: 'var(--nope-accent-10)' } as React.CSSProperties}>
          {FEATURES.map(feature => (
            <div
              key={feature.title}
              className="flex items-start gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)]">
              <div className="mt-0.5 flex-shrink-0" style={{ color: 'var(--nope-accent)' }}>
                {feature.icon}
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-text-primary text-sm font-medium">{feature.title}</span>
                <span className="text-text-tertiary text-xs">{feature.description}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Invite code section — hidden for now, will be implemented later */}
        {/* <div className="border-border border-t">
          <InviteCodeSection onBrandApplied={onBrandApplied} />
        </div> */}

        {/* CTA button */}
        <div className="border-t p-[var(--nope-card-padding)]" style={{ borderColor: 'var(--nope-accent-10)' }}>
          <button
            onClick={onNext}
            className="bg-text-primary text-bg h-10 w-full cursor-pointer rounded-[var(--nope-radius-md)] text-sm font-medium transition-opacity hover:opacity-90">
            Get started
          </button>
        </div>
      </div>

      {/* Below container */}
      <p className="text-text-tertiary mt-[var(--nope-space-lg)] text-xs">Takes about 2 minutes to set up</p>
    </div>
  );
}
