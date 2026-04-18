# Settings & Onboarding Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move settings to dedicated pages, add full-page onboarding wizard, adopt mothership design system with Tailwind token architecture.

**Architecture:** Two new extension pages (onboarding + options) as separate Vite entry points in the monorepo. Shared design tokens via CSS custom properties mapped to Tailwind `@theme`. Side panel stripped of settings, gains connector indicators and blocked state. All styling flows from `--nope-*` tokens — zero hardcoded values.

**Tech Stack:** React 18, Vite, Tailwind CSS 3, TypeScript, Chrome MV3, pnpm workspaces + Turborepo.

**Spec:** `docs/superpowers/specs/2026-04-10-settings-onboarding-redesign.md`

---

## File Structure

### New files

| Path | Responsibility |
|------|---------------|
| `pages/onboarding/` | Onboarding page entry point (React app) |
| `pages/onboarding/index.html` | HTML entry |
| `pages/onboarding/src/index.tsx` | React root mount |
| `pages/onboarding/src/index.css` | Imports shared tokens + Tailwind |
| `pages/onboarding/src/OnboardingApp.tsx` | Wizard router (step state machine) |
| `pages/onboarding/src/steps/WelcomeStep.tsx` | Welcome + invite code + B2B banner |
| `pages/onboarding/src/steps/PlatformStep.tsx` | Platform picker (2x2 grid) |
| `pages/onboarding/src/steps/GitHubSetupStep.tsx` | GitHub PAT accordion |
| `pages/onboarding/src/steps/JiraSetupStep.tsx` | Jira credentials accordion |
| `pages/onboarding/src/steps/CompleteStep.tsx` | Success + summary |
| `pages/onboarding/src/components/InviteCodeSection.tsx` | Invite input + states + B2B banner |
| `pages/onboarding/src/components/PlatformCard.tsx` | Selectable platform card with glow |
| `pages/onboarding/src/components/TokenInput.tsx` | Token input with default/success/error states |
| `pages/onboarding/src/components/AccordionStep.tsx` | Numbered accordion item |
| `pages/onboarding/src/components/DotGridBackground.tsx` | Dot grid + mouse highlight |
| `pages/onboarding/src/components/ProgressBar.tsx` | Top progress bar + step dots |
| `pages/onboarding/src/components/StatusDot.tsx` | Central-style glowing dot (green/orange/red) |
| `pages/onboarding/package.json` | Package config |
| `pages/onboarding/vite.config.mts` | Vite config (outputs to `dist/onboarding/`) |
| `pages/onboarding/tsconfig.json` | TypeScript config |
| `packages/shared/lib/tokens.css` | Design token definitions (`--nope-*` variables) |
| `packages/shared/lib/themes.css` | Light theme + brand overrides |

### Modified files

| Path | Changes |
|------|---------|
| `chrome-extension/manifest.ts` | Add `options_page: 'options/index.html'` |
| `chrome-extension/src/background/index.ts` | Add `chrome.runtime.onInstalled` listener to auto-open onboarding |
| `packages/tailwindcss-config/tailwind.config.ts` | Extend with token-based colors, fonts, spacing, radius |
| `packages/ui/global.css` | Import `tokens.css` + `themes.css`, replace hardcoded body styles |
| `pages/side-panel/src/SidePanel.tsx` | Remove SetupView/OnboardingWizard, add blocked state |
| `pages/side-panel/src/views/HomeView.tsx` | Add connector card with status dots, restyle tools |
| `pages/side-panel/src/index.css` | Migrate from inline CSS vars to importing shared tokens |
| `pnpm-workspace.yaml` | Already includes `pages/*` — no change needed |

---

## Task 1: Design Token Foundation

**Files:**
- Create: `packages/shared/lib/tokens.css`
- Create: `packages/shared/lib/themes.css`
- Modify: `packages/ui/global.css`
- Modify: `packages/tailwindcss-config/tailwind.config.ts`

- [ ] **Step 1: Create the token CSS file**

Create `packages/shared/lib/tokens.css` with all `--nope-*` variables. These are the single source of truth — every visual value in the entire extension resolves to one of these.

