<p align="center">
  <img src="glitches-seo-image.jpg" alt="Glitches — Report visual issues without the hassle" />
</p>

# Glitches

> Report visual issues without switching context. Shorter dev cycles, everyone can contribute, not just developers.

Chrome extension that captures annotated screenshots, records screen videos with narration, and creates GitHub issues with full browser context. Built for teams that move fast.

---

### About Studio N.O.P.E.

**Creative Solution Engineers using AI's infinite possibilities to help humans realise their dreams.**

We're [@tijsluitse](https://github.com/tijsluitse) and [@basfijneman](https://github.com/basfijneman) — two guys who believe the best tools are the ones that get out of your way. We built Glitches because reporting bugs shouldn't require a 12-step process and a screenshot tool. It should be one click, some context, done.

We made this open source because we think every team deserves better dev tools, not just the ones that can afford them. When you fix a bug faster, everyone wins — developers, designers, clients, and the people using the product. Open source means the community can shape this into exactly what they need.

**Want to work with us?** We help teams build smarter workflows with AI-powered tooling, Shopify development, and creative engineering. Reach out at **info@studionope.nl** or visit [studionope.nl](https://studionope.nl).

---

## Install & use (no coding needed)

This section is for anyone who just wants to **use** Glitches: designers, PMs, clients, QA. You don't need to install anything besides Chrome.

### What you need

- **Google Chrome** (or another Chromium browser such as Arc, Brave or Edge)
- A **license key**. Ask the Studio N.O.P.E. team ([@tijsluitse](https://github.com/tijsluitse) or [@basfijneman](https://github.com/basfijneman)) if you don't have one
- An account on the place where issues should go: **GitHub**, **Jira** or **Productive**. For GitHub you also need access to the repository you'll report to

### 1. Install the extension

Glitches is installed as a developer extension ("Load unpacked"), not through the Chrome Web Store. It takes about two minutes.

1. Open the [latest release](https://github.com/N-O-P-E/glitches/releases/latest) and download **`glitches.zip`** (under *Assets*). You need to be signed in to GitHub with access to this repository.
2. Unzip the file. Move the unzipped `glitches` folder somewhere it can stay, for example your *Documents* folder. **Don't delete this folder later:** Chrome loads the extension from it.
3. In Chrome, type `chrome://extensions` in the address bar and press Enter.
4. Turn on **Developer mode** (switch in the top-right corner).
5. Click **Load unpacked** (top-left) and select the unzipped `glitches` folder (the one that contains `manifest.json`).
6. Click the puzzle-piece icon 🧩 in Chrome's toolbar and click the pin 📌 next to **Glitches**, so its icon is always visible.

> Chrome may show a banner about "developer mode extensions". That's expected for extensions installed this way; you can close it.

### 2. Activate and connect (first time only)

1. Click the **Glitches** icon. A welcome tab opens.
2. Enter your **email address** and **license key**, then activate.
3. The setup wizard asks where your reports should go. Pick **GitHub**, **Jira**, **Productive**, or **annotation only** (just screenshots and recordings, no tracker).
4. Connect your account with a token. The wizard links to the right page, but here's the short version:
   - **GitHub:** go to [github.com/settings/tokens/new](https://github.com/settings/tokens/new), type a name such as `Glitches`, choose an expiration date, tick the **`repo`** checkbox, click **Generate token** at the bottom, and copy the token (it starts with `ghp_`). Paste it into Glitches. GitHub only shows it once.
   - **Jira:** enter your Jira address (like `yourteam.atlassian.net`), your email, and an API token from [id.atlassian.com/manage/api-tokens](https://id.atlassian.com/manage/api-tokens).
   - **Productive:** enter your organization ID and an API token from Productive's *Settings → API integrations*.
5. Pick the repository or project to report to. Glitches remembers your choice **per website**, so each client site can report to its own repo or project.

### 3. Report a glitch

1. Go to the page with the problem.
2. Click the **Glitches** icon and choose a tool:
   - **Select:** drag a box around the problem area
   - **Draw:** screenshot the visible page and draw, add arrows or text on it
   - **Inspect:** click the exact element on the page that's wrong
   - **Record:** record a video of the tab, optionally talking through it with your microphone
3. Annotate the screenshot. Handy keys: **D** draw, **V** pointer, **S** select, **C** comment, hold **Shift** for straight lines.
4. The side panel opens with the report form. Write what's wrong (and what you expected), and pick labels or an assignee if you like.
5. Need more images? Paste (⌘V / Ctrl+V), drag in, or pick extra screenshots, including iPhone photos (HEIC).
6. Click **Submit**. You get a link to the new issue, with the screenshot or video, page URL, browser info and console errors already attached. Developers won't need to ask "which browser were you on?"

To see what's already been reported for the page you're on, open the side panel. It lists existing issues for that URL.

### Updating to a new version

1. Download the new `glitches.zip` from the [latest release](https://github.com/N-O-P-E/glitches/releases/latest) and unzip it.
2. Replace the **contents** of your existing `glitches` folder with the new files (same folder location).
3. Go to `chrome://extensions` and click the circular **reload** arrow on the Glitches card.

Your settings and license stay as they are.

### Something not working?

- **Icon doesn't do anything / tool doesn't appear:** reload the web page once after installing or updating the extension.
- **"Token invalid":** create a new GitHub token and make sure the **`repo`** checkbox is ticked.
- **Can't find your repository:** your GitHub account needs access to it. Ask the repo owner to add you.
- **Microphone doesn't work while recording:** Chrome asks for permission in a separate tab the first time. Click *Allow*.
- Still stuck? Message the Studio N.O.P.E. team or email **info@studionope.nl**.

---

## Features

### 🎯 Capture & annotate
- **Screenshot & annotate:** capture any region, draw freehand or straight lines (hold Shift), add text comments, place images
- **Four tools:** Select (region), Draw (annotate), Inspect (pick DOM elements), Record (video)
- **Extra screenshots:** paste, drop or pick additional images (HEIC supported) and attach them to the same issue
- **Keyboard shortcuts:** D (draw), V (pointer), S (select), C (comment), Shift (straight lines), Ctrl+C (copy canvas)

### 📹 Screen recording
- **Record your tab** with optional microphone narration
- **Draw while recording** to annotate live on the page
- **Auto-upload:** the video plays inline in the GitHub issue

### 🔗 GitHub, Jira & Productive
- **One-click issues** with screenshot, video, environment info, HTML snippet and console errors
- **GitHub:** labels, assignees, branch selector, and a list of issues already reported for the current page
- **Jira:** create issues or comment on existing tickets (API token or Atlassian OAuth)
- **Productive:** create tasks in the right project, task list and assignee, with screenshots attached
- **Per-site settings:** each domain remembers its own repo/project, labels and assignee

### 🤖 Auto-fix with Claude
- **AI-powered fixes:** Claude analyzes your issue and opens a PR
- **Custom prompts:** configure how Claude approaches fixes
- **GitHub Actions:** sets up the workflow in your repo for you
- **One checkbox:** tick "Auto-fix with Claude" when submitting

### 🛍️ Shopify support
- **Store detection:** store, theme and template are detected automatically
- **Environment aware:** knows if you're on live, preview, editor, or local
- **Theme editor link** straight to the relevant section in Shopify admin

### 🎨 Theming
- **White-label themes:** custom branded themes, unlockable with activation codes
- **Full customization:** colors, accents, footer branding, and extension icon

---

## Theming

Glitches supports custom branded themes. Themes change the entire look and feel of the extension: colors, accents, footer branding, and even the extension icon.

### Activating a theme

1. Open the side panel and go to **Settings**
2. Scroll to **Theme** and enter an activation code
3. The theme unlocks and applies immediately

### Get your own branded theme, for free

We build custom white-label themes for agencies and teams. Your brand colors, your fonts, your logo. To get one:

1. Share Glitches: post on X, Reddit, or star the repo on GitHub
2. Email **makemytheme@studionope.nl** with proof of sharing and your brand details
3. We'll send your activation code within 48 hours

---

## Auto-fix setup (optional)

1. Go to **Settings** → **Auto-fix with Claude**
2. Add your Anthropic API key and configure the system prompt (or use the default)
3. Add an `ANTHROPIC_API_KEY` secret to the target repo and install the workflow file from Settings
4. Tick **Auto-fix with Claude** when creating an issue

## How Auto-fix Works

1. You report an issue with "Auto-fix with Claude" checked
2. The extension ensures a GitHub Action workflow exists in your repo
3. The issue is labeled with `auto-fix`
4. GitHub Actions triggers Claude Code
5. Claude analyzes the issue (screenshot, description, environment, HTML)
6. Claude creates a PR with the fix

The workflow uses [claude-code-action](https://github.com/anthropics/claude-code-action) and requires an `ANTHROPIC_API_KEY` secret in your repository.

---

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) >= 22.15.1
- [pnpm](https://pnpm.io/) 10.11.0
- Google Chrome

### Getting Started

```bash
git clone https://github.com/N-O-P-E/glitches.git
cd glitches
pnpm install
pnpm dev
```

Load `dist/` as an unpacked extension in `chrome://extensions` (Developer mode). Changes hot-reload.

### Commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Development build with HMR |
| `pnpm build` | Production build |
| `pnpm zip` | Build + zip for distribution |
| `pnpm lint` | ESLint across all workspaces |
| `pnpm format` | Prettier |
| `pnpm type-check` | TypeScript check across all workspaces |
| `pnpm e2e` | End-to-end tests |
| `pnpm dev:firefox` | Development build for Firefox |
| `pnpm build:firefox` | Production build for Firefox |

### Project Structure

```
chrome-extension/       # Manifest, background service worker, static assets
pages/
  side-panel/           # Side panel UI (repo selector, issue form, settings, recording)
  content-ui/           # Page overlay (screenshot canvas, drawing tools, recording overlay)
  content/              # Content script (DOM inspection, main-world injection)
packages/
  shared/               # Message types, browser metadata, console capture, Shopify detection
  ui/                   # Shared React component library
  i18n/                 # Internationalization (English)
  env/                  # Environment variable management
  hmr/                  # Hot module replacement for development
  vite-config/          # Shared Vite build configuration
  tsconfig/             # Shared TypeScript configuration
  tailwindcss-config/   # Shared Tailwind CSS configuration
  dev-utils/            # Development utilities
  module-manager/       # Module management tooling
  zipper/               # Build compression for distribution
```

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

---

## Security

See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

---

## License

MIT — see [LICENSE](LICENSE)

---

## Star History

<a href="https://star-history.com/#N-O-P-E/glitches&Timeline">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=N-O-P-E/glitches&type=Timeline&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=N-O-P-E/glitches&type=Timeline" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=N-O-P-E/glitches&type=Timeline" />
 </picture>
</a>
