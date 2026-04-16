# Design System

This document is the source-of-truth map for design tokens, theme settings, and styling layers in the Visual Issue Reporter codebase.

## Canonical Token Sources

- Core tokens (dark/default): `packages/shared/lib/tokens.css`
- Light-mode overrides: `packages/shared/lib/themes.css`
- Shared primitive classes (`.btn`, `.input`, cards, field groups): `packages/ui/global.css`
- Side panel semantic aliases + brand theme bridges: `pages/side-panel/src/index.css`
- Runtime theme registry and storage behavior: `pages/side-panel/src/useTheme.ts`
- Content overlay theme payload (capture/draw UI): `chrome-extension/src/background/index.ts`
- Shared overlay theme type contract: `packages/shared/lib/messages.ts`

## Token Architecture (Layered)

1. **Foundation tokens** (`--nope-`*) live in `tokens.css`
2. **Mode override** (`[data-theme="light"]`) overrides selected `--nope-`* tokens in `themes.css`
3. **App semantic aliases** (`--bg-`*, `--text-*`, `--accent-*`, etc.) are mapped in side-panel `index.css`
4. **Brand themes** (`[data-theme='ask-phill']`, `[data-theme='strix']`) override semantic aliases in side-panel `index.css`
5. **Component classes** in `packages/ui/global.css` consume tokens (buttons, inputs, cards, helpers)

---

## Core Foundation Tokens (`--nope-`*)

### Colors

- `--nope-bg`, `--nope-bg-secondary`, `--nope-bg-tertiary`
- `--nope-border`, `--nope-border-hover`
- `--nope-text-primary`, `--nope-text-secondary`, `--nope-text-tertiary`
- `--nope-accent`, `--nope-accent-5`, `--nope-accent-10`, `--nope-accent-15`, `--nope-accent-25`, `--nope-accent-50`
- `--nope-accent-secondary`, `--nope-accent-secondary-10`, `--nope-accent-secondary-15`
- `--nope-accent-blue`, `--nope-accent-green`, `--nope-accent-green-10`, `--nope-accent-purple`, `--nope-accent-orange`, `--nope-accent-red`, `--nope-accent-red-10`, `--nope-accent-red-40`

### Typography

- Families: `--nope-font-sans`, `--nope-font-mono`
- Sizes: `--nope-text-micro`, `--nope-text-xxs`, `--nope-text-xs`, `--nope-text-sm`, `--nope-text-base`, `--nope-text-lg`, `--nope-text-xl`, `--nope-text-2xl`
- Weights: `--nope-font-normal`, `--nope-font-medium`, `--nope-font-semibold`, `--nope-font-bold`
- Leading: `--nope-leading-tight`, `--nope-leading-normal`, `--nope-leading-relaxed`
- Tracking: `--nope-tracking-tight`, `--nope-tracking-normal`, `--nope-tracking-wide`
- Heading tokens: `--nope-heading-font`, `--nope-heading-weight`, `--nope-heading-tracking`, `--nope-heading-color`
- Label tokens: `--nope-label-size`, `--nope-label-weight`, `--nope-label-color`, `--nope-label-tracking`, `--nope-label-transform`

### Sizing and Shape

- Spacing: `--nope-space-xs`, `--nope-space-sm`, `--nope-space-md`, `--nope-space-lg`, `--nope-space-xl`, `--nope-space-2xl`, `--nope-space-3xl`
- Radius: `--nope-radius-sm`, `--nope-radius-md`, `--nope-radius-lg`, `--nope-radius-xl`, `--nope-radius-2xl`, `--nope-radius-full`
- Icons: `--nope-icon-xs`, `--nope-icon-sm`, `--nope-icon-md`, `--nope-icon-lg`, `--nope-icon-xl`

### Effects and Interactions

- `--nope-shadow-toggle`
- `--nope-glow-card-overlay`
- `--nope-interactive-hover-lift-translate-y`
- `--nope-interactive-hover-lift-shadow`

---

## Component Token Sets

### Buttons

- Primary: `--nope-btn-primary-bg`, `--nope-btn-primary-color`, `--nope-btn-primary-hover-opacity`
- Secondary: `--nope-btn-secondary-bg`, `--nope-btn-secondary-color`, `--nope-btn-secondary-border`
- Ghost: `--nope-btn-ghost-color`, `--nope-btn-ghost-hover-color`
- Accent: `--nope-btn-accent-bg`, `--nope-btn-accent-color`, `--nope-btn-accent-hover-bg`, `--nope-btn-accent-hover-translate-y`, `--nope-btn-accent-hover-shadow`
- Shared sizing: `--nope-btn-height`, `--nope-btn-height-sm`, `--nope-btn-height-lg`, `--nope-btn-padding-x`, `--nope-btn-padding-x-lg`, `--nope-btn-radius`, `--nope-btn-font-size`, `--nope-btn-font-weight`