```css
/* packages/shared/lib/tokens.css */

/* ── Dark theme (default) ── */
:root,
[data-theme="dark"] {
  /* Backgrounds */
  --nope-bg: #000000;
  --nope-bg-secondary: #0a0a0a;
  --nope-bg-tertiary: #111111;

  /* Borders */
  --nope-border: #1a1a1a;
  --nope-border-hover: #333333;

  /* Text */
  --nope-text-primary: #ededed;
  --nope-text-secondary: #888888;
  --nope-text-tertiary: #666666;

  /* Accents */
  --nope-accent: #5b6cf7;
  --nope-accent-secondary: #f97316;
  --nope-accent-blue: #0070f3;
  --nope-accent-green: #00a67e;
  --nope-accent-purple: #7c3aed;
  --nope-accent-orange: #f5a623;
  --nope-accent-red: #ee5555;

  /* Typography */
  --nope-font-sans: "Geist Sans", system-ui, sans-serif;
  --nope-font-mono: "DM Mono", monospace;

  /* Spacing */
  --nope-space-xs: 4px;
  --nope-space-sm: 8px;
  --nope-space-md: 12px;
  --nope-space-lg: 16px;
  --nope-space-xl: 24px;

  /* Radius */
  --nope-radius-sm: 6px;
  --nope-radius-md: 10px;
  --nope-radius-lg: 14px;
  --nope-radius-xl: 20px;
  --nope-radius-full: 99px;

  /* Card */
  --nope-card-padding: var(--nope-space-lg);
  --nope-card-gap: var(--nope-space-md);
  --nope-card-radius: var(--nope-radius-lg);

  /* Easings */
  --nope-ease-out-quart: cubic-bezier(.165, .84, .44, 1);
  --nope-ease-out-cubic: cubic-bezier(.215, .61, .355, 1);
  --nope-ease-out-expo: cubic-bezier(.19, 1, .22, 1);
  --nope-ease-out-back: cubic-bezier(.175, .885, .32, 1.275);

  /* Status dot shadows (Central-style) */
  --nope-dot-green-bg: #82ff8f;
  --nope-dot-green-shadow: inset 0 -1px 3.5px #014406, inset 0 -1px .75px #0dfc21, inset 0 1px 1.5px #9affac, 0 0 9px #26ff00;
  --nope-dot-orange-bg: #ffc46e;
  --nope-dot-orange-shadow: inset 0 -1px 3.5px #6b3a00, inset 0 -1px .75px #fca50d, inset 0 1px 1.5px #ffe0a8, 0 0 9px #ffa200;
  --nope-dot-red-bg: #ff8282;
  --nope-dot-red-shadow: inset 0 -1px 3.5px #440101, inset 0 -1px .75px #fc210d, inset 0 1px 1.5px #ffacac, 0 0 9px #ff2600;
}
```

- [ ] **Step 2: Create the themes file**

Create `packages/shared/lib/themes.css` with light theme and placeholder brand overrides.

```css
/* packages/shared/lib/themes.css */

/* ── Light theme ── */
[data-theme="light"] {
  --nope-bg: #ffffff;
  --nope-bg-secondary: #fafafa;
  --nope-bg-tertiary: #f5f5f5;
  --nope-border: #e5e5e5;
  --nope-border-hover: #cccccc;
  --nope-text-primary: #171717;
  --nope-text-secondary: #525252;
  --nope-text-tertiary: #a3a3a3;
  /* Accents stay the same in light mode */
}

/* ── Brand overrides (architecture-ready, content later) ── */
/* [data-theme="ask-phill"] { ... } */
/* [data-theme="strix"] { ... } */
```

- [ ] **Step 3: Update Tailwind config to use tokens**

Modify `packages/tailwindcss-config/tailwind.config.ts`:

