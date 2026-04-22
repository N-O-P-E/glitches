import { readFileSync } from 'node:fs';
import type { ManifestType } from '@extension/shared';

const packageJson = JSON.parse(readFileSync('./package.json', 'utf8'));

const manifest = {
  manifest_version: 3,
  // NOTE: `key` intentionally omitted. Chrome Web Store manages the production extension ID
  // (`ielbfjojgjecgfkhojnmlcmfgfldjaji`) from the listing itself; including a local `key`
  // here causes CWS to reject the upload with "key doesn't match current item". For local
  // unpacked dev where the ID must be pinned (OAuth redirect URIs etc.), add the key back
  // temporarily — do not commit it.
  default_locale: 'en',
  name: 'Glitches by Studio N.O.P.E.',
  version: packageJson.version,
  description: '__MSG_extensionDescription__',
  host_permissions: ['<all_urls>', 'https://auth.atlassian.com/*', 'https://api.atlassian.com/*'],
  permissions: ['activeTab', 'storage', 'sidePanel', 'declarativeNetRequest', 'identity'],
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
  ],
} as ManifestType & {
  side_panel: { default_path: string };
  content_security_policy: { extension_pages: string };
  externally_connectable: { matches: string[] };
};

export default manifest;
