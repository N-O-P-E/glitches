# Settings & Onboarding Redesign

## Summary

Move all settings out of the side panel into dedicated extension pages. Add a full-page onboarding wizard that opens on first install. Adopt mothership's design system (Tailwind + token architecture) across the entire extension. Side panel becomes issue-creation-only.

## Architecture

### New extension pages

| Page | Manifest entry | Purpose | Trigger |
|------|---------------|---------|---------|
| `onboarding.html` | None (opened via `chrome.tabs.create()`) | First-time setup wizard | Auto-opens when no connectors configured |
| `options.html` | `options_page` in manifest | Settings management | Right-click extension > Options, or settings gear in side panel |

Both pages share the same design system, component library, and Tailwind config. They are separate entry points with separate React roots but identical styling.

### Side panel changes

The side panel keeps its current two-step flow (home > create issue) but removes:
- `SetupView` component (moves to options page)
- `OnboardingWizard` component (moves to onboarding page)
- All settings-related state and UI

The side panel adds:
- Connector status indicators with glowing dots in the header area
- Blocked state when no connectors are connected (CTA to open settings page)
- Link to settings page via gear icon

## Onboarding flow

### Steps

1. **Welcome + Invite Code** (combined screen)
   - Robot icon, title, subtitle
   - Feature list: Annotated Screenshots, Screen Recording, Multi-Platform, Auto-fix with Claude Code
   - Invite code section with wizard-hat icon, input, Apply button (indigo accent)
   - B2B banner: "Get your own branded workspace" with magic-wand icon (indigo)
   - "Get started" CTA
   - Invite code states: default, validating (spinner), success (brand reveal transition), error (shake + red)

2. **Pick Platforms**
   - 2x2 grid: GitHub, Jira, Productive, Notion (coming soon, blurred)
   - Dashed borders on unselected cards, solid indigo border + glow on selected
   - Checkmark circles: dashed when unselected, filled indigo with glow when selected
   - Multi-select enabled
   - Only shows setup steps for selected platforms

3. **Platform Setup** (one per selected platform)
   - GitHub: 3-step accordion (create PAT, select scope, paste token)
   - Jira: 3-step accordion (enter details with 2-col inputs, create API token, paste token)
   - Productive: TBD (same accordion pattern)
   - Token states: default (input + Connect), connected (masked token + green dot + user info), error (red dot + shake + error message)

4. **Complete**
   - Green checkmark
   - List of connected platforms with green glowing dots
   - "Start reporting issues" CTA

### Invite code success transition

When an invite code is validated successfully:
1. Spinner in Apply button while validating
2. Checkmark replaces spinner, button goes green
3. Entire page blurs out slowly (1s ease)
4. While blurred, content swaps to branded welcome
5. Page unblurs revealing the new branded theme (colors, logo, name)
6. Continues to platform selection with brand theme applied

## Side panel states

### 1. Home

- **Header:** "VIR" label + settings gear icon
- **Connectors section** (bordered card):
  - GitHub row: logo + repo name + branch + green glowing dot
  - Jira row: logo + board name + defaults + green glowing dot
- **Tools section** (2x2 grid + full-width mic):
  - Select, Canvas, Inspect, Record (icon + label)
  - Microphone off (full-width, icon + label)
  - Dashed border default, solid indigo border + glow on hover
- **Issues on this page** (bordered card):
  - Thumbnail + title + #number + time + avatar + label badge per issue
  - Empty state when no issues found
- **Footer:** Studio N.O.P.E.

### 2. Issue creation

- **Header:** Back button + "New issue" + compact connector pills
- Screenshot preview
- Form: description, labels + assignee (2-col), branch (select), auto-fix toggle
- Submit button

### 3. Success

- Green checkmark icon
- "Issue reported" title
- Created on: GitHub #number + Jira ticket with green dots
- "View on GitHub" button (indigo)
- "Report another issue" link

### 4. Blocked (no connectors)

- Icon + "Connect a platform" title
- Description text
- "Open Settings" CTA button (opens options page)

## Design system

### Token architecture (3 layers)

**Layer 1: CSS Custom Properties** (`--nope-*`)
The single source of truth for all visual values.

```css
:root {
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
  --nope-accent: #5b6cf7;          /* Indigo — primary */
  --nope-accent-secondary: #f97316; /* Orange — secondary (B2B, highlights) */
  --nope-accent-blue: #0070f3;
  --nope-accent-green: #00a67e;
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

  /* Card defaults */
  --nope-card-padding: var(--nope-space-lg);
  --nope-card-gap: var(--nope-space-md);
  --nope-card-radius: var(--nope-radius-lg);

  /* Motion */
  --nope-ease-out-quart: cubic-bezier(.165, .84, .44, 1);
  --nope-ease-out-cubic: cubic-bezier(.215, .61, .355, 1);
  --nope-ease-out-expo: cubic-bezier(.19, 1, .22, 1);
  --nope-spring-duration: .667s;
}
```