```ts
import type { Config } from 'tailwindcss';

export default {
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: 'var(--nope-bg)',
          secondary: 'var(--nope-bg-secondary)',
          tertiary: 'var(--nope-bg-tertiary)',
        },
        border: {
          DEFAULT: 'var(--nope-border)',
          hover: 'var(--nope-border-hover)',
        },
        text: {
          primary: 'var(--nope-text-primary)',
          secondary: 'var(--nope-text-secondary)',
          tertiary: 'var(--nope-text-tertiary)',
        },
        accent: {
          DEFAULT: 'var(--nope-accent)',
          secondary: 'var(--nope-accent-secondary)',
          blue: 'var(--nope-accent-blue)',
          green: 'var(--nope-accent-green)',
          purple: 'var(--nope-accent-purple)',
          orange: 'var(--nope-accent-orange)',
          red: 'var(--nope-accent-red)',
        },
      },
      fontFamily: {
        sans: 'var(--nope-font-sans)',
        mono: 'var(--nope-font-mono)',
      },
      borderRadius: {
        sm: 'var(--nope-radius-sm)',
        md: 'var(--nope-radius-md)',
        lg: 'var(--nope-radius-lg)',
        xl: 'var(--nope-radius-xl)',
        full: 'var(--nope-radius-full)',
      },
      spacing: {
        xs: 'var(--nope-space-xs)',
        sm: 'var(--nope-space-sm)',
        md: 'var(--nope-space-md)',
        lg: 'var(--nope-space-lg)',
        xl: 'var(--nope-space-xl)',
      },
    },
  },
  plugins: [],
} as Omit<Config, 'content'>;
```

- [ ] **Step 4: Update global CSS to import tokens**

Modify `packages/ui/global.css`:

```css
@import '../../shared/lib/tokens.css';
@import '../../shared/lib/themes.css';
@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  font-family: var(--nope-font-sans);
  background: var(--nope-bg);
  color: var(--nope-text-primary);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

/* Animations */
@keyframes animate-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes fade-in {
  from { opacity: 0; filter: blur(3px); }
  to { opacity: 1; filter: blur(0); }
}

.animate-in { animation: animate-in .3s var(--nope-ease-out-quart) both; }
.fade-in { animation: fade-in .4s var(--nope-ease-out-quart) both; }

.stagger-in > * { opacity: 0; animation: animate-in .3s var(--nope-ease-out-quart) both; }
.stagger-in > *:nth-child(1) { animation-delay: 0ms; }
.stagger-in > *:nth-child(2) { animation-delay: 40ms; }
.stagger-in > *:nth-child(3) { animation-delay: 80ms; }
.stagger-in > *:nth-child(4) { animation-delay: 120ms; }
.stagger-in > *:nth-child(5) { animation-delay: 160ms; }
.stagger-in > *:nth-child(6) { animation-delay: 200ms; }

@media (prefers-reduced-motion: reduce) {
  .animate-in, .fade-in, .stagger-in > * {
    animation: none;
    opacity: 1;
  }
}
```

- [ ] **Step 5: Build and verify tokens load**

Run: `pnpm build`
Expected: All packages build successfully. No CSS errors.

- [ ] **Step 6: Commit**

```bash
git add packages/shared/lib/tokens.css packages/shared/lib/themes.css packages/ui/global.css packages/tailwindcss-config/tailwind.config.ts
git commit -m "feat: add design token foundation with CSS custom properties and Tailwind mapping"
```

---

## Task 2: Onboarding Page Scaffold

**Files:**
- Create: `pages/onboarding/index.html`
- Create: `pages/onboarding/package.json`
- Create: `pages/onboarding/vite.config.mts`
- Create: `pages/onboarding/tsconfig.json`
- Create: `pages/onboarding/src/index.tsx`
- Create: `pages/onboarding/src/index.css`
- Create: `pages/onboarding/src/OnboardingApp.tsx`
- Create: `pages/onboarding/src/components/DotGridBackground.tsx`
- Create: `pages/onboarding/src/components/ProgressBar.tsx`
- Modify: `chrome-extension/manifest.ts`
- Modify: `chrome-extension/src/background/index.ts`

- [ ] **Step 1: Create package.json**

Copy the pattern from `pages/side-panel/package.json` but name it `@extension/onboarding`. Include `@extension/tailwindcss-config`, `@extension/ui`, `@extension/shared` as dependencies.

- [ ] **Step 2: Create vite.config.mts**

```ts
import { resolve } from 'node:path';
import { withPageConfig } from '@extension/vite-config';

const rootDir = resolve(import.meta.dirname);
const srcDir = resolve(rootDir, 'src');

export default withPageConfig({
  resolve: {
    alias: {
      '@src': srcDir,
    },
  },
  build: {
    outDir: resolve(rootDir, '..', '..', 'dist', 'onboarding'),
  },
});
```

