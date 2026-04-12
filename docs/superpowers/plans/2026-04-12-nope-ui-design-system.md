# Studio N.O.P.E. UI Design System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, reusable React component library in `packages/ui/` covering design tokens, icon system, form system with all states, and layout primitives — then refactor `pages/options/src/OptionsApp.tsx` to consume it.

**Architecture:** All components live in `packages/ui/src/` and export through `packages/ui/index.ts`. Tokens are extended in `packages/shared/lib/tokens.css` and surfaced through `packages/tailwindcss-config`. `OptionsApp.tsx` is decomposed into six card files that import from `@extension/ui`.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3, CSS Custom Properties (`--nope-*`), pnpm workspaces, Vite.

**Spec:** `docs/superpowers/specs/2026-04-12-settings-onboarding-redesign.md`

---

## File Structure

### New files
| Path | Responsibility |
|------|---------------|
| `packages/ui/src/index.ts` | Barrel — re-exports everything |
| `packages/ui/src/primitives/Icon.tsx` | SVG registry + size scale |
| `packages/ui/src/primitives/StatusDot.tsx` | Glowing status indicator |
| `packages/ui/src/primitives/DotGridBackground.tsx` | Animated dot grid |
| `packages/ui/src/form/FormField.tsx` | Label + subtitle + control + feedback wrapper |
| `packages/ui/src/form/InputGroup.tsx` | Input + attached icon button(s) |
| `packages/ui/src/form/FormSection.tsx` | Multi-column field group |
| `packages/ui/src/form/ToggleField.tsx` | Label + subtitle + toggle switch |
| `packages/ui/src/form/TokenField.tsx` | Masked credential input (composed) |
| `packages/ui/src/layout/SettingsCard.tsx` | Card with header: dot + title + status + actions |
| `packages/ui/src/layout/AccordionRow.tsx` | Collapsible border-t section |
| `pages/options/src/cards/GitHubCard.tsx` | GitHub connector card |
| `pages/options/src/cards/JiraCard.tsx` | Jira connector card |
| `pages/options/src/cards/ThemeCard.tsx` | Theme picker card |
| `pages/options/src/cards/WorkspaceCard.tsx` | Company workspace card |
| `pages/options/src/cards/AutoFixCard.tsx` | Claude Code auto-fix card |
| `pages/options/src/cards/AboutCard.tsx` | About / version card |

### Modified files
| Path | Changes |
|------|---------|
| `packages/shared/lib/tokens.css` | Add `--nope-text-micro`, `--nope-text-xxs`, `--nope-radius-2xl`, `--nope-icon-*`, `--nope-shadow-toggle`, `--nope-glow-card` |
| `packages/tailwindcss-config/tailwind.config.ts` | Add `text-micro`, `text-xxs`, `rounded-2xl`, `icon-*` utilities |
| `packages/ui/global.css` | Add `.field-group`, `.card-header`, `.card-section` classes |
| `packages/ui/lib/index.ts` | Re-export `../src/index` |
| `packages/ui/tailwind.config.ts` | Include `src/**/*.tsx` in content |
| `pages/options/src/OptionsApp.tsx` | Replace card inline code with card component imports |

---

## Task 1: Design Token Extensions

**Files:**
- Modify: `packages/shared/lib/tokens.css`
- Modify: `packages/tailwindcss-config/tailwind.config.ts`

- [ ] **Step 1: Add missing tokens to `tokens.css`**

Open `packages/shared/lib/tokens.css`. Inside the `:root, [data-theme="dark"]` block, add after the existing typography section:

```css
/* Font sizes — micro scale */
--nope-text-micro: 10px;   /* helper text: Remove token, Need help? */
--nope-text-xxs: 11px;     /* caption: subtitles, field descriptions */

/* Radius — extended scale */
--nope-radius-2xl: 24px;   /* card containers */

/* Icon sizes */
--nope-icon-xs: 12px;      /* status indicators, inline chevrons */
--nope-icon-sm: 14px;      /* action buttons adjacent to inputs */
--nope-icon-md: 16px;      /* card header icons */
--nope-icon-lg: 20px;      /* page header icons */
--nope-icon-xl: 24px;      /* large decorative icons */

/* Semantic shadows */
--nope-shadow-toggle: 0 1px 3px rgba(0, 0, 0, 0.4);
--nope-glow-card-overlay: rgba(91, 108, 247, 0.08);
```

Also update `--nope-card-radius` to use the new token (find and replace the existing value):

```css
/* Before */
--nope-card-radius: 24px;
/* After */
--nope-card-radius: var(--nope-radius-2xl);
```

- [ ] **Step 2: Add Tailwind utilities to `tailwind.config.ts`**

Open `packages/tailwindcss-config/tailwind.config.ts`. Replace the commented-out fontSize line and add new sections:

```typescript
import type { Config } from 'tailwindcss';

export default {
  theme: {
    extend: {
      fontSize: {
        micro: 'var(--nope-text-micro)',
        xxs: 'var(--nope-text-xxs)',
      },
      colors: {
        // ... existing color config stays ...
      },
      borderRadius: {
        sm: 'var(--nope-radius-sm)',
        md: 'var(--nope-radius-md)',
        lg: 'var(--nope-radius-lg)',
        xl: 'var(--nope-radius-xl)',
        '2xl': 'var(--nope-radius-2xl)',
        full: 'var(--nope-radius-full)',
        card: 'var(--nope-card-radius)',
      },
      // ... rest of config stays ...
    },
  },
  plugins: [],
} as Omit<Config, 'content'>;
```

Keep all existing color, spacing, transitionDuration, transitionTimingFunction entries.

- [ ] **Step 3: Verify build passes**

```bash
pnpm build
```

Expected: 15 successful, 0 errors.

- [ ] **Step 4: Commit**

```bash
git add packages/shared/lib/tokens.css packages/tailwindcss-config/tailwind.config.ts
git commit -m "feat(tokens): add micro/xxs font sizes, 2xl radius, icon scale, semantic shadows"
```

---

## Task 2: CSS Component Classes

**Files:**
- Modify: `packages/ui/global.css`

- [ ] **Step 1: Add `.field-group`, `.card-header`, `.card-section` after existing component classes**

Open `packages/ui/global.css`. At the end of the file, append:

```css
/* ═══════════════════════════════════════
   Field group — label + subtitle + control
   ═══════════════════════════════════════ */

.field-group {
  display: flex;
  flex-direction: column;
}

.field-group-label {
  display: block;
  font-size: var(--nope-text-sm);
  font-weight: var(--nope-font-medium);
  color: var(--nope-text-primary);
  margin-bottom: 2px;
  font-family: var(--nope-font-sans);
}

.field-group-subtitle {
  display: block;
  font-size: var(--nope-text-xxs);
  line-height: var(--nope-leading-relaxed);
  color: var(--nope-text-tertiary);
  margin-bottom: var(--nope-space-md);
  font-family: var(--nope-font-sans);
}

.field-group-helper {
  display: block;
  font-size: var(--nope-text-micro);
  margin-top: var(--nope-space-sm);
  font-family: var(--nope-font-sans);
}

.field-group-helper--error {
  color: var(--nope-accent-red);
}

.field-group-helper--success {
  color: var(--nope-accent-green);
}

/* ═══════════════════════════════════════
   Card header — dot + title + status + actions
   ═══════════════════════════════════════ */

.card-header {
  display: flex;
  align-items: center;
  gap: var(--nope-card-gap);
  padding: var(--nope-card-padding);
  border-bottom: 1px solid var(--nope-border);
}

.card-header-title {
  font-size: var(--nope-text-sm);
  font-weight: var(--nope-font-medium);
  color: var(--nope-text-primary);
  font-family: var(--nope-font-sans);
}

.card-header-status {
  margin-left: auto;
  font-size: var(--nope-text-xs);
  color: var(--nope-text-tertiary);
  font-family: var(--nope-font-sans);
}

/* ═══════════════════════════════════════
   Card section — padded content block
   ═══════════════════════════════════════ */

.card-section {
  padding: var(--nope-card-padding);
}

.card-section--divided {
  border-top: 1px solid var(--nope-border);
}
```

- [ ] **Step 2: Build and verify**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 3: Commit**

```bash
git add packages/ui/global.css
git commit -m "feat(ui): add field-group, card-header, card-section CSS classes"
```

---

## Task 3: `packages/ui` Source Setup

**Files:**
- Create: `packages/ui/src/index.ts`
- Modify: `packages/ui/lib/index.ts`
- Modify: `packages/ui/tailwind.config.ts`

- [ ] **Step 1: Create barrel export file**

Create `packages/ui/src/index.ts`:

```typescript
// Primitives
export * from './primitives/Icon';
export * from './primitives/StatusDot';
export * from './primitives/DotGridBackground';

// Form
export * from './form/FormField';
export * from './form/InputGroup';
export * from './form/FormSection';
export * from './form/ToggleField';
export * from './form/TokenField';

// Layout
export * from './layout/SettingsCard';
export * from './layout/AccordionRow';
```

- [ ] **Step 2: Re-export from lib/index.ts**

Open `packages/ui/lib/index.ts`. Add at the bottom:

```typescript
export * from './utils';
export * from './with-ui';
export * from '../src/index';
```

- [ ] **Step 3: Add src to Tailwind content**

Open `packages/ui/tailwind.config.ts`. Update content:

```typescript
export default {
  content: ['lib/**/*.tsx', 'src/**/*.tsx'],
  presets: [globalConfig],
} satisfies Config;
```

- [ ] **Step 4: Build to verify no errors before adding components**

```bash
pnpm build
```

Expected: build succeeds (src/index.ts exports will fail until components are created — that's OK if TypeScript is lenient; if it fails, add `// export * from './src/index';` comment and uncomment as components are added).

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/index.ts packages/ui/lib/index.ts packages/ui/tailwind.config.ts
git commit -m "feat(ui): scaffold src/ barrel with component exports"
```

---

## Task 4: `Icon` Component

**Files:**
- Create: `packages/ui/src/primitives/Icon.tsx`

- [ ] **Step 1: Create Icon component**

Create `packages/ui/src/primitives/Icon.tsx`:

```typescript
import React from 'react';

export type IconName =
  | 'edit'
  | 'trash'
  | 'check'
  | 'cross'
  | 'copy'
  | 'chevron-down'
  | 'moon'
  | 'sun'
  | 'settings'
  | 'plus'
  | 'minus'
  | 'warning'
  | 'circle'
  | 'refresh';

export type IconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<IconSize, number> = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
};