**Layer 2: Tailwind `@theme` mapping**

```css
@theme {
  --font-sans: var(--nope-font-sans);
  --font-mono: var(--nope-font-mono);
  --color-bg: var(--nope-bg);
  --color-bg-secondary: var(--nope-bg-secondary);
  --color-bg-tertiary: var(--nope-bg-tertiary);
  --color-border: var(--nope-border);
  --color-border-hover: var(--nope-border-hover);
  --color-text-primary: var(--nope-text-primary);
  --color-text-secondary: var(--nope-text-secondary);
  --color-text-tertiary: var(--nope-text-tertiary);
  --color-accent: var(--nope-accent);
  --color-accent-secondary: var(--nope-accent-secondary);
  --color-accent-green: var(--nope-accent-green);
  --color-accent-red: var(--nope-accent-red);
}
```

Components use: `bg-bg`, `text-text-primary`, `border-border`, `rounded-lg`, etc.

**Layer 3: Theme overrides**

```css
[data-theme="light"] {
  --nope-bg: #ffffff;
  --nope-bg-secondary: #fafafa;
  --nope-bg-tertiary: #f5f5f5;
  --nope-border: #e5e5e5;
  --nope-border-hover: #cccccc;
  --nope-text-primary: #171717;
  --nope-text-secondary: #525252;
  --nope-text-tertiary: #a3a3a3;
}

[data-theme="ask-phill"] {
  --nope-bg: #121212;
  --nope-accent: #de0015;
  --nope-font-sans: "Inter", sans-serif;
  /* ... override only what changes */
}
```

A branded theme is just a set of CSS variable overrides. Zero component changes needed.

### Fonts

- **Primary:** Geist Sans (variable weight 100-900)
- **Monospace:** DM Mono (400, 500)
- Loaded via `@font-face` in shared CSS

### Animations

- `animate-in`: translateY(8px) + opacity, 0.3s ease-out-quart
- `fade-in`: opacity + blur(3px), 0.4s ease-out-quart
- `stagger-in`: children delayed 40ms each
- Spring easings defined as CSS custom properties
- `prefers-reduced-motion` respected — all animations disabled

### Visual elements

- **Dot grid background:** `radial-gradient(circle, rgba(255,255,255,0.18) 1px, transparent 1px)` at 16px intervals
- **Mouse-following highlight:** Same dot pattern at higher opacity, masked with radial gradient following cursor
- **Status dots (Central style):**
  - Green: `background: #82ff8f; box-shadow: inset 0 -1px 3.5px #014406, inset 0 -1px .75px #0dfc21, inset 0 1px 1.5px #9affac, 0 0 9px #26ff00`
  - Orange: same structure with amber tones
  - Red: same structure with red tones

### Component patterns

- **Button primary:** `bg-text-primary text-bg` (inverts with theme)
- **Button secondary:** `bg-bg-tertiary text-text-primary border-border`
- **Input:** `bg-bg-secondary border-border` with focus ring
- **Card:** `border-border rounded-lg bg-bg` (bordered container)
- **Accordion:** Bordered card with numbered steps, collapsible sections
- **Badge:** Small pill with colored background/text
- **Select:** Styled like input with chevron icon

### Icons

Central icon system — SVG paths stored in a registry (`icon-paths.ts`), rendered via `<Icon>` component. Consistent 24x24 viewBox, 1.5 stroke width, round joins.

## Scope

### In scope
- New onboarding page (`pages/onboarding/`)
- New options/settings page (`pages/options/`)
- Shared design system package update (`packages/shared/` or new `packages/ui/`)
- Side panel refactor (remove settings, add connector indicators, blocked state)
- Tailwind setup across all pages
- Token system (CSS variables + Tailwind @theme)
- Dark/light theme toggle
- Manifest update (add `options_page`)

### Out of scope (later)
- Branded themes (Ask Phill, Strix) — architecture is ready, implementation later
- Productive connector — UI placeholder exists, integration later
- Notion connector — shown as blurred/coming soon
- Invite code backend — UI exists, API integration later
- Settings page content — page exists, detailed settings forms later

## Mockups

HTML mockups available in `.superpowers/brainstorm/` directory:
- `09-full-overview.html` — Full onboarding flow (all screens)
- `08-invite-states.html` — Invite code states + brand reveal transition
- `10-sidepanel-states.html` — Side panel: home, creation, success
- `04-accent-colors.html` — Accent color exploration
- `06-dual-accent.html` — Dual accent (indigo + orange) exploration