- [ ] **Step 3: Create index.html**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Visual Issue Reporter — Setup</title>
  </head>
  <body>
    <div id="app-container"></div>
    <script type="module" src="./src/index.tsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Create tsconfig.json**

Copy from `pages/side-panel/tsconfig.json`, adjust paths.

- [ ] **Step 5: Create index.css**

```css
@import '@extension/ui/global.css';

@font-face {
  font-family: "Geist Sans";
  src: url("./fonts/Geist-Variable.woff2") format("woff2");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: "DM Mono";
  src: url("./fonts/DMMono-Regular.woff2") format("woff2");
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}
```

Copy Geist Sans and DM Mono woff2 files from mothership's `public/fonts/` into `pages/onboarding/src/fonts/`.

- [ ] **Step 6: Create index.tsx**

```tsx
import { createRoot } from 'react-dom/client';
import OnboardingApp from './OnboardingApp';
import './index.css';

const root = document.getElementById('app-container');
if (root) {
  createRoot(root).render(<OnboardingApp />);
}
```

- [ ] **Step 7: Create OnboardingApp.tsx skeleton**

```tsx
import { useState } from 'react';
import DotGridBackground from './components/DotGridBackground';
import ProgressBar from './components/ProgressBar';

type Step = 'welcome' | 'platforms' | 'github' | 'jira' | 'productive' | 'complete';

export default function OnboardingApp() {
  const [step, setStep] = useState<Step>('welcome');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);

  return (
    <div className="min-h-screen bg-bg relative font-sans">
      <DotGridBackground />
      <ProgressBar step={step} />
      <div className="flex-1 flex items-start justify-center px-xl pt-xl pb-16">
        <div className="w-full max-w-lg">
          {/* Steps will be added in subsequent tasks */}
          <h1 className="text-2xl font-semibold text-text-primary tracking-tight">
            Welcome to Visual Issue Reporter
          </h1>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 8: Create DotGridBackground.tsx**

```tsx
import { useCallback, useRef } from 'react';

export default function DotGridBackground() {
  const highlightRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    const el = highlightRef.current;
    if (!el) return;
    el.style.maskImage = `radial-gradient(300px circle at ${e.clientX}px ${e.clientY}px, black 0%, transparent 100%)`;
    (el.style as any).WebkitMaskImage = el.style.maskImage;
    el.style.opacity = '0.6';
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (highlightRef.current) highlightRef.current.style.opacity = '0';
  }, []);

  return (
    <>
      <div
        className="fixed inset-0 pointer-events-none opacity-60"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.18) 1px, transparent 1px)',
          backgroundSize: '16px 16px',
        }}
        onMouseMove={handleMouseMove as any}
        onMouseLeave={handleMouseLeave}
      />
      <div
        ref={highlightRef}
        className="fixed inset-0 pointer-events-none opacity-0 transition-opacity duration-300"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.4) 1px, transparent 1px)',
          backgroundSize: '16px 16px',
        }}
      />
    </>
  );
}
```

- [ ] **Step 9: Create ProgressBar.tsx**

```tsx
interface ProgressBarProps {
  step: string;
  totalSteps?: number;
  currentIndex?: number;
}

