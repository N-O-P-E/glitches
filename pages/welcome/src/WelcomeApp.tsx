import ActivationForm from './ActivationForm';
import DotGridBackground from './components/DotGridBackground';
import { Footer } from './components/Footer';
import { initTheme } from './lib/applyTheme';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

// ---------------------------------------------------------------
// Feature icons — ported verbatim from glitches-website/Home.tsx
// so the welcome surface matches the marketing site's feature grid
// exactly. Custom shapes (SelectIcon, PencilIcon, InspectIcon,
// RecordIcon, AutoFixIcon) plus three lucide icons (GitBranch, Zap,
// Palette) re-rendered as inline SVG so we don't depend on
// lucide-react inside the extension.
// ---------------------------------------------------------------

type IconProps = { size?: number; color?: string };

const SelectIcon = ({ size = 36, color = '#6A87FF' }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.7 3.75V3.75C4.62304 3.75 3.75 4.62305 3.75 5.7V5.75M18.25 3.75V3.75C19.3546 3.75 20.25 4.64543 20.25 5.75V5.75M3.75 18.25V18.3C3.75 19.377 4.62304 20.25 5.7 20.25V20.25M18.25 20.25V20.25C19.3546 20.25 20.25 19.3546 20.25 18.25V18.25M10.25 3.75H13.75M20.25 10.25V13.75M13.75 20.25H10.25M3.75 13.75V10.25"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const PencilIcon = ({ size = 36, color = '#C77FCB' }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 2.75C6.89137 2.75 2.75 6.89137 2.75 12C2.75 17.1086 6.89137 21.25 12 21.25C17.1086 21.25 21.25 17.1086 21.25 12C21.25 4.29167 9.94444 5.31944 8.40278 9.94444"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const InspectIcon = ({ size = 36, color = '#E5CA55' }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M3.75 4.75C3.75 4.19772 4.19772 3.75 4.75 3.75H7.25C7.80228 3.75 8.25 4.19772 8.25 4.75V7.25C8.25 7.80228 7.80228 8.25 7.25 8.25H4.75C4.19772 8.25 3.75 7.80228 3.75 7.25V4.75Z"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    <path
      d="M15.75 4.75C15.75 4.19772 16.1977 3.75 16.75 3.75H19.25C19.8023 3.75 20.25 4.19772 20.25 4.75V7.25C20.25 7.80228 19.8023 8.25 19.25 8.25H18H16.75C16.1977 8.25 15.75 7.80228 15.75 7.25V6V4.75Z"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    <path
      d="M3.75 16.75C3.75 16.1977 4.19772 15.75 4.75 15.75H7C7.55228 15.75 8 16.1977 8 16.75V18V19.25C8 19.8023 7.55228 20.25 7 20.25H4.75C4.19772 20.25 3.75 19.8023 3.75 19.25V16.75Z"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    <path
      d="M19.7473 14.2136L12.9157 12.2617C12.5164 12.1476 12.1471 12.5169 12.2613 12.9162L14.2131 19.7478C14.3436 20.2045 14.9631 20.2716 15.1883 19.8533L16.7456 16.9612C16.7947 16.87 16.8695 16.7952 16.9607 16.7461L19.8528 15.1888C20.2711 14.9636 20.204 14.3441 19.7473 14.2136Z"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    <path d="M15.75 6H8.25" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <path d="M6 8.25V15.75" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <path d="M18 8.25V10.25" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8 18H10.25" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const RecordIcon = ({ size = 36, color = '#F18D72' }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.25" stroke={color} strokeWidth={1.5} />
    <circle cx="12" cy="12" r="4" fill={color} />
  </svg>
);

const AutoFixIcon = ({ size = 44, color = '#D77757' }: IconProps) => (
  <svg width={size} height={(size * 141) / 208} viewBox="0 0 208 141" fill="none" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M182 56H208V84H182V112H169V140.5H156V112H143V140.5H130V112H78V140.5H65V112H52V140.5H39V112H26V84H0V56H26V0H182V56ZM52 28V56H65V28H52ZM143 28V56H156V28H143Z"
      fill={color}
    />
  </svg>
);

// lucide-react icons used on marketing site — inlined here.
const GitBranchIcon = ({ size = 36, color = '#7AD396' }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <line x1="6" y1="3" x2="6" y2="15" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="18" cy="6" r="3" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="6" cy="18" r="3" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <path d="M18 9a9 9 0 0 1-9 9" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ZapIcon = ({ size = 36, color = '#D95C5C' }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const PaletteIcon = ({ size = 36, color = '#C77FCB' }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="13.5" cy="6.5" r="0.5" fill={color} stroke={color} strokeWidth={1.5} />
    <circle cx="17.5" cy="10.5" r="0.5" fill={color} stroke={color} strokeWidth={1.5} />
    <circle cx="8.5" cy="7.5" r="0.5" fill={color} stroke={color} strokeWidth={1.5} />
    <circle cx="6.5" cy="12.5" r="0.5" fill={color} stroke={color} strokeWidth={1.5} />
    <path
      d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// Full 8-feature set lifted verbatim from glitches-website/Home.tsx:198.
// Colors echo the hero FloatingIcons palette — keep in sync with the
// marketing site when copy or colors change.
type Feature = {
  title: string;
  description: string;
  icon: ReactElement;
};

const FEATURES: Feature[] = [
  {
    title: 'Select & Highlight',
    description:
      'Draw color-coded regions over any part of the page to pinpoint exactly what you are talking about. No more vague bug reports or ambiguous screenshots.',
    icon: <SelectIcon />,
  },
  {
    title: 'Canvas Annotations',
    description:
      'Draw arrows, circle problem areas, add text callouts, or paste images directly on top of the capture. Everything lands in the issue as a single annotated image.',
    icon: <PencilIcon />,
  },
  {
    title: 'DOM Inspector',
    description:
      'Click any element to capture its HTML, CSS classes, and computed dimensions. Developers get the exact selector they need to fix it, right inside the ticket.',
    icon: <InspectIcon />,
  },
  {
    title: 'Screen Recording',
    description:
      'Record your screen with optional microphone narration and toggle the mic mid-recording. Videos embed inline in the GitHub issue, playable without a download.',
    icon: <RecordIcon />,
  },
  {
    title: 'Auto-Fix with Claude Code',
    description:
      'Let Claude analyze the report, the DOM context, and the codebase, then open a pull request with a proposed fix. Powered by Claude Code.',
    icon: <AutoFixIcon size={44} />,
  },
  {
    title: 'GitHub Integration',
    description:
      'Issues are created with labels, assignees, and a target branch baked in. Environment data, console errors, and network state all attached automatically.',
    icon: <GitBranchIcon />,
  },
  {
    title: 'Smart Context',
    description:
      'Browser, viewport size, URL, Shopify shop data, console errors, and network failures travel with every report. Less back-and-forth, faster resolution.',
    icon: <ZapIcon />,
  },
  {
    title: 'Custom Themes',
    description:
      'Unlock brand themes with activation codes. Theme colors apply across the side panel, overlay, and capture UI so the tool feels native to your stack.',
    icon: <PaletteIcon />,
  },
];

// Integration chip row — from glitches-website/Home.tsx's IntegrationsMarquee.
const INTEGRATIONS = [
  { name: 'GitHub', src: './github-mark.svg', inline: null as ReactElement | null },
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
    width={72}
    height={72}
    className="mb-[var(--nope-space-lg)] rounded-[var(--nope-radius-lg)]"
  />
);

// Feature tile — matches glitches-website/Home.tsx:581. Bare icon on a
// subtle fill, serif title, body description. Hover brightens the border
// to the accent-subtle tint. Per-feature colors live on the icon itself,
// not on a badge — the marketing site uses the coloured icon as the
// visual anchor and we do the same here.
const FeatureTile = ({ title, description, icon }: Feature) => {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="flex h-full flex-col gap-[var(--nope-space-md)] rounded-[var(--nope-radius-2xl)] border p-[var(--nope-space-xl)]"
      style={{
        background: 'var(--nope-bg-secondary)',
        borderColor: hovered ? 'var(--nope-accent-25)' : 'var(--nope-border)',
        boxShadow: hovered ? 'var(--nope-interactive-hover-lift-shadow)' : 'none',
        transform: hovered ? 'translateY(var(--nope-interactive-hover-lift-translate-y))' : 'translateY(0)',
        transition:
          'border-color var(--nope-duration-normal) var(--nope-ease-out-cubic), box-shadow var(--nope-duration-normal) var(--nope-ease-out-cubic), transform var(--nope-duration-normal) var(--nope-ease-out-cubic)',
      }}>
      <div className="flex h-11 items-center">{icon}</div>
      <h3
        className="text-text-primary text-xl font-semibold"
        style={{ fontFamily: 'var(--nope-heading-font, var(--nope-font-sans))', letterSpacing: '-0.01em' }}>
        {title}
      </h3>
      <p className="text-text-secondary text-sm leading-relaxed">{description}</p>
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
        <div className="w-full max-w-6xl">
          {mode === 'landing' ? (
            <div className="fade-slide-in flex flex-col items-center">
              <GlitchesMark />
              <h1
                className="text-text-primary text-center text-5xl font-semibold tracking-tight"
                style={{ fontFamily: 'var(--nope-heading-font, var(--nope-font-sans))' }}>
                Welcome to Glitches
              </h1>
              <p className="text-text-secondary mt-[var(--nope-space-md)] max-w-xl text-center text-base leading-relaxed">
                Report visual bugs directly from your browser — annotated screenshots, screen recordings, DOM
                inspection, and full context, straight to your issue tracker.
              </p>

              {/* CTAs above the fold — primary accent button + bordered
                  secondary so the choice is visible without scrolling. */}
              <div className="mt-[var(--nope-space-xl)] flex w-full flex-col items-center gap-[var(--nope-space-sm)]">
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
                <p className="text-text-tertiary mt-[var(--nope-space-xs)] text-sm">Takes about 2 minutes to set up</p>
              </div>

              {/* 8 feature tiles — 2 cols on small, 4 cols on large, matches
                  the marketing-site feature grid at Home.tsx:574. */}
              <div className="stagger-in mt-[var(--nope-space-2xl)] grid w-full grid-cols-1 gap-[var(--nope-space-md)] sm:grid-cols-2 lg:grid-cols-4">
                {FEATURES.map(feature => (
                  <FeatureTile key={feature.title} {...feature} />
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
            </div>
          ) : (
            <div className="fade-slide-in flex flex-col items-center">
              <GlitchesMark />
              <h1
                className="text-text-primary text-3xl font-semibold tracking-tight"
                style={{ fontFamily: 'var(--nope-heading-font, var(--nope-font-sans))' }}>
                Activate your key
              </h1>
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