### Inputs

- `--nope-input-height`
- `--nope-input-bg`
- `--nope-input-border`
- `--nope-input-border-focus`
- `--nope-input-border-error`
- `--nope-input-border-success`
- `--nope-input-radius`
- `--nope-input-padding-x`
- `--nope-input-font-size`
- `--nope-input-color`
- `--nope-input-placeholder`

### Cards

- Base: `--nope-card-bg`, `--nope-card-border`, `--nope-card-padding`, `--nope-card-radius`, `--nope-card-gap`
- Checkbox offset: `--nope-card-checkbox-inset`
- Active: `--nope-card-active-border`, `--nope-card-active-glow`, `--nope-card-active-inner-glow`
- Hover: `--nope-card-hover-border`, `--nope-card-hover-glow`
- Dashed: `--nope-card-dashed-border`, `--nope-card-dashed-style`, `--nope-card-dashed-width`

### Badges

- `--nope-badge-font-size`, `--nope-badge-font-weight`, `--nope-badge-padding`, `--nope-badge-radius`

### Accordion

- `--nope-accordion-radius`, `--nope-accordion-bg`, `--nope-accordion-border`, `--nope-accordion-padding`
- `--nope-accordion-num-size`, `--nope-accordion-num-bg`, `--nope-accordion-num-color`, `--nope-accordion-num-font-size`
- `--nope-accordion-hover-bg`

---

## Motion Tokens

### Durations

- `--nope-duration-fast`, `--nope-duration-normal`, `--nope-duration-slow`, `--nope-duration-slower`, `--nope-duration-slowest`
- `--nope-view-transition-easing`, `--nope-view-transition-duration`

### Easing Families

- Sine: `--nope-ease-in-sine`, `--nope-ease-out-sine`, `--nope-ease-in-out-sine`
- Quad: `--nope-ease-in-quad`, `--nope-ease-out-quad`, `--nope-ease-in-out-quad`
- Cubic: `--nope-ease-in-cubic`, `--nope-ease-out-cubic`, `--nope-ease-in-out-cubic`
- Quart: `--nope-ease-in-quart`, `--nope-ease-out-quart`, `--nope-ease-in-out-quart`
- Quint: `--nope-ease-in-quint`, `--nope-ease-out-quint`, `--nope-ease-in-out-quint`
- Expo: `--nope-ease-in-expo`, `--nope-ease-out-expo`, `--nope-ease-in-out-expo`
- Circ: `--nope-ease-in-circ`, `--nope-ease-out-circ`, `--nope-ease-in-out-circ`
- Back: `--nope-ease-in-back`, `--nope-ease-out-back`, `--nope-ease-in-out-back`
- Elastic: `--nope-ease-out-elastic`

### Spring Curves

- `--nope-spring-fast-duration`, `--nope-spring-fast`
- `--nope-spring-common-duration`, `--nope-spring-common`
- `--nope-spring-bounce-duration`, `--nope-spring-bounce`
- `--nope-spring-fast-bounce-duration`, `--nope-spring-fast-bounce`
- `--nope-spring-slow-bounce-duration`, `--nope-spring-slow-bounce`

### Animation and Dot Grid

- Animation: `--nope-anim-slide-distance`, `--nope-anim-blur-amount`, `--nope-anim-in-duration`, `--nope-anim-in-easing`, `--nope-anim-fade-duration`, `--nope-anim-fade-easing`, `--nope-anim-stagger-delay`
- Dot grid: `--nope-grid-dot-color`, `--nope-grid-dot-highlight`, `--nope-grid-dot-size`, `--nope-grid-gap`, `--nope-grid-opacity`

### Status Dot Tokens

- `--nope-dot-green-bg`, `--nope-dot-green-shadow`
- `--nope-dot-orange-bg`, `--nope-dot-orange-shadow`
- `--nope-dot-red-bg`, `--nope-dot-red-shadow`

---

## Light Mode Overrides (`themes.css`)

`[data-theme="light"]` overrides:

- `--nope-bg`
- `--nope-bg-secondary`
- `--nope-bg-tertiary`
- `--nope-border`
- `--nope-border-hover`
- `--nope-text-primary`
- `--nope-text-secondary`
- `--nope-text-tertiary`
- `--nope-grid-dot-color`
- `--nope-grid-dot-highlight`
- `--nope-grid-opacity`

---

## Side Panel Semantic Alias Tokens

Defined in `pages/side-panel/src/index.css` and consumed heavily by side-panel components.