export default function ProgressBar({ totalSteps = 3, currentIndex = 0 }: ProgressBarProps) {
  return (
    <>
      <div className="fixed top-0 left-0 right-0 z-10 h-[2px] bg-border">
        <div
          className="h-full bg-text-primary transition-all duration-500 ease-out"
          style={{ width: `${((currentIndex + 1) / totalSteps) * 100}%` }}
        />
      </div>
      <div className="flex justify-center gap-1.5 pt-14 pb-4">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === currentIndex ? 'w-6 bg-text-primary' : i < currentIndex ? 'w-1.5 bg-text-tertiary' : 'w-1.5 bg-border'
            }`}
          />
        ))}
      </div>
    </>
  );
}
```

- [ ] **Step 10: Add auto-open on install**

In `chrome-extension/src/background/index.ts`, add near the top of the file:

```ts
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('onboarding/index.html') });
  }
});
```

- [ ] **Step 11: Build and verify**

Run: `pnpm build`
Expected: `dist/onboarding/index.html` exists. Load unpacked extension, verify onboarding page opens.

- [ ] **Step 12: Commit**

```bash
git add pages/onboarding/ chrome-extension/src/background/index.ts
git commit -m "feat: scaffold onboarding page with dot grid, progress bar, and auto-open on install"
```

---

## Task 3: Shared UI Components

**Files:**
- Create: `pages/onboarding/src/components/StatusDot.tsx`
- Create: `pages/onboarding/src/components/AccordionStep.tsx`
- Create: `pages/onboarding/src/components/TokenInput.tsx`
- Create: `pages/onboarding/src/components/PlatformCard.tsx`

These are reusable components used across multiple onboarding steps. Build them before the steps that use them.

- [ ] **Step 1: Create StatusDot.tsx**

The Central-style glowing dot. Takes a `status` prop of `'green' | 'orange' | 'red'`.

```tsx
type Status = 'green' | 'orange' | 'red';

const styles: Record<Status, { bg: string; shadow: string }> = {
  green: {
    bg: 'var(--nope-dot-green-bg)',
    shadow: 'var(--nope-dot-green-shadow)',
  },
  orange: {
    bg: 'var(--nope-dot-orange-bg)',
    shadow: 'var(--nope-dot-orange-shadow)',
  },
  red: {
    bg: 'var(--nope-dot-red-bg)',
    shadow: 'var(--nope-dot-red-shadow)',
  },
};

export default function StatusDot({ status = 'green', size = 8 }: { status?: Status; size?: number }) {
  const s = styles[status];
  return (
    <div
      className="rounded-full flex-none"
      style={{ width: size, height: size, backgroundColor: s.bg, boxShadow: s.shadow }}
    />
  );
}
```

- [ ] **Step 2: Create AccordionStep.tsx**

Numbered accordion item matching the spec design. Collapsible with chevron.

```tsx
import { useState, type ReactNode } from 'react';

interface AccordionStepProps {
  number: number;
  title: string | ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  numberStyle?: React.CSSProperties;
}

export default function AccordionStep({ number, title, defaultOpen = false, children, numberStyle }: AccordionStepProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-b border-border last:border-b-0">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)] w-full text-left hover:bg-bg-secondary transition-colors cursor-pointer"
      >
        <span
          className="w-5 h-5 rounded-full bg-border-hover flex items-center justify-center text-[10px] font-semibold text-text-primary flex-shrink-0"
          style={numberStyle}
        >
          {number}
        </span>
        <span className="flex-1 text-sm text-text-primary">{title}</span>
        <svg
          width={12}
          height={12}
          viewBox="0 0 24 24"
          fill="none"
          className={`text-text-tertiary transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        >
          <path d="M20 9L12.707 16.293a1 1 0 01-1.414 0L4 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <div className="px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)] pl-12">
          {children}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Create TokenInput.tsx**

Input with 3 states: default, connected (green dot + user info), error (red dot + message). Same layout in all states — no layout jump.

```tsx
import { useState } from 'react';
import StatusDot from './StatusDot';

type TokenState = 'default' | 'validating' | 'connected' | 'error';

interface TokenInputProps {
  onConnect: (token: string) => Promise<{ success: boolean; username?: string; error?: string }>;
  connectedInfo?: { username: string; maskedToken: string; detail: string };
}

export default function TokenInput({ onConnect, connectedInfo }: TokenInputProps) {
  const [state, setState] = useState<TokenState>(connectedInfo ? 'connected' : 'default');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(connectedInfo);

  const handleConnect = async () => {
    if (!token.trim()) return;
    setState('validating');
    const result = await onConnect(token.trim());
    if (result.success) {
      setState('connected');
      setInfo({ username: result.username ?? '', maskedToken: `${token.slice(0, 4)}····${token.slice(-4)}`, detail: '' });
    } else {
      setState('error');
      setError(result.error ?? 'Invalid or expired token');
    }
  };

  return (
    <div>
      <div className="flex gap-sm">
        <input
          type={state === 'connected' ? 'text' : 'password'}
          value={state === 'connected' ? info?.maskedToken ?? '' : token}
          onChange={(e) => { setToken(e.target.value); if (state === 'error') setState('default'); }}
          onKeyDown={(e) => e.key === 'Enter' && handleConnect()}
          placeholder="ghp_xxxxxxxxxxxx"
          disabled={state === 'connected' || state === 'validating'}
          className={`flex-1 h-8 px-md bg-bg-secondary border rounded-md text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-colors ${
            state === 'error' ? 'border-accent-red/40' : state === 'connected' ? 'border-accent-green/30' : 'border-border'
          }`}
        />
        <button
          onClick={state === 'connected' ? () => { setState('default'); setToken(''); setInfo(undefined); } : handleConnect}
          disabled={state === 'validating'}
          className="h-8 px-lg bg-text-primary text-bg rounded-md text-sm font-medium cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {state === 'validating' ? '...' : state === 'connected' ? 'Change' : state === 'error' ? 'Retry' : 'Connect'}
        </button>
      </div>
      {state === 'connected' && info && (
        <div className="flex items-center gap-sm mt-sm">
          <StatusDot status="green" />
          <span className="text-xs text-text-secondary">
            <strong className="text-text-primary font-medium">{info.username}</strong>
            {info.detail && ` · ${info.detail}`}
          </span>
        </div>
      )}
      {state === 'error' && (
        <div className="flex items-center gap-sm mt-sm">
          <StatusDot status="red" />
          <span className="text-xs text-accent-red">{error}</span>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Create PlatformCard.tsx**

Selectable card with dashed border, glow on selection, checkmark circle.

```tsx
import type { ReactNode } from 'react';