const PATHS: Record<IconName, React.ReactNode> = {
  edit: (
    <path
      d="M4.75 19.25L9 18.25L18.2929 8.95711C18.6834 8.56658 18.6834 7.93342 18.2929 7.54289L16.4571 5.70711C16.0666 5.31658 15.4334 5.31658 15.0429 5.70711L5.75 15L4.75 19.25Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  trash: (
    <path
      d="M5.75 7.75L6.59115 17.4233C6.68102 18.4568 7.54622 19.25 8.58363 19.25H15.4164C16.4538 19.25 17.319 18.4568 17.4088 17.4233L18.25 7.75M9.75 7.5V6.75C9.75 5.64543 10.6454 4.75 11.75 4.75H12.25C13.3546 4.75 14.25 5.64543 14.25 6.75V7.5M4.75 7.75H19.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  check: (
    <path
      d="M5.75 12.75L9.25 16.25L18.25 7.75"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  cross: (
    <path
      d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  ),
  copy: (
    <path
      d="M15.25 4.75H17.25C18.3546 4.75 19.25 5.64543 19.25 6.75V19.25C19.25 20.3546 18.3546 21.25 17.25 21.25H6.75C5.64543 21.25 4.75 20.3546 4.75 19.25V6.75C4.75 5.64543 5.64543 4.75 6.75 4.75H8.75M15.25 4.75V6.25C15.25 6.80228 14.8023 7.25 14.25 7.25H9.75C9.19772 7.25 8.75 6.80228 8.75 6.25V4.75M15.25 4.75C15.25 3.64543 14.3546 2.75 13.25 2.75H10.75C9.64543 2.75 8.75 3.64543 8.75 4.75"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="round"
    />
  ),
  'chevron-down': (
    <path
      d="M20 9L12.707 16.293a1 1 0 01-1.414 0L4 9"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  ),
  moon: (
    <path
      d="M18.25 15.749C14.316 15.749 11.126 12.388 11.126 8.249C11.126 6.464 11.726 4.824 12.728 3.5C8.124 3.842 4.5 7.67 4.5 12.324C4.5 17.192 8.396 21.124 13.22 21.124C16.543 21.124 19.432 19.282 20.994 16.568C20.148 16.225 19.224 15.749 18.25 15.749Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="5.25" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M12 1.75V2.775M12 21.225V22.25M4.752 4.752L5.477 5.477M18.523 18.523L19.248 19.248M1.75 12H2.775M21.225 12H22.25M19.248 4.752L18.523 5.477M5.477 18.523L4.752 19.248"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </>
  ),
  settings: (
    <>
      <path
        d="M7.878 5.21415L7.17474 5.05186C6.58003 4.91462 5.95657 5.09343 5.525 5.525C5.09343 5.95657 4.91462 6.58003 5.05186 7.17474L5.21415 7.878C5.40122 8.6886 5.06696 9.53036 4.37477 9.99182L3.51965 10.5619C3.03881 10.8825 2.75 11.4221 2.75 12C2.75 12.5779 3.03881 13.1175 3.51965 13.4381L4.37477 14.0082C5.06696 14.4696 5.40122 15.3114 5.21415 16.122L5.05186 16.8253C4.91462 17.42 5.09343 18.0434 5.525 18.475C5.95657 18.9066 6.58003 19.0854 7.17474 18.9481L7.878 18.7858C8.6886 18.5988 9.53036 18.933 9.99182 19.6252L10.5619 20.4804C10.8825 20.9612 11.4221 21.25 12 21.25C12.5779 21.25 13.1175 20.9612 13.4381 20.4804L14.0082 19.6252C14.4696 18.933 15.3114 18.5988 16.122 18.7858L16.8253 18.9481C17.42 19.0854 18.0434 18.9066 18.475 18.475C18.9066 18.0434 19.0854 17.42 18.9481 16.8253L18.7858 16.122C18.5988 15.3114 18.933 14.4696 19.6252 14.0082L20.4804 13.4381C20.9612 13.1175 21.25 12.5779 21.25 12C21.25 11.4221 20.9612 10.8825 20.4804 10.5619L19.6252 9.99182C18.933 9.53036 18.5988 8.6886 18.7858 7.878L18.9481 7.17473C19.0854 6.58003 18.9066 5.95657 18.475 5.525C18.0434 5.09343 17.42 4.91462 16.8253 5.05186L16.122 5.21415C15.3114 5.40122 14.4696 5.06696 14.0082 4.37477L13.4381 3.51965C13.1175 3.03881 12.5779 2.75 12 2.75C11.4221 2.75 10.8825 3.03881 10.5619 3.51965L9.99182 4.37477C9.53036 5.06696 8.6886 5.40122 7.878 5.21415Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M14.75 12C14.75 13.5188 13.5188 14.75 12 14.75C10.4812 14.75 9.25 13.5188 9.25 12C9.25 10.4812 10.4812 9.25 12 9.25C13.5188 9.25 14.75 10.4812 14.75 12Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </>
  ),
  plus: (
    <path
      d="M12 4.75V19.25M4.75 12H19.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  ),
  minus: (
    <path d="M4.75 12H19.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  ),
  warning: (
    <path
      d="M12 9.75V13.25M12 16.25V16.26M10.284 4.298L3.19 16.725C2.456 18.016 3.39 19.625 4.906 19.625H19.094C20.61 19.625 21.544 18.016 20.81 16.725L13.716 4.298C12.979 3.002 11.021 3.002 10.284 4.298Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  ),
  circle: <circle cx="12" cy="12" r="7.25" stroke="currentColor" strokeWidth="1.5" />,
  refresh: (
    <path
      d="M11.25 4.75h-4.5M4.75 9.25v-4.5M4.75 4.75A8.25 8.25 0 1 1 4 12"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
};

export interface IconProps {
  name: IconName;
  size?: IconSize;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
}

export const Icon = ({ name, size = 'sm', className, style, 'aria-label': ariaLabel }: IconProps) => {
  const px = SIZE_MAP[size];
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
      className={className}
      style={style}>
      {PATHS[name]}
    </svg>
  );
};
```

- [ ] **Step 2: Build and verify**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 3: Commit**

```bash
git add packages/ui/src/primitives/Icon.tsx packages/ui/src/index.ts
git commit -m "feat(ui): add Icon component with size scale and SVG registry"
```

---

## Task 5: `StatusDot` and `DotGridBackground` Primitives

**Files:**
- Create: `packages/ui/src/primitives/StatusDot.tsx`
- Create: `packages/ui/src/primitives/DotGridBackground.tsx`

- [ ] **Step 1: Create `StatusDot`**

Create `packages/ui/src/primitives/StatusDot.tsx`:

```typescript
import React from 'react';

export type StatusDotStatus = 'green' | 'orange' | 'red';

const STYLES: Record<StatusDotStatus, { bg: string; shadow: string }> = {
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

export interface StatusDotProps {
  status?: StatusDotStatus;
  size?: number;
  className?: string;
}

export const StatusDot = ({ status = 'green', size = 8, className }: StatusDotProps) => {
  const s = STYLES[status];
  return (
    <div
      className={`flex-none rounded-full${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size, backgroundColor: s.bg, boxShadow: s.shadow }}
    />
  );
};
```

- [ ] **Step 2: Create `DotGridBackground`**

Create `packages/ui/src/primitives/DotGridBackground.tsx`:

```typescript
import React, { useCallback, useEffect, useRef } from 'react';

export const DotGridBackground = () => {
  const highlightRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    const el = highlightRef.current;
    if (!el) return;
    const mask = `radial-gradient(300px circle at ${e.clientX}px ${e.clientY}px, black 0%, transparent 100%)`;
    el.style.maskImage = mask;
    (el.style as unknown as Record<string, string>).WebkitMaskImage = mask;
    el.style.opacity = '0.6';
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (highlightRef.current) highlightRef.current.style.opacity = '0';
  }, []);

  useEffect(() => {
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [handleMouseMove, handleMouseLeave]);

  return (
    <>
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          opacity: 'var(--nope-grid-opacity)',
          backgroundImage: `radial-gradient(circle, var(--nope-grid-dot-color) var(--nope-grid-dot-size), transparent var(--nope-grid-dot-size))`,
          backgroundSize: 'var(--nope-grid-gap) var(--nope-grid-gap)',
        }}
      />
      <div
        ref={highlightRef}
        className="pointer-events-none fixed inset-0 z-0 opacity-0"
        style={{
          transition: `opacity var(--nope-duration-slow) var(--nope-ease-out-cubic)`,
          backgroundImage: `radial-gradient(circle, var(--nope-grid-dot-highlight) var(--nope-grid-dot-size), transparent var(--nope-grid-dot-size))`,
          backgroundSize: 'var(--nope-grid-gap) var(--nope-grid-gap)',
        }}
      />
    </>
  );
};
```

- [ ] **Step 3: Build**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 4: Commit**

```bash
git add packages/ui/src/primitives/StatusDot.tsx packages/ui/src/primitives/DotGridBackground.tsx
git commit -m "feat(ui): add StatusDot and DotGridBackground primitives"
```

---

## Task 6: Form Primitives — `FormField` and `InputGroup`

**Files:**
- Create: `packages/ui/src/form/FormField.tsx`
- Create: `packages/ui/src/form/InputGroup.tsx`

- [ ] **Step 1: Create `FormField`**

Create `packages/ui/src/form/FormField.tsx`:

```typescript
import React from 'react';
import { StatusDot } from '../primitives/StatusDot';

export type FormFieldStatus = 'idle' | 'loading' | 'success' | 'error';

export interface FormFieldProps {
  label?: string;
  subtitle?: React.ReactNode;
  status?: FormFieldStatus;
  message?: string;  // error or success message
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}

export const FormField = ({
  label,
  subtitle,
  status = 'idle',
  message,
  children,
  htmlFor,
  className,
}: FormFieldProps) => (
  <div className={`field-group${className ? ` ${className}` : ''}`}>
    {label && (
      <label htmlFor={htmlFor} className="field-group-label">
        {label}
      </label>
    )}
    {subtitle && <span className="field-group-subtitle">{subtitle}</span>}
    {children}
    {message && (
      <span
        className={`field-group-helper${
          status === 'error'
            ? ' field-group-helper--error'
            : status === 'success'
              ? ' field-group-helper--success'
              : ''
        }`}>
        {status === 'error' && <StatusDot status="red" size={6} />}
        {status === 'success' && <StatusDot status="green" size={6} />}
        {message}
      </span>
    )}
    {status === 'loading' && (
      <span className="field-group-helper" style={{ color: 'var(--nope-text-tertiary)' }}>
        <div
          className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60"
          style={{ marginRight: 'var(--nope-space-xs)' }}
        />
        Validating...
      </span>
    )}
  </div>
);
```

- [ ] **Step 2: Create `InputGroup`**

Create `packages/ui/src/form/InputGroup.tsx`:

```typescript
import React from 'react';
import { Icon, IconName, IconSize } from '../primitives/Icon';

export interface IconButtonProps {
  icon: IconName;
  iconSize?: IconSize;
  onClick: () => void;
  title?: string;
  disabled?: boolean;
  variant?: 'default' | 'primary' | 'danger';
  /** When true, background matches input field (idle state) */
  inputStyle?: boolean;
}

export interface InputGroupProps {
  children: React.ReactNode; // the input element
  buttons: IconButtonProps[];
  className?: string;
}

const VARIANT_STYLES: Record<string, React.CSSProperties> = {
  default: {
    background: 'var(--nope-input-bg)',
    border: '1px solid var(--nope-input-border)',
    color: 'var(--nope-text-tertiary)',
  },
  primary: {
    background: 'var(--nope-text-primary)',
    border: 'none',
    color: 'var(--nope-bg)',
  },
  danger: {
    background: 'var(--nope-input-bg)',
    border: '1px solid var(--nope-input-border)',
    color: 'var(--nope-accent-red)',
  },
};

export const InputGroup = ({ children, buttons, className }: InputGroupProps) => (
  <div className={`flex gap-[var(--nope-space-sm)]${className ? ` ${className}` : ''}`}>
    {children}
    {buttons.map((btn, i) => (
      <button
        key={i}
        onClick={btn.onClick}
        disabled={btn.disabled}
        title={btn.title}
        className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
        style={{
          height: 32,
          width: 32,
          padding: 0,
          flexShrink: 0,
          borderRadius: 'var(--nope-input-radius)',
          ...VARIANT_STYLES[btn.variant ?? 'default'],
        }}>
        <Icon name={btn.icon} size={btn.iconSize ?? 'sm'} />
      </button>
    ))}
  </div>
);
```

- [ ] **Step 3: Build**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 4: Commit**

```bash
git add packages/ui/src/form/FormField.tsx packages/ui/src/form/InputGroup.tsx
git commit -m "feat(ui): add FormField and InputGroup form primitives"
```

---

## Task 7: Form Composites — `FormSection`, `ToggleField`

**Files:**
- Create: `packages/ui/src/form/FormSection.tsx`
- Create: `packages/ui/src/form/ToggleField.tsx`

- [ ] **Step 1: Create `FormSection`**

Create `packages/ui/src/form/FormSection.tsx`:

```typescript
import React from 'react';

export interface FormSectionProps {
  columns?: 1 | 2 | 3;
  divided?: boolean;
  children: React.ReactNode;
  className?: string;
}

const GRID_CLASS: Record<number, string> = {
  1: '',
  2: 'grid grid-cols-2 gap-[var(--nope-space-md)]',
  3: 'grid grid-cols-3 gap-[var(--nope-space-md)]',
};

export const FormSection = ({
  columns = 1,
  divided = false,
  children,
  className,
}: FormSectionProps) => (
  <div
    className={`card-section${divided ? ' card-section--divided' : ''}${
      columns > 1 ? ` ${GRID_CLASS[columns]}` : ''
    }${className ? ` ${className}` : ''}`}>
    {children}
  </div>
);
```

- [ ] **Step 2: Create `ToggleField`**

Create `packages/ui/src/form/ToggleField.tsx`:

```typescript
import React from 'react';

export interface ToggleFieldProps {
  label: string;
  subtitle?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export const ToggleField = ({
  label,
  subtitle,
  checked,
  onChange,
  disabled,
  className,
}: ToggleFieldProps) => (
  <div
    className={`border-border bg-bg-secondary flex items-center gap-[var(--nope-space-md)] rounded-[var(--nope-radius-sm)] border p-[var(--nope-space-md)]${
      disabled ? ' opacity-50' : ''
    }${className ? ` ${className}` : ''}`}>
    <div className="flex-1">
      <div className="text-text-primary text-xs font-medium">{label}</div>
      {subtitle && (
        <div className="text-text-tertiary mt-px text-xxs">{subtitle}</div>
      )}
    </div>
    {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
    <div
      onClick={() => !disabled && onChange(!checked)}
      role="switch"
      aria-checked={checked}
      className="relative h-5 w-9 flex-shrink-0 rounded-full"
      style={{
        background: checked ? 'var(--nope-accent)' : 'var(--nope-border-hover)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        transition: `background var(--nope-duration-fast) var(--nope-ease-out-cubic)`,
      }}>
      <div
        className="absolute top-0.5 h-4 w-4 rounded-full bg-white"
        style={{
          left: checked ? 18 : 2,
          boxShadow: 'var(--nope-shadow-toggle)',
          transition: `left var(--nope-duration-fast) var(--nope-ease-out-cubic)`,
        }}
      />
    </div>
  </div>
);
```

- [ ] **Step 3: Build**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 4: Commit**

```bash
git add packages/ui/src/form/FormSection.tsx packages/ui/src/form/ToggleField.tsx
git commit -m "feat(ui): add FormSection and ToggleField form composites"
```

---

## Task 8: `TokenField` Component

**Files:**
- Create: `packages/ui/src/form/TokenField.tsx`

- [ ] **Step 1: Create `TokenField`**

Create `packages/ui/src/form/TokenField.tsx`:

```typescript
import React, { useState } from 'react';
import { FormField } from './FormField';
import { InputGroup } from './InputGroup';
import { StatusDot } from '../primitives/StatusDot';

export type TokenFieldStatus = 'idle' | 'validating' | 'connected' | 'error';

export interface TokenFieldProps {
  label: string;
  subtitle?: React.ReactNode;
  placeholder?: string;
  status: TokenFieldStatus;
  maskedValue?: string;   // shown when connected (e.g. "ghp_xxxx····xxxx")
  connectedInfo?: string; // shown below input when connected (e.g. "@username · repo scope")
  errorMessage?: string;
  onSave: (value: string) => void;
  onRemove: () => void;
  helpContent?: React.ReactNode; // rendered below when "Need help?" expanded
}

export const TokenField = ({
  label,
  subtitle,
  placeholder,
  status,
  maskedValue,
  connectedInfo,
  errorMessage,
  onSave,
  onRemove,
  helpContent,
}: TokenFieldProps) => {
  const [changing, setChanging] = useState(false);
  const [value, setValue] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const isConnected = status === 'connected' && !changing;
  const isValidating = status === 'validating';
  const hasValue = value.trim().length > 0;

  return (
    <FormField
      label={label}
      subtitle={subtitle}
      status={status === 'error' ? 'error' : 'idle'}
      message={status === 'error' ? errorMessage : undefined}>
      <InputGroup
        buttons={
          isConnected
            ? [
                {
                  icon: 'edit',
                  title: 'Change',
                  variant: 'default',
                  onClick: () => { setChanging(true); setValue(''); },
                },
                {
                  icon: 'trash',
                  title: 'Remove',
                  variant: 'danger',
                  onClick: onRemove,
                },
              ]
            : [
                {
                  icon: isValidating ? 'refresh' : 'check',
                  title: isValidating ? 'Validating...' : 'Save',
                  variant: hasValue ? 'primary' : 'default',
                  disabled: isValidating || !hasValue,
                  onClick: () => onSave(value),
                },
                ...(changing
                  ? [
                      {
                        icon: 'cross' as const,
                        title: 'Cancel',
                        variant: 'default' as const,
                        onClick: () => { setChanging(false); setValue(''); },
                      },
                    ]
                  : []),
              ]
        }>
        <input
          type={isConnected ? 'text' : 'password'}
          value={isConnected ? (maskedValue ?? '') : value}
          onChange={e => {
            setValue(e.target.value);
          }}
          onKeyDown={e => { if (e.key === 'Enter' && hasValue && !isConnected) onSave(value); }}
          placeholder={placeholder}
          disabled={isConnected || isValidating}
          className="input flex-1"
          style={isConnected ? { opacity: 1 } : undefined}
        />
      </InputGroup>

      {isConnected && connectedInfo && (
        <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
          <StatusDot status="green" size={6} />
          <span className="text-text-secondary text-xxs">{connectedInfo}</span>
        </div>
      )}

      {!isConnected && helpContent && (
        <>
          <button
            onClick={() => setHelpOpen(o => !o)}
            className="text-text-tertiary mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-micro hover:underline">
            Need help?
          </button>
          {helpOpen && (
            <div className="text-text-tertiary mt-[var(--nope-space-md)] text-xs">{helpContent}</div>
          )}
        </>
      )}
    </FormField>
  );
};
```

- [ ] **Step 2: Build**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 3: Commit**

```bash
git add packages/ui/src/form/TokenField.tsx
git commit -m "feat(ui): add TokenField — masked credential input with edit/remove/save/cancel"
```

---

## Task 9: Layout Components — `SettingsCard` and `AccordionRow`

**Files:**
- Create: `packages/ui/src/layout/SettingsCard.tsx`
- Create: `packages/ui/src/layout/AccordionRow.tsx`

- [ ] **Step 1: Create `SettingsCard`**

Create `packages/ui/src/layout/SettingsCard.tsx`:

```typescript
import React from 'react';
import { StatusDot, StatusDotStatus } from '../primitives/StatusDot';

export interface SettingsCardProps {
  title: string;
  status?: StatusDotStatus;
  statusLabel?: string;
  headerRight?: React.ReactNode;  // actions in top-right (toggle, badge, etc.)
  children: React.ReactNode;
  className?: string;
}

export const SettingsCard = ({
  title,
  status,
  statusLabel,
  headerRight,
  children,
  className,
}: SettingsCardProps) => (
  <div
    className={`border-border bg-bg w-full overflow-hidden rounded-card border${
      className ? ` ${className}` : ''
    }`}>
    <div className="card-header">
      {status && <StatusDot status={status} />}
      <span className="card-header-title">{title}</span>
      {statusLabel && <span className="card-header-status">{statusLabel}</span>}
      {headerRight && <div className="ml-auto flex items-center gap-[var(--nope-space-sm)]">{headerRight}</div>}
    </div>
    {children}
  </div>
);
```

- [ ] **Step 2: Create `AccordionRow`**

Create `packages/ui/src/layout/AccordionRow.tsx`:

```typescript
import React from 'react';
import { Icon } from '../primitives/Icon';

export interface AccordionRowProps {
  title: string;
  open: boolean;
  onToggle: () => void;
  badge?: React.ReactNode;
  children: React.ReactNode;
}

export const AccordionRow = ({ title, open, onToggle, badge, children }: AccordionRowProps) => (
  <div className="border-border border-t">
    <button
      onClick={onToggle}
      className="group flex w-full cursor-pointer items-center justify-between border-none bg-transparent p-[var(--nope-card-padding)] text-left">
      <div className="flex items-center gap-[var(--nope-space-sm)]">
        <span className="text-text-primary text-xs font-medium">{title}</span>
        {badge}
      </div>
      <Icon
        name="chevron-down"
        size="xs"
        className="text-text-tertiary flex-shrink-0 transition-colors group-hover:text-text-primary"
        style={{
          transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
          transition: `transform var(--nope-duration-normal) var(--nope-ease-out-cubic), color var(--nope-duration-fast) var(--nope-ease-out-cubic)`,
        }}
      />
    </button>
    {open && (
      <div className="border-border border-t px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)] pt-[var(--nope-space-md)]">
        {children}
      </div>
    )}
  </div>
);
```

- [ ] **Step 3: Build**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 4: Commit**

```bash
git add packages/ui/src/layout/SettingsCard.tsx packages/ui/src/layout/AccordionRow.tsx
git commit -m "feat(ui): add SettingsCard and AccordionRow layout components"
```

---

## Task 10: Replace Duplicates in Options Components

**Files:**
- Modify: `pages/options/src/components/StatusDot.tsx` — re-export from `@extension/ui`
- Modify: `pages/options/src/components/DotGridBackground.tsx` — re-export
- Modify: `pages/options/src/components/AccordionStep.tsx` — keep (onboarding-specific, different from AccordionRow)
- Modify: `pages/options/src/components/ThemeToggle.tsx` — keep (options-specific logic)

- [ ] **Step 1: Replace StatusDot in options with UI package version**

Open `pages/options/src/components/StatusDot.tsx`. Replace the entire file content with:

```typescript
// Re-export from shared UI package
export { StatusDot } from '@extension/ui';
export type { StatusDotProps, StatusDotStatus } from '@extension/ui';
```

- [ ] **Step 2: Replace DotGridBackground in options**

Open `pages/options/src/components/DotGridBackground.tsx`. Replace with:

```typescript
// Re-export from shared UI package
export { DotGridBackground } from '@extension/ui';
```

- [ ] **Step 3: Build to verify imports resolve correctly**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 4: Commit**

```bash
git add pages/options/src/components/StatusDot.tsx pages/options/src/components/DotGridBackground.tsx
git commit -m "refactor(options): re-export StatusDot and DotGridBackground from @extension/ui"
```

---

## Task 11: Decompose OptionsApp — GitHub and Jira Cards

**Files:**
- Create: `pages/options/src/cards/GitHubCard.tsx`
- Create: `pages/options/src/cards/JiraCard.tsx`

- [ ] **Step 1: Create `pages/options/src/cards/` directory and `GitHubCard.tsx`**

Extract all GitHub-related state and JSX from `OptionsApp.tsx` into a new file. The card manages its own state for the GitHub token, repos, and changing/validating states. It receives only what it needs to share upward via callbacks.

Create `pages/options/src/cards/GitHubCard.tsx`:

```typescript
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SettingsCard, TokenField, FormField } from '@extension/ui';
import MultiPicker from '../components/MultiPicker'; // local — not yet in ui package

interface GitHubCardProps {
  ref?: React.RefObject<HTMLElement | null>;
  onReposChange?: (repos: string[]) => void; // notify parent (auto-fix needs repo list)
}

export const GitHubCard = React.forwardRef<HTMLElement, GitHubCardProps>(
  ({ onReposChange }, ref) => {
    const [connected, setConnected] = useState(false);
    const [username, setUsername] = useState('');
    const [maskedToken, setMaskedToken] = useState('');
    const [key, setKey] = useState(0); // force TokenField remount on disconnect
    const [allRepos, setAllRepos] = useState<string[]>([]);
    const [selectedRepos, setSelectedRepos] = useState<string[]>([]);
    const [reposLoading, setReposLoading] = useState(false);
    const [tokenError, setTokenError] = useState('');
    const [tokenStatus, setTokenStatus] = useState<'idle' | 'validating' | 'connected' | 'error'>('idle');

    useEffect(() => {
      chrome.storage.local.get(
        ['githubToken', 'githubPat', 'githubPatUser', 'repoList', 'selectedRepos', 'selectedRepo'],
        result => {
          const token = (result.githubToken ?? result.githubPat) as string | undefined;
          if (token) {
            if (!result.githubToken || !result.githubPat) {
              chrome.storage.local.set({ githubToken: token, githubPat: token });
            }
            setConnected(true);
            setMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
            if (result.githubPatUser) setUsername(result.githubPatUser as string);
            else {
              fetch('https://api.github.com/user', {
                headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
              })
                .then(r => (r.ok ? r.json() : null))
                .then(u => { if (u) setUsername(u.login); })
                .catch(() => {});
            }
          }
          const repoList = (result.repoList as string[]) ?? [];
          if (repoList.length) setAllRepos(repoList);
          const multi = result.selectedRepos as string[] | undefined;
          const single = result.selectedRepo as string | undefined;
          const repos = multi?.length ? multi : single ? [single] : [];
          setSelectedRepos(repos);
          onReposChange?.(repos);
        },
      );
    }, [onReposChange]);

    useEffect(() => {
      if (!connected) return;
      setReposLoading(true);
      chrome.storage.local.get(['githubToken', 'githubPat'], result => {
        const token = (result.githubToken ?? result.githubPat) as string;
        if (!token) { setReposLoading(false); return; }
        fetch('https://api.github.com/user/repos?per_page=100&sort=updated', {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
        })
          .then(r => (r.ok ? r.json() : []))
          .then((data: Array<{ full_name: string }>) => {
            const names = data.map(r => r.full_name);
            setAllRepos(names);
            chrome.storage.local.set({ repoList: names });
            setReposLoading(false);
          })
          .catch(() => setReposLoading(false));
      });
    }, [connected]);

    const handleSave = useCallback(async (token: string) => {
      setTokenStatus('validating');
      setTokenError('');
      try {
        const res = await fetch('https://api.github.com/user', {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
        });
        if (res.ok) {
          const user = await res.json();
          await chrome.storage.local.set({ githubToken: token, githubPat: token, githubPatUser: user.login });
          setConnected(true);
          setUsername(user.login);
          setMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
          setTokenStatus('connected');
        } else {
          setTokenStatus('error');
          setTokenError('Invalid or expired token');
        }
      } catch {
        setTokenStatus('error');
        setTokenError('Connection failed');
      }
    }, []);

    const handleRemove = useCallback(() => {
      chrome.storage.local.remove(['githubToken', 'githubPat', 'githubPatUser', 'repoList', 'selectedRepo', 'selectedRepos']);
      setConnected(false);
      setUsername('');
      setMaskedToken('');
      setAllRepos([]);
      setSelectedRepos([]);
      setTokenStatus('idle');
      setKey(k => k + 1);
      onReposChange?.([]);
      chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
    }, [onReposChange]);

    const handleReposChange = (repos: string[]) => {
      setSelectedRepos(repos);
      chrome.storage.local.set({ selectedRepos: repos, selectedRepo: repos[0] ?? '' });
      onReposChange?.(repos);
    };

    return (
      <section ref={ref as React.RefObject<HTMLElement>}>
        <SettingsCard
          title="GitHub"
          status={connected ? 'green' : 'red'}
          statusLabel={connected ? `@${username} · repo scope` : 'Not connected'}>
          <div className="p-[var(--nope-card-padding)]">
            <TokenField
              key={key}
              label="Personal Access Token"
              subtitle={
                <>
                  Used to create issues and upload screenshots.{' '}
                  <a
                    href="https://github.com/settings/tokens/new?scopes=repo&description=Visual+Issue+Reporter"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent underline-offset-2 hover:underline">
                    Create a classic token with repo scope
                  </a>
                  .
                </>
              }
              placeholder="ghp_xxxxxxxxxxxx"
              status={tokenStatus}
              maskedValue={maskedToken}
              connectedInfo={connected ? `@${username} · repo scope` : undefined}
              errorMessage={tokenError}
              onSave={handleSave}
              onRemove={handleRemove}
              helpContent={
                <ol className="list-inside list-decimal space-y-1">
                  <li>Open <a href="https://github.com/settings/tokens" target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">github.com/settings/tokens</a></li>
                  <li>Click <span className="code-inline">Generate new token</span> → <span className="code-inline">Classic</span></li>
                  <li>Select the <span className="code-inline">repo</span> scope</li>
                  <li>Copy the token starting with <span className="code-inline">ghp_</span></li>
                </ol>
              }
            />
          </div>
          {connected && (
            <div className="border-border border-t p-[var(--nope-card-padding)]">
              <span className="text-text-primary mb-0.5 block text-xs font-medium">Repositories</span>
              <MultiPicker
                items={allRepos}
                selected={selectedRepos}
                onChange={handleReposChange}
                loading={reposLoading}
                placeholder="Search repositories..."
              />
            </div>
          )}
        </SettingsCard>
      </section>
    );
  },
);
GitHubCard.displayName = 'GitHubCard';
```

- [ ] **Step 2: Create `JiraCard.tsx`**

Create `pages/options/src/cards/JiraCard.tsx` following the same pattern as GitHubCard but for Jira state. Extract all Jira-related state, effects, and handlers from OptionsApp. The card manages: jiraConnected, jiraDomain, jiraEmail, jiraMaskedToken, jiraKey, jiraTokenInput/Error/Validating, allJiraProjects, selectedJiraProjects, jiraProjectsLoading.

```typescript
import React, { useCallback, useEffect, useState } from 'react';
import { SettingsCard, TokenField, FormSection, FormField } from '@extension/ui';
import MultiPicker from '../components/MultiPicker';

interface JiraCardProps {
  ref?: React.RefObject<HTMLElement | null>;
}

export const JiraCard = React.forwardRef<HTMLElement, JiraCardProps>(
  (_, ref) => {
    const [connected, setConnected] = useState(false);
    const [displayName, setDisplayName] = useState('');
    const [maskedToken, setMaskedToken] = useState('');
    const [domain, setDomain] = useState('');
    const [email, setEmail] = useState('');
    const [key, setKey] = useState(0);
    const [tokenStatus, setTokenStatus] = useState<'idle' | 'validating' | 'connected' | 'error'>('idle');
    const [tokenError, setTokenError] = useState('');
    const [allProjects, setAllProjects] = useState<Array<{ key: string; name: string }>>([]);
    const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
    const [projectsLoading, setProjectsLoading] = useState(false);

    useEffect(() => {
      chrome.storage.local.get(
        ['jiraDomain', 'jiraEmail', 'jiraToken', 'selectedJiraProjects', 'selectedJiraProject', 'jiraProjectList'],
        result => {
          const jd = result.jiraDomain as string | undefined;
          const je = result.jiraEmail as string | undefined;
          const jt = result.jiraToken as string | undefined;
          if (jd) setDomain(jd);
          if (je) setEmail(je);
          if (jd && jt) {
            setConnected(true);
            setMaskedToken(`${jt.slice(0, 4)}····${jt.slice(-4)}`);
            fetch(`https://${jd}/rest/api/3/myself`, {
              headers: { Authorization: `Basic ${btoa(`${je}:${jt}`)}`, Accept: 'application/json' },
            })
              .then(r => (r.ok ? r.json() : null))
              .then(u => { if (u) setDisplayName(u.displayName); })
              .catch(() => {});
          }
          const cached = result.jiraProjectList as Array<{ key: string; name: string }> | undefined;
          if (cached) setAllProjects(cached);
          const multi = result.selectedJiraProjects as string[] | undefined;
          const single = result.selectedJiraProject as string | undefined;
          setSelectedProjects(multi?.length ? multi : single ? [single] : []);
        },
      );
    }, []);

    useEffect(() => {
      if (!connected) return;
      setProjectsLoading(true);
      chrome.runtime
        .sendMessage({ type: 'FETCH_JIRA_PROJECTS' })
        .then((res: { success: boolean; projects?: Array<{ key: string; name: string }> }) => {
          if (res?.success && res.projects) {
            setAllProjects(res.projects);
            chrome.storage.local.set({ jiraProjectList: res.projects });
          }
          setProjectsLoading(false);
        })
        .catch(() => setProjectsLoading(false));
    }, [connected]);

    const handleSave = useCallback(async (token: string) => {
      const trimDomain = domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
      const trimEmail = email.trim();
      if (!trimDomain || !trimEmail) {
        setTokenStatus('error');
        setTokenError('Enter your domain and email first');
        return;
      }
      setTokenStatus('validating');
      try {
        const res = await fetch(`https://${trimDomain}/rest/api/3/myself`, {
          headers: { Authorization: `Basic ${btoa(`${trimEmail}:${token}`)}`, Accept: 'application/json' },
        });
        if (res.ok) {
          const user = await res.json();
          await chrome.storage.local.set({ jiraDomain: trimDomain, jiraEmail: trimEmail, jiraToken: token });
          setConnected(true);
          setDisplayName(user.displayName);
          setMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
          setTokenStatus('connected');
        } else {
          setTokenStatus('error');
          setTokenError('Authentication failed');
        }
      } catch {
        setTokenStatus('error');
        setTokenError('Connection failed');
      }
    }, [domain, email]);

    const handleRemove = useCallback(() => {
      chrome.storage.local.remove(['jiraDomain', 'jiraEmail', 'jiraToken', 'selectedJiraProject', 'selectedJiraProjects', 'jiraProjectList']);
      setConnected(false);
      setDisplayName('');
      setMaskedToken('');
      setDomain('');
      setEmail('');
      setAllProjects([]);
      setSelectedProjects([]);
      setTokenStatus('idle');
      setKey(k => k + 1);
      chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
    }, []);

    const projectLabel = (k: string) => {
      const p = allProjects.find(pr => pr.key === k);
      return p ? `${p.name} (${p.key})` : k;
    };

    return (
      <section ref={ref as React.RefObject<HTMLElement>}>
        <SettingsCard
          title="Jira"
          status={connected ? 'green' : 'red'}
          statusLabel={
            connected ? (displayName ? `${displayName} · ${domain}` : domain) : 'Not connected'
          }>
          {/* Domain & email */}
          <FormSection columns={2} divided>
            <FormField label="Domain" htmlFor="jira-domain">
              <input
                id="jira-domain"
                type="text"
                value={domain}
                onChange={e => setDomain(e.target.value)}
                onBlur={() => {
                  if (connected && domain.trim())
                    chrome.storage.local.set({ jiraDomain: domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, '') });
                }}
                placeholder="yourteam.atlassian.net"
                className="input w-full"
              />
            </FormField>
            <FormField label="Email" htmlFor="jira-email">
              <input
                id="jira-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                onBlur={() => {
                  if (connected && email.trim()) chrome.storage.local.set({ jiraEmail: email.trim() });
                }}
                placeholder="you@company.com"
                className="input w-full"
              />
            </FormField>
          </FormSection>

          {/* API token */}
          <div className="card-section card-section--divided">
            <TokenField
              key={key}
              label="API Token"
              subtitle={
                <>
                  Used to create and manage Jira tickets.{' '}
                  <a href="https://id.atlassian.com/manage/api-tokens" target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
                    Create an API token at id.atlassian.com
                  </a>
                  .
                </>
              }
              placeholder="Your Jira API token"
              status={tokenStatus}
              maskedValue={maskedToken}
              connectedInfo={connected ? `${email} · ${domain}` : undefined}
              errorMessage={tokenError}
              onSave={handleSave}
              onRemove={handleRemove}
              helpContent={
                <ol className="list-inside list-decimal space-y-1">
                  <li>Open <a href="https://id.atlassian.com/manage/api-tokens" target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">id.atlassian.com/manage/api-tokens</a></li>
                  <li>Click <span className="code-inline">Create API token</span></li>
                  <li>Copy the generated token</li>
                </ol>
              }
            />
          </div>

          {/* Projects */}
          {connected && (
            <div className="card-section card-section--divided">
              <span className="text-text-primary mb-0.5 block text-xs font-medium">Projects</span>
              <MultiPicker
                items={allProjects.map(p => p.key)}
                selected={selectedProjects}
                onChange={projects => {
                  setSelectedProjects(projects);
                  chrome.storage.local.set({ selectedJiraProjects: projects, selectedJiraProject: projects[0] ?? '' });
                }}
                loading={projectsLoading}
                placeholder="Search projects..."
                renderLabel={projectLabel}
              />
            </div>
          )}
        </SettingsCard>
      </section>
    );
  },
);
JiraCard.displayName = 'JiraCard';
```

- [ ] **Step 3: Build**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 4: Commit**

```bash
git add pages/options/src/cards/GitHubCard.tsx pages/options/src/cards/JiraCard.tsx
git commit -m "feat(options): extract GitHubCard and JiraCard with TokenField from UI package"
```

---

## Task 12: Decompose Remaining Cards

**Files:**
- Create: `pages/options/src/cards/ThemeCard.tsx`
- Create: `pages/options/src/cards/WorkspaceCard.tsx`
- Create: `pages/options/src/cards/AboutCard.tsx`
- Create: `pages/options/src/cards/AutoFixCard.tsx` (largest — auto-fix logic)

- [ ] **Step 1: Create `ThemeCard.tsx`**

Extract all theme-related state (baseTheme, activeBrandTheme, unlockedThemes, themeCode, themeCodeStatus, companyCode) and handlers (applyTheme, handleActivateThemeCode, handleRemoveTheme) from OptionsApp into:

`pages/options/src/cards/ThemeCard.tsx` — manages the full Theme section: theme picker pills, branded theme code input, activated themes list. Imports `SettingsCard`, `AccordionRow` from `@extension/ui`. Accepts `ref` for scroll-to.

- [ ] **Step 2: Create `WorkspaceCard.tsx`**

Extract: company code input and placeholder connect handler.

`pages/options/src/cards/WorkspaceCard.tsx` — `SettingsCard` with `TokenField` variant for company code. Currently shows placeholder alert; structure ready for real implementation.

- [ ] **Step 3: Create `AboutCard.tsx`**

Extract: version display and Studio N.O.P.E. credit.

`pages/options/src/cards/AboutCard.tsx` — simple `SettingsCard` with version from `chrome.runtime.getManifest().version`.

- [ ] **Step 4: Create `AutoFixCard.tsx`**

Extract: all auto-fix state (anthropicApiKey, anthropicKeyStatus, systemPrompt, selectedModel, autoFixByDefault, repoWorkflowStatus, repoSecretStatus, repoWorkflowCurrentStatus, recheckingRepos, keyCopied, yamlCopied, lastCopiedSnapshot, systemPromptOpen, howItWorksOpen) and all handlers from OptionsApp.

`pages/options/src/cards/AutoFixCard.tsx` — receives `selectedRepos` as prop (from GitHubCard via parent), manages everything else internally. Imports `SettingsCard`, `AccordionRow`, `ToggleField`, `TokenField` from `@extension/ui`.

- [ ] **Step 5: Build after all four are created**

```bash
pnpm build
```

Expected: 15 successful.

- [ ] **Step 6: Commit**

```bash
git add pages/options/src/cards/
git commit -m "feat(options): extract ThemeCard, WorkspaceCard, AboutCard, AutoFixCard"
```

---

## Task 13: Simplify `OptionsApp.tsx` to Pure Compositor

**Files:**
- Modify: `pages/options/src/OptionsApp.tsx`

- [ ] **Step 1: Replace OptionsApp with compositor**

Replace `pages/options/src/OptionsApp.tsx` with a clean compositor that:
- Keeps minimal shared state: `selectedRepos` (passed to AutoFixCard as prop)
- Imports all six card components
- Renders the 3-column grid
- Removes all the inline card code (now in card files)

```typescript
import DotGridBackground from './components/DotGridBackground';
import { GitHubCard } from './cards/GitHubCard';
import { JiraCard } from './cards/JiraCard';
import { ThemeCard } from './cards/ThemeCard';
import { AutoFixCard } from './cards/AutoFixCard';
import { WorkspaceCard } from './cards/WorkspaceCard';
import { AboutCard } from './cards/AboutCard';
import { useRef, useState } from 'react';

