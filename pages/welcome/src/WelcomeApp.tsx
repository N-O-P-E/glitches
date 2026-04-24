import ActivationForm from './ActivationForm';
import DotGridBackground from './components/DotGridBackground';
import { Footer } from './components/Footer';
import { initTheme } from './lib/applyTheme';
import { useEffect, useState } from 'react';

// The five things Glitches does. Each tile behaves as a hover-lift card so
// the screen reads as a grid of tactile chips rather than a flat list.
const FEATURES = [
  {
    title: 'Annotate screenshots',
    description: 'Select, draw, and comment on exactly what’s wrong',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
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
    title: 'Inspect the DOM',
    description: 'Click an element to capture its HTML, styles, and position',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path
          d="M4 4L11.5 11.5M11.5 11.5L4 19M11.5 11.5L19 4M11.5 11.5L19 19"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="11.5" cy="11.5" r="2" fill="currentColor" />
      </svg>
    ),
  },
  {
    title: 'Record screen + mic',
    description: 'Capture a quick video with voice narration to show the issue',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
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
    title: 'Ship to GitHub, Jira, Productive',
    description: 'Post to any of your trackers — or all of them at once',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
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
    description: 'GitHub issues can trigger automatic PRs via Claude Code',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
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

// Integration marquee — cribbed from marketing-site/IntegrationsMarquee so the
// welcome surface ships the same six logos the site advertises. GitHub,
// Productive, Claude, Shopify are brand PNGs/SVGs copied into public/; Jira
// and Chrome are inline SVG because they don't ship an asset file.
const INTEGRATIONS = [
  { name: 'GitHub', src: './github-mark.svg', inline: null as JSX.Element | null },
  {
    name: 'Jira',
    src: null,
    inline: (
      <svg width="24" height="24" viewBox="0 0 24 24">
        <path
          d="M11.571 11.513H0a5.218 5.218 0 0 0 5.232 5.215h2.13v2.057A5.215 5.215 0 0 0 12.575 24V12.518a1.005 1.005 0 0 0-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 0 0 5.215 5.214h2.129v2.058a5.218 5.218 0 0 0 5.215 5.214V6.761a1.003 1.003 0 0 0-1.001-1.004zM23.013 0H11.455a5.215 5.215 0 0 0 5.215 5.215h2.129v2.057A5.215 5.215 0 0 0 24 12.483V1.005A1.001 1.001 0 0 0 23.013 0Z"
          fill="#2684FF"
        />
      </svg>
    ),
  },
  { name: 'Productive', src: './productive-mark.png', inline: null },
  { name: 'Claude', src: './claude-mark.png', inline: null },
  {
    name: 'Chrome',
    src: null,
    inline: (
      <svg width="24" height="24" viewBox="0 0 190.5 190.5">
        <path
          fill="#ffffff"
          d="M95.252 142.873c26.304 0 47.627-21.324 47.627-47.628s-21.323-47.628-47.627-47.628-47.627 21.324-47.627 47.628 21.323 47.628 47.627 47.628z"
        />
        <path
          fill="#229342"
          d="m54.005 119.07-41.24-71.43a95.227 95.227 0 0 0-.003 95.25 95.234 95.234 0 0 0 82.496 47.61l41.24-71.43v-.011a47.613 47.613 0 0 1-17.428 17.443 47.62 47.62 0 0 1-47.632.007 47.62 47.62 0 0 1-17.433-17.437z"
        />
        <path
          fill="#fbc116"
          d="m136.495 119.067-41.239 71.43a95.229 95.229 0 0 0 82.489-47.622A95.24 95.24 0 0 0 190.5 95.248a95.237 95.237 0 0 0-12.772-47.623H95.249l-.01.007a47.62 47.62 0 0 1 23.819 6.372 47.618 47.618 0 0 1 17.439 17.431 47.62 47.62 0 0 1-.001 47.633z"
        />
        <path
          fill="#1a73e8"
          d="M95.252 132.961c20.824 0 37.705-16.881 37.705-37.706S116.076 57.55 95.252 57.55 57.547 74.431 57.547 95.255s16.881 37.706 37.705 37.706z"
        />
        <path
          fill="#e33b2e"
          d="M95.252 47.628h82.479A95.237 95.237 0 0 0 142.87 12.76 95.23 95.23 0 0 0 95.245 0a95.222 95.222 0 0 0-47.623 12.767 95.23 95.23 0 0 0-34.856 34.872l41.24 71.43.011.006a47.62 47.62 0 0 1-.015-47.633 47.61 47.61 0 0 1 41.252-23.815z"
        />
      </svg>
    ),
  },
  { name: 'Shopify', src: './shopify-mark.svg', inline: null },
];

const GlitchesMark = () => (
  <img
    src="./icon-128.png"
    alt="Glitches"
    width={64}
    height={64}
    className="mb-[var(--nope-space-lg)] rounded-[var(--nope-radius-lg)]"
  />
);

// Feature tile — mirrors the marketing-site card pattern (glitches-website
// Home.tsx line 581): rounded-2xl, subtle fill, accent-border on hover. Icon
// top-left, heading + description stacked below. Sized up for a grid-2
// layout on the welcome landing.
const FeatureTile = ({ title, description, icon }: (typeof FEATURES)[number]) => {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="flex flex-col gap-[var(--nope-space-md)] rounded-[var(--nope-radius-xl)] border p-[var(--nope-space-xl)]"
      style={{
        background: 'var(--nope-bg-secondary)',
        borderColor: hovered ? 'var(--nope-accent-25)' : 'var(--nope-border)',
        boxShadow: hovered ? 'var(--nope-interactive-hover-lift-shadow)' : 'none',
        transform: hovered ? 'translateY(var(--nope-interactive-hover-lift-translate-y))' : 'translateY(0)',
        transition:
          'border-color var(--nope-duration-normal) var(--nope-ease-out-cubic), box-shadow var(--nope-duration-normal) var(--nope-ease-out-cubic), transform var(--nope-duration-normal) var(--nope-ease-out-cubic)',
      }}>
      <span
        className="flex h-12 w-12 items-center justify-center rounded-[var(--nope-radius-md)]"
        style={{
          background: 'var(--nope-accent-10)',
          color: 'var(--nope-accent)',
          border: '1px solid var(--nope-accent-15)',
        }}>
        {icon}
      </span>
      <div className="flex flex-col gap-[var(--nope-space-xs)]">
        <span className="text-text-primary text-lg font-semibold leading-tight">{title}</span>
        <span className="text-text-secondary text-sm leading-relaxed">{description}</span>
      </div>
    </div>
  );
};