### Semantic aliases

- Surfaces: `--bg-primary`, `--bg-secondary`, `--bg-hover`, `--bg-input`, `--bg-input-hover`
- Accent: `--accent-primary`, `--accent-hover`, `--accent-subtle`, `--accent-link`, `--accent-gradient`, `--accent-gradient-disabled`, `--accent-10`, `--accent-15`, `--accent-20`
- Text: `--text-primary`, `--text-secondary`, `--text-muted`, `--text-on-accent`
- Border/shadow: `--border-default`, `--border-subtle`, `--border-input`, `--shadow-dropdown`
- Status: `--status-success`, `--status-error`, `--status-warning`, `--success-10`, `--success-20`, `--success-30`, `--error-10`, `--error-30`
- Typography aliases: `--font-heading`, `--font-heading-weight`, `--font-heading-tracking`, `--font-body`, `--font-body-tracking`
- Tool/button aliases: `--tool-border`, `--tool-border-hover`, `--tool-bg-active`, `--tool-bg-hover`, `--tool-text`, `--tool-shadow`, `--tool-shadow-hover`
- Misc: `--heading-color`, `--badge-bg`, `--badge-text`, `--brand-footer-bg`, `--brand-footer-text`

### Brand theme alias overrides

Also in side-panel `index.css`:

- `[data-theme='ask-phill']` overrides alias tokens (palette + type stack + footer/status)
- `[data-theme='strix']` overrides alias tokens (palette + type stack + footer/status)

---

## Runtime Theme Settings and Storage

From `pages/side-panel/src/useTheme.ts`:

- Theme IDs: `default`, `ask-phill`, `strix`
- Base modes: `dark`, `light`, `auto`
- Storage keys:
  - `extensionTheme` (active brand theme)
  - `unlockedThemes` (array of unlocked brand themes)
  - `theme` (base dark/light/auto mode)
- Unlock codes:
  - `askphillanything` -> `ask-phill`
  - `pushboundaries` -> `strix`

Behavior:

- `default` brand uses base mode (`theme`) and system preference when `auto`
- Non-default brand applies `[data-theme=<brand>]` directly
- Theme changes notify background via `UPDATE_ICON_THEME`

---

## Content Overlay Theme System (Screenshot/Canvas UI)

From `chrome-extension/src/background/index.ts` + `packages/shared/lib/messages.ts`.

### Overlay theme contract (`OverlayTheme`)

- `accent`
- `accentLight`
- `surface`
- `textPrimary`
- `textSecondary`
- `border`
- `drawDefault` (optional in type, populated by current runtime themes)

### Overlay theme definitions

- Brand-specific: `ask-phill`, `strix`
- Defaults:
  - `DEFAULT_OVERLAY_THEME_DARK`
  - `DEFAULT_OVERLAY_THEME_LIGHT`
- Resolver: `resolveOverlayTheme(themeId, baseTheme)`

Current drawing-color behavior:

- Dark default -> `drawDefault: #000000`
- Light default -> `drawDefault: #FFFFFF`
- Brand themes provide their own `drawDefault`
- Accent color is reserved for UI accents, not forced as stroke color

---

## Shared UI Primitive Classes

From `packages/ui/global.css`:

- Buttons: `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-accent`, `.btn-full`
- Inputs: `.input`, `.select`
- Field groups: `.field-group`, `.field-group-label`, `.field-group-subtitle`, `.field-group-helper`, `--error`, `--success`
- Card primitives: `.card-header`, `.card-header-title`, `.card-header-status`, `.card-section`, `.card-section--divided`
- Animation helpers: `.animate-in`, `.fade-in`, `.fade-slide-in`, `.stagger-in`

All of these consume `--nope-*` tokens (directly or via semantic aliases).

---

## Implementation Rules (Current Project Standard)

- Prefer token usage over hardcoded values.
- Use class-based CSS, avoid inline style objects in side-panel views/components.
- Keep accent usage consistent:
  - Accent for UI emphasis
  - `drawDefault` for canvas default stroke color
- Use shared hover-lift tokens:
  - `--nope-interactive-hover-lift-translate-y`
  - `--nope-interactive-hover-lift-shadow`

---

## Quick Edit Guide

- Change base design language: edit `packages/shared/lib/tokens.css`
- Change light mode specifics: edit `packages/shared/lib/themes.css`
- Change side-panel semantic/themed look: edit `pages/side-panel/src/index.css`
- Change shared component primitives: edit `packages/ui/global.css`
- Add/remove brand themes or unlock logic: edit `pages/side-panel/src/useTheme.ts`
- Change content overlay palette/drawing defaults: edit `chrome-extension/src/background/index.ts`