export default function OptionsApp() {
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);

  const githubRef = useRef<HTMLElement>(null);
  const jiraRef = useRef<HTMLElement>(null);
  const appearanceRef = useRef<HTMLElement>(null);
  const autofixRef = useRef<HTMLElement>(null);
  const aboutRef = useRef<HTMLElement>(null);

  const section = new URLSearchParams(window.location.search).get('section') ?? undefined;

  // Scroll to section on mount (same logic as before)
  // ... (copy the scroll useEffect here)

  const version = chrome.runtime.getManifest().version;

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />
      <div className="relative z-[1] mx-auto max-w-5xl px-6 py-12">
        {/* Page header */}
        {/* ... settings icon + title ... */}

        <div className="fade-slide-in grid grid-cols-3 items-start gap-[var(--nope-space-xl)]">
          <GitHubCard ref={githubRef} onReposChange={setSelectedRepos} />
          <JiraCard ref={jiraRef} />
          <ThemeCard ref={appearanceRef} />
          <AutoFixCard ref={autofixRef} className="col-span-2" selectedRepos={selectedRepos} />
          <WorkspaceCard />
          <AboutCard ref={aboutRef} className="col-span-3" version={version} />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Build**

```bash
pnpm build
```

Expected: 15 successful, OptionsApp.tsx now < 80 lines.