interface PlatformCardProps {
  name: string;
  icon: ReactNode;
  selected: boolean;
  onToggle: () => void;
  disabled?: boolean;
  comingSoon?: boolean;
}

export default function PlatformCard({ name, icon, selected, onToggle, disabled, comingSoon }: PlatformCardProps) {
  return (
    <button
      onClick={disabled ? undefined : onToggle}
      className={`
        relative flex flex-col items-center justify-center gap-md p-lg
        rounded-xl cursor-pointer transition-all duration-200 overflow-hidden bg-bg
        ${selected
          ? 'border border-solid border-accent/50 shadow-[0_0_20px_rgba(91,108,247,0.15),0_0_40px_rgba(91,108,247,0.08)]'
          : 'border border-dashed border-border-hover'
        }
        ${disabled ? 'cursor-default' : 'hover:border-border-hover'}
        ${comingSoon ? '' : ''}
      `}
      disabled={disabled}
    >
      {/* Glow effect */}
      {selected && (
        <div className="absolute inset-0 rounded-xl bg-[radial-gradient(circle_at_50%_30%,rgba(91,108,247,0.12),transparent_70%)]" />
      )}
      {/* Checkmark circle */}
      {!comingSoon && (
        <div className={`absolute top-md right-md w-5 h-5 rounded-full flex items-center justify-center z-[1] transition-all ${
          selected ? 'bg-accent shadow-[0_0_10px_rgba(91,108,247,0.5)]' : 'border-[1.5px] border-dashed border-border-hover'
        }`}>
          {selected && (
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
              <path d="M4.75 12.75L10 18.25L19.25 5.75" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          )}
        </div>
      )}
      <div className={`relative z-[1] ${comingSoon ? 'blur-[1.5px] opacity-60' : ''}`}>{icon}</div>
      <span className={`relative z-[1] text-sm font-medium ${comingSoon ? 'text-text-tertiary blur-[1.5px] opacity-60' : 'text-text-primary'}`}>
        {name}
      </span>
    </button>
  );
}
```

- [ ] **Step 5: Build and verify components compile**

Run: `pnpm build`
Expected: No TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add pages/onboarding/src/components/
git commit -m "feat: add shared UI components — StatusDot, AccordionStep, TokenInput, PlatformCard"
```

---

## Task 4: Welcome Step

**Files:**
- Create: `pages/onboarding/src/steps/WelcomeStep.tsx`
- Create: `pages/onboarding/src/components/InviteCodeSection.tsx`
- Modify: `pages/onboarding/src/OnboardingApp.tsx`

- [ ] **Step 1: Create InviteCodeSection.tsx**

The invite code input with wizard-hat icon, B2B banner, glow effect. Handles default/validating/success/error states.

- [ ] **Step 2: Create WelcomeStep.tsx**

Robot icon, title, subtitle, feature list (4 items), invite code section, "Get started" CTA. All inside one bordered container.

- [ ] **Step 3: Wire into OnboardingApp**

Import WelcomeStep, render it when `step === 'welcome'`, wire `onNext` to advance to `'platforms'`.

