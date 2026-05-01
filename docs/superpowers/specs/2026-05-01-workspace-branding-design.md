# Workspace branding — design

**Status:** proposed (not started)
**Author:** Tijs + assistant
**Date:** 2026-05-01

## Goal

Let super-admins configure per-workspace branding (favicon, logo, default
theme, display name) so members see the workspace's identity inside the
extension instead of the default Glitches chrome.

Triggered by: a workspace owner with `@askphill.com` invites someone with
`@gmail.com` — that gmail user should still see askphill branding because
they're now a member of the askphill workspace. Branding follows
**workspace membership**, not personal email domain.

## Decisions made up front

| # | Decision | Choice |
|---|----------|--------|
| 1 | Where do logos render? | Side-panel **footer** + settings page **footer** (centered) + tab favicon |
| 2 | Theme apply behavior | Apply **once** on first sign-in if user hasn't picked a theme. User can change afterwards; we don't fight them. Logos always render — no user toggle to hide |
| 3 | Glitches first or both products? | **Glitches first.** Operations gets a separate, simpler design later (no workspaces concept in operations) |
| 4 | New tab in admin dashboard? | **Yes**, "Workspaces" tab alongside Customers / Keys |
| 5 | Asset constraints | Favicon ≤ 1 MB PNG square; logos ≤ 2 MB SVG or PNG |
| 6 | Operations parity | **Defer.** When operations gets branding, it'll use a standalone `domain_branding` table (no workspace concept) |
| 7 | Domain-claim feature (auto-brand pre-invite) | **Skip for v1.** Membership-only. Add later if requested |

## Data model

### Branding columns on `workspaces` (1:1, no join needed)

```sql
alter table public.workspaces
  add column display_name    text,        -- shown in extension UI; falls back to `name` when NULL
  add column favicon_url     text,        -- absolute URL into the storage bucket
  add column logo_light_url  text,
  add column logo_dark_url   text,
  add column default_theme   text;        -- 'ask-phill' | 'mission-control' | 'observatory' | 'field-manual' | 'strix'
                                          -- NULL = don't override user's theme
```

The theme value is the *family* name; the extension picks the right
`<family>-light` / `<family>-dark` variant based on the user's system
preference. This matches the existing `[data-theme="ask-phill-light"]`
pattern in `packages/shared/lib/themes.css`.

### File storage

New public Supabase Storage bucket `workspace-branding`, RLS:

- `select`: public (anyone can read)
- `insert/update/delete`: service-role only (admin endpoints write)

Layout:

```
workspace-branding/
  <workspace_id>/
    favicon.png
    logo-light.svg
    logo-dark.svg
```

URLs end up in the `workspaces` columns.

## Resolution

Called once per fresh extension sign-in, cached client-side for 1 hour.

```
function resolveBranding(email):
  1. workspace = workspace_members.workspace_id where email = ?
  2. if workspace exists, return workspace.{display_name, favicon_url, logo_light_url, logo_dark_url, default_theme}
  3. else return null
```

The membership lookup is already trivially fast — `workspace_members` has a
unique index on `email` (one workspace per user).

## Endpoints

### Super-admin (admin.studionope.nl/glitches)

| Endpoint | Body | Notes |
|----------|------|-------|
| `admin-list-workspaces` | `{}` | Paginated; includes branding fields, member count |
| `admin-get-workspace` | `{ workspaceId }` | Full detail incl. members + branding |
| `admin-upsert-workspace-branding` | `multipart/form-data` — JSON fields + 3 files | Idempotent on workspace |

All gated by `requireSuperAdmin` (the existing `_shared/admin.ts` from
the admin-dashboard work — `@studionope.nl` domain check).

### Extension-facing (existing entitlement-protected endpoint)

Either add a new function `resolve-branding` or piggy-back on the
existing `/entitlement` response. Easiest: extend `/entitlement` to
include a nested `branding: { … } | null` so we don't need a second
round-trip on sign-in. Branding cache key: `workspace_id + updated_at`
so updates invalidate cleanly.

## Dashboard UI

New **"Workspaces"** tab on `admin.studionope.nl/glitches`:

### List view

| Column | Notes |
|--------|-------|
| Name | `display_name` falling back to `name` |
| Owner | owner_email |
| Plan | plan_status badge |
| Members | count |
| Branded? | green dot if all 3 logos present and theme set, dim otherwise |

Click row → opens a detail drawer (or full route).

### Detail view

- **Branding section**
  - 3 file inputs (favicon, logo-light, logo-dark) with current preview
  - `display_name` text field
  - Theme picker — dropdown of the 5 existing families plus "(no override)"
  - Save button (calls `admin-upsert-workspace-branding`)
- **Member list** (read-only for v1)
- **Plan info** (read-only)

## Extension wiring

Three places change:

1. **Side-panel footer** — small logo (height ~28 px) chosen by current
   resolved theme (`-light` vs `-dark` family variant)
2. **Settings page footer** — centered logo, slightly larger
3. **Tab favicon** — `<link rel="icon">` swapped on the settings/welcome
   HTML at runtime (favicon_url)

Where the data lives:

- Background worker fetches branding alongside entitlement, stores in
  `chrome.storage.local` under key `workspace-branding`
- Components read via the existing storage hook pattern (see
  `useStorage` / `useConfig`)
- A `BRANDING_UPDATED` chrome runtime message lets pages re-render when
  the resolution refreshes

Theme apply-once logic:

- On first successful sign-in, if `default_theme` is non-null AND the
  user's saved theme is `system` (or unset), persist `default_theme` as
  their new theme
- After that, treat the user's theme as their personal pref — never
  re-apply automatically

## Implementation order

1. **Migration**: 5 columns on `workspaces`. Nullable, no backfill.
2. **Storage**: create the bucket + RLS policy.
3. **Backend**: `admin-list-workspaces`, `admin-get-workspace`,
   `admin-upsert-workspace-branding`. Extend `/entitlement` with
   `branding`.
4. **Dashboard**: Workspaces tab + detail drawer + file uploader.
5. **Extension**: side-panel footer + settings footer + favicon swap +
   theme apply-once.
6. **(Later)** Operations: separate `domain_branding` table when we get
   to it. Same admin UX pattern.

## Open questions to revisit when we start

- **Multipart vs presigned-PUT for uploads**: simpler is multipart
  through the edge function. Files are small (<2 MB). Edge functions
  on Supabase have a body size limit — confirm we're under it.
- **Should the side-panel footer logo be clickable?** Maybe a link to
  the workspace's website if we add a `website_url` column later.
- **What happens when the user's email domain doesn't have a workspace
  yet**: with the v1 design, nothing — they see default Glitches. The
  domain-claim feature (skipped for v1) covers this.
- **Cache invalidation on workspace update**: pushing
  `BRANDING_UPDATED` after an admin save is straightforward inside the
  dashboard's session; the extension picks up changes on next refresh
  / next sign-in. Acceptable.