- [ ] **Step 3: Lint**

```bash
pnpm lint
```

Expected: 0 errors.

- [ ] **Step 4: Final commit**

```bash
git add pages/options/src/OptionsApp.tsx
git commit -m "refactor(options): OptionsApp is now pure compositor — 80 lines, 6 card components"
```

- [ ] **Step 5: Push**

```bash
git push origin feature/jira-integration
```

---

## Self-Review

**Spec coverage:**
- ✅ Token additions (Task 1)
- ✅ CSS classes (Task 2)
- ✅ Tailwind utilities for new tokens (Task 1)
- ✅ Icon component with size scale (Task 4)
- ✅ StatusDot, DotGridBackground deduplicated (Tasks 5, 10)
- ✅ FormField with all states (Task 6)
- ✅ InputGroup for input+buttons pattern (Task 6)
- ✅ FormSection multi-column (Task 7)
- ✅ ToggleField (Task 7)
- ✅ TokenField composed from primitives (Task 8)
- ✅ SettingsCard (Task 9)
- ✅ AccordionRow using Icon (Task 9)
- ✅ OptionsApp decomposed into 6 cards (Tasks 11-13)
- ✅ Barrel export from packages/ui (Task 3)

**Gaps to watch during implementation:**
- `MultiPicker` component is still local to options page — not yet extracted to `@extension/ui`. This is intentional (YAGNI until another page needs it).
- `TokenField` in Task 8 has an internal `useState` for the `changing` state. When used in GitHubCard, the card also has a `key` prop to force remount on disconnect — these don't conflict but implementer should be aware.
- `AutoFixCard.tsx` (Task 12) is the most complex extraction — the implementer should copy all auto-fix state/handlers from the current OptionsApp carefully before deleting them.