- [ ] **Step 4: Build and test visually**

Run: `pnpm dev`, load extension, open onboarding page.
Expected: Welcome screen renders with mothership styling, dot grid, progress bar.

- [ ] **Step 5: Commit**

```bash
git add pages/onboarding/src/steps/WelcomeStep.tsx pages/onboarding/src/components/InviteCodeSection.tsx pages/onboarding/src/OnboardingApp.tsx
git commit -m "feat: add welcome step with invite code section and B2B banner"
```

---

## Task 5: Platform Selection Step

**Files:**
- Create: `pages/onboarding/src/steps/PlatformStep.tsx`
- Modify: `pages/onboarding/src/OnboardingApp.tsx`

- [ ] **Step 1: Create PlatformStep.tsx**

2x2 grid using PlatformCard. GitHub, Jira, Productive, Notion (coming soon). Official SVG logos for each. Back + Continue navigation.

- [ ] **Step 2: Wire into OnboardingApp**

Pass `selectedPlatforms` state down. Only advance to setup steps for selected platforms.

- [ ] **Step 3: Build and test**

Run: `pnpm dev`. Click through from Welcome to Platforms. Verify selection works, glow appears, Notion is blurred.

- [ ] **Step 4: Commit**

```bash
git add pages/onboarding/src/steps/PlatformStep.tsx pages/onboarding/src/OnboardingApp.tsx
git commit -m "feat: add platform selection step with GitHub, Jira, Productive, Notion cards"
```

---

## Task 6: GitHub Setup Step

**Files:**
- Create: `pages/onboarding/src/steps/GitHubSetupStep.tsx`
- Modify: `pages/onboarding/src/OnboardingApp.tsx`

- [ ] **Step 1: Create GitHubSetupStep.tsx**

3-step accordion (AccordionStep): create PAT, select repo scope, paste token (TokenInput). Privacy note. Back + Skip navigation. Calls `CHECK_TOKEN_STATUS` / validates via GitHub API.

- [ ] **Step 2: Wire into OnboardingApp**

Only shown if 'github' is in selectedPlatforms.

- [ ] **Step 3: Build and test**

Verify accordion opens/closes, token validation works, connected state shows username.

- [ ] **Step 4: Commit**

```bash
git add pages/onboarding/src/steps/GitHubSetupStep.tsx pages/onboarding/src/OnboardingApp.tsx
git commit -m "feat: add GitHub setup step with PAT accordion and token validation"
```

---

## Task 7: Jira Setup Step

**Files:**
- Create: `pages/onboarding/src/steps/JiraSetupStep.tsx`
- Modify: `pages/onboarding/src/OnboardingApp.tsx`

- [ ] **Step 1: Create JiraSetupStep.tsx**

3-step accordion: enter Atlassian details (domain + email, 2-col layout + project/issue type selects), create API token instructions, paste token. Privacy note. Back + Skip.

- [ ] **Step 2: Wire into OnboardingApp**

Only shown if 'jira' is in selectedPlatforms.

- [ ] **Step 3: Build and test**

- [ ] **Step 4: Commit**

```bash
git add pages/onboarding/src/steps/JiraSetupStep.tsx pages/onboarding/src/OnboardingApp.tsx
git commit -m "feat: add Jira setup step with credentials accordion"
```

---

## Task 8: Complete Step

**Files:**
- Create: `pages/onboarding/src/steps/CompleteStep.tsx`
- Modify: `pages/onboarding/src/OnboardingApp.tsx`

- [ ] **Step 1: Create CompleteStep.tsx**

Green checkmark, "You're all set" title, connected platforms list with StatusDots, "Start reporting issues" CTA that closes the tab and opens the side panel.

- [ ] **Step 2: Wire into OnboardingApp and finalize step routing**

Complete the step state machine. Mark onboarding as complete in `chrome.storage.local`.

- [ ] **Step 3: Build and test full flow**

Walk through all steps: Welcome > Platforms > GitHub > Jira > Complete. Verify storage is set.

- [ ] **Step 4: Commit**

```bash
git add pages/onboarding/src/steps/CompleteStep.tsx pages/onboarding/src/OnboardingApp.tsx
git commit -m "feat: add completion step and finalize onboarding flow"
```

---

## Task 9: Side Panel — Remove Settings, Add Blocked State

