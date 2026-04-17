import { readFileSync } from 'node:fs';
import type { ManifestType } from '@extension/shared';

const packageJson = JSON.parse(readFileSync('./package.json', 'utf8'));

const manifest = {
  manifest_version: 3,
  // Pinned `key` locks the extension ID to `ielbfjojgjecgfkhojnmlcmfgfldjaji` (paywall's
  // pre-existing pin — the one Google OAuth and Stripe know about). The other key that
  // briefly lived on feature/jira-integration (`edkooloob...`) is NOT used here; the
  // Atlassian OAuth callback URL must match this ID — see QUESTIONS.md §B2B-3.
  key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAzDVpBU1BjQY0GJeldZkGGhoRsGih5JARtqruRffTqLX0vPQdAGpWmAoxK9UTikqgmGlLt9mrQbsJkmXzH2I54TksT8+ZQHuqGcTrRB1IuYTcBCahtNHvgShk7+tN4cVD4B6iOs7X1EvKSXpPqS5LZhK85GKcZgWDv2vtoDZwUT6JjIsebuQsO4+uVIrs7gm78WuV5oQk/aHNbeiVkiXoxBqAKcVBGI0KZZXFfrPEymIub9ZfzsgfMiEUEIKV8ykja3tgBjabbRwvJHa4neYOpRmSXiU/4exsVaMV124ICQ6FTmIE33XtEdU9HdfIygiaGMQY30/hgClC2nFBNKTksQIDAQAB',
  default_locale: 'en',
  name: 'Glitches by Studio N.O.P.E.',
  version: packageJson.version,
  description: '__MSG_extensionDescription__',
  host_permissions: ['<all_urls>', 'https://auth.atlassian.com/*', 'https://api.atlassian.com/*'],
  permissions: ['activeTab', 'storage', 'sidePanel', 'declarativeNetRequest', 'identity'],
  optional_permissions: ['cookies'],
  externally_connectable: {
    matches: ['https://visual-issue-reporter.studionope.nl/*'],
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
  key: string;
  externally_connectable: { matches: string[] };
};

export default manifest;
