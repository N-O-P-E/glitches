# Changelog

All notable changes to Visual Issue Reporter will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [1.3.8] - 2026-03-27

### Fixed
- **Stale branch cleanup**: Before Claude starts, the workflow now deletes any leftover `claude/issue-{number}-*` branches from previous cancelled or failed runs. This prevents the `fatal: a branch named '...' already exists` error that was blocking re-runs.
- Workflow v10

## [1.3.7] - 2026-03-27

### Fixed
- **Auto-fix workflow trigger**: Restored `label_trigger: auto-fix` to both `claude-code-action` steps. The action's internal trigger check requires this input to recognize `issues.labeled` events — without it, it defaults to looking for a `claude` label and returns `Trigger result: false`, producing no output.
- Workflow v9: includes concurrency group label suffix (v8), theme check step (v8), and the label_trigger fix (v9)

## [1.3.6] - 2026-03-27

### Added
- **Theme Check after Claude's fix**: After Claude commits its changes, the workflow now runs Shopify Theme Check on any `.liquid` files that were modified. Diffs the Claude branch against `main`, skips if no Liquid files were touched, runs `theme-check` on only the changed files with `continue-on-error: true`.
- Workflow v8

## [1.3.5] - 2026-03-27

### Fixed
- The "System prompt changed" warning was incorrectly shown even when all repos already had the current workflow version deployed. Now suppressed when all repos have the current version marker — only appears when the user actually needs to re-copy and commit.

## [1.3.4] - 2026-03-27

### Fixed
- When 2+ repos are configured and all are ready, the status now shows **"2/2 repos ready"** (green) instead of just "Ready". Single repo still shows "Ready".

## [1.3.3] - 2026-03-27

### Fixed
- **Auto-fix workflow being silently skipped**: When the extension creates an issue with both `visual-issue` and `auto-fix` labels, GitHub fires 3 events nearly simultaneously. All 3 shared the same concurrency group — with `cancel-in-progress: true`, the last event always won (the `visual-issue` label, alphabetically after `auto-fix`), cancelling the auto-fix run. Fix: append the label name to the concurrency group for `issues.labeled` events so each runs in its own isolated group.
- Workflow v7

## [1.3.2] - 2026-03-27

### Fixed
- Background page could still be scrolled while the screenshot annotation overlay was open. Now sets `document.body.style.overflow = 'hidden'` on overlay activation and restores on dismiss. Recording mode is excluded.

## [1.3.1] - 2026-03-27

### Fixed
- Branch and repo `<select>` dropdowns showed the chevron icon tiling across the entire background instead of appearing once in the right corner. Root cause: `background` CSS shorthand resetting `background-repeat` to `repeat`. Switched to `backgroundColor` to avoid the conflict.

## [1.3.0] - 2026-03-27

### Fixed
- **Claude now understands the annotation color system**: Comments use any of the 8 colors (purple, red, amber, green, blue, pink, white, black) — not just yellow. Same color = same problem. Purple is the default color. Stroke width signals emphasis level.
- Workflow v6

## [1.2.9] - 2026-03-27

### Added
- **Comprehensive issue reading**: Claude now reads every section of the issue — Recording, Screenshot, Description, Details (including Editor URL for Shopify), Environment (zoom, color scheme, pixel ratio, browser), Console Errors, and HTML Snippet. Workflow v5.

## [1.2.8] - 2026-03-27

### Fixed
- **Claude can now see issue screenshots**: Added `Bash(curl:*)` to allowed tools so Claude can use `curl` with `$GITHUB_TOKEN` to download screenshots stored as private GitHub release assets. Updated system prompt to instruct Claude to extract and download the screenshot before starting work.
- Workflow v4

## [1.2.7] - 2026-03-27

### Fixed
- Workflow v3: bot/human concurrency split prevents self-cancellation
- Block bot-added labels from re-triggering the workflow (fixes 'higher priority waiting request' cancellation)
- Remove `label_trigger` from action steps (was causing auto-fix label feedback loop)
- Bump version marker to v3 for outdated detection

## [1.2.6] - 2026-03-27

### Added
- Detect outdated workflow YAML per repo — shows 'Outdated' (amber) instead of 'Ready' when the workflow file exists but is an old version
- Added version marker (v2) to generated YAML; re-copy YAML + commit to a repo upgrades it to current

## [1.2.5] - 2026-03-27

### Fixed
- Shorten YAML button label ('Copy YAML' / 'Re-copy YAML')
- Replace triangle alert icon with chat-bubble warning icon
- Fix missing gap between stale warning and repo checklist

## [1.2.4] - 2026-03-27

### Fixed
- Fix tiling chevron pattern on branch/repo select inputs
- Fix height inconsistency between native selects and custom label/assignee dropdowns
- Fix workflow self-cancellation: bot reply comments no longer cancel in-progress human-triggered runs

## [1.2.3] - 2026-03-27

### Fixed
- All input fields in Create Issue now share the same visual tokens — padding, font size, border radius, and label spacing are uniform
- Long repo names, branch names, and assignee logins now truncate correctly with ellipsis
- Branch selector no longer jumps in height while loading — shows a shimmer skeleton that exactly matches the loaded control size

## [1.2.2] - 2026-03-27

### Added
- Repo & branch switching in Create Issue — change target repository and branch directly from the issue creation form
- Smarter auto-fix visibility: "Auto-fix with Claude Code" toggle is hidden when the selected repo hasn't finished setup

## [1.2.1] - 2026-03-27

### Fixed
- **Auto-fix workflow fallback model**: when the primary model hits 529 overloaded errors, automatically retries with a fallback (defaults to Haiku 4.5, override via `CLAUDE_FALLBACK_MODEL` repo variable)
- **Dynamic model**: workflow uses `vars.CLAUDE_MODEL` so you can change models without re-committing the YAML
- **Stale detection**: extension warns when model or system prompt has changed since the last YAML copy
- Fixed race condition where auto-fix was silently canceled when an issue was created with the auto-fix toggle enabled
- Fixed page issues URL matching logic

## [1.2.0] - 2026-03-27

### Added
- **Screen Recording**: record your tab with optional microphone narration, draw on the page while recording, auto-upload video to GitHub
- Improved home view with better issue cards
- Online status indicator
- Microphone permission page for better UX
- Enhanced content-ui overlay
- CLAUDE.md with coding guidelines

## [1.1.0] - 2026-03-25

### Added
- **Screen Recording**: record tab, draw while recording (D/V shortcuts), mic narration, scroll-persistent drawings, auto-upload, 60-second limit with auto-stop
- **Drawing improvements**: Shift + draw for straight lines (horizontal, vertical, 45°), Ctrl+C / Cmd+C copies annotated canvas as PNG
- **White-Label Theming System**: CSS custom properties (35+ variables), activation code system, dynamic icon tinting, Strix theme
- **Auto-Fix with Claude Code**: one-click AI fixes, GitHub Action workflow, model picker, setup wizard
- **UX & Reliability**: onboarding wizard, recording loading state, GitHub 404 errors silenced, improved error messages
- `cookies` and `declarativeNetRequest` permissions; video upload via GitHub user-attachments API with release asset fallback

## [1.0.0] - 2026-03-23

### Added
- Initial release
- **Select tool** — rectangular region selection with multiple colors
- **Canvas tool** — annotation with drawing, text comments, and image paste/drop
- **Inspect tool** — live element highlighting with DOM info and HTML snippet capture
- **GitHub integration** — creates issues with annotated screenshots, environment info, console errors, and Shopify context
- **Side panel UI** — repo selector, tool buttons, page issues list, and settings
