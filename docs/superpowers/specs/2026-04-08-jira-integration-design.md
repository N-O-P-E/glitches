# JIRA Integration Design

**Date:** 2026-04-08
**Status:** Draft

## Overview

Add JIRA Cloud integration to Visual Issue Reporter, allowing users to create JIRA tickets from visual issues alongside (or instead of) GitHub issues. JIRA integration is a paid "Pro" feature, unlocked via license key validated against a server-side API.

## 1. Settings — Connections Page

### Layout

The setup view replaces the current GitHub-only token form with a **Connections** section — a stacked list of integration rows:

| Row | Logo | Label | Sublabel | Badge | Action |
|-----|------|-------|----------|-------|--------|
| GitHub | GitHub mark | GitHub | Issues & auto-fix | — | Connect / Disconnect |
| JIRA | JIRA logo | JIRA | Tickets & epics | **Pro** | Connect / Unlock |

Clicking **Connect** on either row expands an inline setup form below it.

### GitHub Setup (existing, unchanged)

1. Enter GitHub PAT
2. Validate → confirms `repo` scope
3. Fetch repos → user selects default repo

### JIRA Setup (new)

Gated behind license validation. If not unlocked, clicking Connect triggers the purchase flow (see section 2).

Once unlocked:

1. Enter **JIRA domain** (e.g. `yourcompany.atlassian.net`)
2. Enter **email** (Atlassian account email)
3. Enter **API token** (link to `id.atlassian.com/manage-profile/security/api-tokens`)
4. **Validate** button → `GET /rest/api/3/myself` with Basic auth (`email:token` base64-encoded)
5. On success: store credentials, fetch projects via `GET /rest/api/3/project`
6. User selects a default project from dropdown

### Disconnect

Each connected service shows a **Disconnect** button that clears all stored credentials and selections for that service.

## 2. License / Paywall

JIRA is a paid feature. The purchase flow:

1. User clicks Connect on the JIRA row
2. If no valid license → show "Pro" unlock flow:
   - "Unlock JIRA integration" message with purchase link
   - Opens Stripe Checkout on Studio N.O.P.E. website
   - After payment, user receives a license key
3. User enters license key in the extension
4. Extension calls server-side validation endpoint → `{ valid: boolean, feature: string }`
5. Validated state stored in `chrome.storage.local` as `jiraLicenseValid: true`

**Security constraints (open-source repo):**
- No pricing, payment URLs, or license secrets in source code
- Validation endpoint URL fetched from a config endpoint or stored in `chrome.storage`
- All validation logic is server-side — client only stores the boolean result
- License key itself stored in `chrome.storage.local` for re-validation

## 3. Issue Creation Form — Platform Tabs

### Tab Bar

Top of the create issue form shows platform tabs: **GitHub** | **JIRA**

- **Both connected:** Both tabs active. User selects which platform(s) to submit to. A "Submit to both" option or submitting on each tab individually.
- **One connected:** Connected tab is active and selected. Disconnected tab is greyed out with "Connect in Settings" tooltip/link.
- **Neither connected:** Not reachable — setup flow requires at least one connection.

### GitHub Tab (existing fields, unchanged)

- Repository selector
- Branch selector
- Labels (multi-select)
- Assignees
- Auto-fix toggle (GitHub-only)

### JIRA Tab (new)

- **Project selector** — dropdown of projects fetched from JIRA
- **Issue type** — defaults to "Bug" or "Task", fetched from project's issue types
- **Epic selector** — optional dropdown of epics in the selected project
  - Default: "None"
  - **"+" button** next to dropdown — expands inline text field to name a new epic, created on submit alongside the ticket
- Labels or components (stretch — can defer to v2)

## 4. JIRA Ticket Creation

### Content

Same information as GitHub issue, minus Claude auto-fix:

- Screenshot (uploaded as JIRA attachment)
- Video recording (uploaded as JIRA attachment, if present)
- Description (user-written)
- Page URL
- Viewport dimensions, region coordinates
- Browser/OS/device metadata
- Console errors
- HTML snippet
- Shopify context (if applicable)