**Files:**
- Modify: `pages/side-panel/src/SidePanel.tsx`
- Modify: `pages/side-panel/src/views/HomeView.tsx`
- Modify: `pages/side-panel/src/index.css`

- [ ] **Step 1: Update SidePanel.tsx**

Remove `SetupView` import and rendering. Remove `OnboardingWizard` import and rendering. Add blocked state: when no connectors connected, show a centered message with "Open Settings" button that calls `chrome.tabs.create({ url: chrome.runtime.getURL('onboarding/index.html') })`.

- [ ] **Step 2: Update HomeView.tsx connector section**

Replace current header with connector card showing GitHub repo/branch + Jira board with StatusDots. Group in bordered container.

- [ ] **Step 3: Restyle tools in HomeView.tsx**

Update ToolButton component to use dashed borders (default), solid indigo border + glow (hover). Add labels back to all tools. Add microphone button as full-width.

- [ ] **Step 4: Update index.css**

Import shared tokens. Migrate CSS custom properties to use `--nope-*` variables. Keep branded theme overrides for now but mapped to new token names.

- [ ] **Step 5: Build and test**

Load extension. Verify side panel shows connector card, restyled tools, no settings. Test blocked state by clearing storage.

- [ ] **Step 6: Commit**

```bash
git add pages/side-panel/src/
git commit -m "feat: strip settings from side panel, add connector indicators and blocked state"
```

---

## Task 10: Manifest Update + Settings Page Placeholder

**Files:**
- Modify: `chrome-extension/manifest.ts`
- Create: `pages/options/` (minimal scaffold)

- [ ] **Step 1: Add options_page to manifest**

```ts
// In chrome-extension/manifest.ts, add to the manifest object:
options_page: 'options/index.html',
```

- [ ] **Step 2: Create minimal options page scaffold**

Same pattern as onboarding page but minimal content: "Settings coming soon. Use the onboarding page to configure connectors." Links back to onboarding. This is a placeholder — full settings content comes in a future PR.

- [ ] **Step 3: Build and test**

Right-click extension icon > Options should open the settings page.

- [ ] **Step 4: Commit**

```bash
git add chrome-extension/manifest.ts pages/options/
git commit -m "feat: add options page placeholder and register in manifest"
```

---

## Task 11: Dark/Light Theme Toggle

**Files:**
- Create: `pages/onboarding/src/components/ThemeToggle.tsx`
- Modify: `pages/onboarding/src/OnboardingApp.tsx`

- [ ] **Step 1: Create ThemeToggle.tsx**

Button that toggles `data-theme` attribute on `document.documentElement` between `dark` and `light`. Persists to `chrome.storage.local`. Sun/moon icon.

- [ ] **Step 2: Add to onboarding header**

Place in top-right corner of the onboarding page, next to the close button.

- [ ] **Step 3: Test both themes**

Toggle between dark and light. Verify all tokens resolve correctly — backgrounds, text, borders, accents.

- [ ] **Step 4: Commit**

```bash
git add pages/onboarding/src/components/ThemeToggle.tsx pages/onboarding/src/OnboardingApp.tsx
git commit -m "feat: add dark/light theme toggle with storage persistence"
```

---

## Task 12: Final Integration + Cleanup

**Files:**
- Modify: various

- [ ] **Step 1: Remove old OnboardingWizard**

Delete `pages/side-panel/src/components/OnboardingWizard.tsx` and all its imports/references.

- [ ] **Step 2: Remove old SetupView**

Delete `pages/side-panel/src/views/SetupView.tsx` and all its imports/references. Move any settings logic that's still needed to background service worker messages.

- [ ] **Step 3: Full build test**

Run: `pnpm build`
Expected: Clean build, no TypeScript errors, no unused imports.

- [ ] **Step 4: Full lint**

Run: `pnpm lint`
Expected: 0 errors (warnings OK).

- [ ] **Step 5: Manual QA**

1. Install fresh (clear extension data) — onboarding should auto-open
2. Walk through full onboarding flow
3. Verify side panel shows connectors after setup
4. Verify side panel shows blocked state when no connectors
5. Right-click > Options opens settings page
6. Theme toggle works in onboarding
7. Token validation works for GitHub and Jira

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: complete settings/onboarding redesign — remove old views, final cleanup"
```
