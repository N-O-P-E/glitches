import { baseEnv, IS_DEV } from '@extension/env';
import { readFileSync } from 'node:fs';
import type { ManifestType } from '@extension/shared';

const packageJson = JSON.parse(readFileSync('./package.json', 'utf8'));

// `key` pins the extension ID for unpacked/local dev. The production CWS ID is
// `elmkfbjmlbphimnmggmlmbggpjfajnha` — `CEB_EXTENSION_KEY` is only useful here if
// it's the keypair that derives to that ID (otherwise dev still won't match prod,
// but at least stays stable so you can allowlist it in OAuth consoles).
// MUST NOT ship in Chrome Web Store uploads — CWS rejects with "key doesn't match
// current item". Only included when both (a) `CLI_CEB_DEV=true` (i.e. `pnpm dev`)
// and (b) `CEB_EXTENSION_KEY` is set in your local `.env`. `pnpm build` / `pnpm
// zip` always strip it.
const extensionKey = IS_DEV ? baseEnv.CEB_EXTENSION_KEY || process.env.CEB_EXTENSION_KEY : undefined;

const manifest = {
  manifest_version: 3,
  ...(extensionKey ? { key: extensionKey } : {}),
  default_locale: 'en',
  name: 'Glitches by Studio N.O.P.E.',
  version: packageJson.version,
  description: '__MSG_extensionDescription__',
  host_permissions: ['<all_urls>', 'https://auth.atlassian.com/*', 'https://api.atlassian.com/*'],
  permissions: ['activeTab', 'storage', 'sidePanel', 'declarativeNetRequest'],
  optional_permissions: ['cookies'],
  externally_connectable: {
    matches: ['https://glitches.studionope.nl/*'],
  },
  // No `oauth2` block — we use chrome.identity.launchWebAuthFlow against a
  // Web-application OAuth client (see packages/shared/lib/google-oauth-constants.ts).
  // Google rejects the legacy chrome.identity.getAuthToken flow with
  // "Custom URI scheme is not supported on Chrome apps".
  content_security_policy: {
    extension_pages: "script-src 'self'; object-src 'self'",
  },
  background: {
    service_worker: 'background.js',
    type: 'module',
  },
  action: {
    default_icon: {
      '16': 'icon-16.png',
      '32': 'icon-32.png',
      '48': 'icon-48.png',
      '128': 'icon-128.png',
    },
  },
  side_panel: {
    default_path: 'side-panel/index.html',
  },
  options_page: 'options/index.html',
  // B2B admin dashboard — opened from the Workspace card in options (admin role only)
  // and via direct URL chrome-extension://<id>/admin/index.html
  icons: {
    '16': 'icon-16.png',
    '32': 'icon-32.png',
    '48': 'icon-48.png',
    '128': 'icon-128.png',
  },
  content_scripts: [
    {
      matches: ['http://*/*', 'https://*/*'],
      js: ['content/all.iife.js'],
    },
    {
      matches: ['http://*/*', 'https://*/*'],
      js: ['content-ui/all.iife.js'],
    },
    {
      matches: ['http://*/*', 'https://*/*'],
      css: ['content.css'],
    },
  ],
  web_accessible_resources: [
    {
      resources: ['console-capture.js', 'shopify-data.js'],
      matches: ['http://*/*', 'https://*/*'],
    },
    {
      resources: ['activate/index.html', 'welcome/index.html', 'workspace-setup/index.html'],
      matches: ['https://glitches.studionope.nl/*'],
      use_dynamic_url: false,
    },
  ],
} as ManifestType & {
  side_panel: { default_path: string };
  content_security_policy: { extension_pages: string };
  externally_connectable: { matches: string[] };
  key?: string;
};

export default manifest;