const IntegrationChip = ({ name, src, inline }: (typeof INTEGRATIONS)[number]) => (
  <span
    className="flex items-center gap-[var(--nope-space-sm)] rounded-[var(--nope-radius-full)] border px-[var(--nope-space-md)] py-[var(--nope-space-xs)]"
    style={{
      background: 'var(--nope-bg-secondary)',
      borderColor: 'var(--nope-border)',
    }}
    title={name}
    aria-label={name}>
    {inline ? (
      <span className="flex h-6 w-6 items-center justify-center">{inline}</span>
    ) : (
      <img src={src ?? ''} alt="" aria-hidden="true" className="h-6 w-6 object-contain" />
    )}
    <span className="text-text-primary text-sm font-medium">{name}</span>
  </span>
);

const WelcomeApp = () => {
  const [mode, setMode] = useState<'landing' | 'activate'>('landing');

  useEffect(() => initTheme(), []);

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      <main className="relative z-[1] flex min-h-screen items-center justify-center px-6 pb-24 pt-16">
        <div className="w-full max-w-3xl">
          {mode === 'landing' ? (
            <div className="fade-slide-in flex flex-col items-center">
              <GlitchesMark />
              <h1 className="text-text-primary text-4xl font-semibold tracking-tight">Welcome to Glitches</h1>
              <p className="text-text-secondary mt-[var(--nope-space-md)] max-w-lg text-center text-base leading-relaxed">
                Report visual bugs directly from your browser — annotated screenshots, screen recordings, DOM
                inspection, and full context, straight to your issue tracker.
              </p>

              {/* Feature tiles — 2-column grid of marketing-site-style cards.
                  Odd count (5) leaves one orphan; we span it across both
                  columns so the last card reads as a full-width closing row. */}
              <div className="stagger-in mt-[var(--nope-space-2xl)] grid w-full grid-cols-1 gap-[var(--nope-space-md)] sm:grid-cols-2">
                {FEATURES.map((feature, i) => (
                  <div key={feature.title} className={i === FEATURES.length - 1 ? 'sm:col-span-2' : ''}>
                    <FeatureTile {...feature} />
                  </div>
                ))}
              </div>

              {/* Integrations row — full set from the marketing site marquee. */}
              <div className="mt-[var(--nope-space-2xl)] flex w-full flex-col items-center gap-[var(--nope-space-md)]">
                <span className="text-text-tertiary text-micro uppercase tracking-wider">Plays nicely with</span>
                <div className="flex flex-wrap items-center justify-center gap-[var(--nope-space-sm)]">
                  {INTEGRATIONS.map(i => (
                    <IntegrationChip key={i.name} {...i} />
                  ))}
                </div>
              </div>

              {/* CTAs — primary sells the plan, secondary is a real bordered
                  button ("Activate or login") so returning users have a
                  genuine control rather than a quiet text link. */}
              <div className="mt-[var(--nope-space-2xl)] flex w-full flex-col items-center gap-[var(--nope-space-sm)]">
                <a
                  href="https://glitches.studionope.nl/pricing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-accent"
                  style={{ height: 52, paddingLeft: 36, paddingRight: 36, fontSize: 15, minWidth: 260 }}>
                  See plans
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ marginLeft: 6 }}>
                    <path
                      d="M13.75 6.75L19.25 12L13.75 17.25M5 12H19"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </a>
                <button
                  onClick={() => setMode('activate')}
                  className="btn btn-secondary"
                  style={{ height: 48, paddingLeft: 36, paddingRight: 36, fontSize: 14, minWidth: 260 }}>
                  Already have a license key? Activate or login
                </button>
              </div>

              <p className="text-text-tertiary mt-[var(--nope-space-lg)] text-sm">Takes about 2 minutes to set up</p>
            </div>
          ) : (
            <div className="fade-slide-in flex flex-col items-center">
              <GlitchesMark />
              <h1 className="text-text-primary text-3xl font-semibold tracking-tight">Activate your key</h1>
              <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-center text-sm leading-relaxed">
                Paste the email you bought with and the key from your activation email.
              </p>

              <div className="border-border bg-bg mt-[var(--nope-space-xl)] w-full max-w-md overflow-hidden rounded-[var(--nope-card-radius)] border p-[var(--nope-card-padding)]">
                <ActivationForm onBack={() => setMode('landing')} />
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default WelcomeApp;