### Format

JIRA Cloud v3 API uses **Atlassian Document Format (ADF)** — a JSON structure, not markdown. The extension converts the issue body to ADF with:

- Headings for sections (Description, Environment, Console Errors, etc.)
- Code blocks for HTML snippets and console output
- Media nodes for inline screenshot/video references
- Bullet lists for metadata fields
- Links for URLs

### Title

Same pattern as GitHub: `[Visual] {description.slice(0, 80)}...`

### Attachments

- Screenshot: convert data URL to blob → `POST /rest/api/3/issue/{id}/attachments` with `multipart/form-data`
- Video: same endpoint, uploaded as attachment
- JIRA renders attachments inline when referenced in ADF body

## 5. Background Service Worker — New Messages

### Authentication & License

| Message | Direction | Payload | Response |
|---------|-----------|---------|----------|
| `VALIDATE_JIRA_LICENSE` | FE → BG | `{ licenseKey }` | `{ valid, feature }` |
| `VALIDATE_JIRA_TOKEN` | FE → BG | `{ domain, email, token }` | `{ success, displayName }` or error |
| `REMOVE_JIRA_TOKEN` | FE → BG | — | Clears all JIRA storage keys |

### Data Fetching

| Message | Direction | Payload | Response |
|---------|-----------|---------|----------|
| `FETCH_JIRA_PROJECTS` | FE → BG | — | `{ projects: [{ id, key, name }] }` |
| `FETCH_JIRA_EPICS` | FE → BG | `{ projectKey }` | `{ epics: [{ id, key, summary }] }` |
| `FETCH_JIRA_ISSUE_TYPES` | FE → BG | `{ projectKey }` | `{ issueTypes: [{ id, name }] }` |

### Issue Creation

| Message | Direction | Payload | Response |
|---------|-----------|---------|----------|
| `CREATE_JIRA_ISSUE` | FE → BG | `{ projectKey, issueType, epicKey?, summary, adfBody, attachments[] }` | `{ success, issueUrl, issueKey }` |
| `CREATE_JIRA_EPIC` | FE → BG | `{ projectKey, epicName }` | `{ success, epicKey }` |

## 6. Storage Keys

### New keys

| Key | Content | Lifetime |
|-----|---------|----------|
| `jiraLicenseKey` | License key string | Until user clears |
| `jiraLicenseValid` | `boolean` | Re-validated periodically |
| `jiraDomain` | e.g. `company.atlassian.net` | Until disconnect |
| `jiraEmail` | Atlassian account email | Until disconnect |
| `jiraToken` | JIRA API token | Until disconnect |
| `jiraUser` | Display name from `/myself` | Until disconnect |
| `jiraProjectList` | `[{ id, key, name }]` | Refreshed on connect |
| `selectedJiraProject` | `{ id, key, name }` | User changes |

### Existing keys (unchanged)

All current GitHub and extension keys remain as-is.

## 7. What Stays the Same

- Screenshot and recording capture flow
- Content-UI overlay, drawing tools, inspect mode
- GitHub issue creation logic and format
- Auto-fix (GitHub-only — hidden when only JIRA is connected)
- Theme system
- All existing permissions

## 8. New Permissions

No new Chrome permissions needed. JIRA API calls are standard HTTPS `fetch()` with Basic auth headers — no cookie injection required (unlike GitHub user-attachments).

`host_permissions: <all_urls>` already covers `*.atlassian.net`.

## 9. Scope Boundaries

**In scope (v1):**
- Connections page with GitHub + JIRA rows
- JIRA credential setup + validation
- Project and epic selection
- Platform tabs on create issue form
- JIRA ticket creation with same content as GitHub
- License gating with server-side validation
- New epic creation inline

**Out of scope (v2+):**
- JIRA components/labels on ticket creation
- Syncing between GitHub issue and JIRA ticket (linking)
- JIRA comment/update when GitHub issue changes
- Sprint assignment
- Custom fields
