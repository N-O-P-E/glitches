import { readFileSync } from 'node:fs';
import type { ManifestType } from '@extension/shared';

const packageJson = JSON.parse(readFileSync('./package.json', 'utf8'));

const manifest = {
  manifest_version: 3,
  // Pinning the public key locks the extension ID to `edkooloobgaelgndnlgmonhgpgpcfepa`
  // across unpacked dev installs and the published Web Store build. The matching
  // private key (extension-key.pem) lives outside the repo — see README/secrets store.
  key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAxckMBsM7fxvujTqgXZNpgwsgBTYi1YEZ+GRpTbKCDaR2xmCTdbT0+yMPWoUniPXl1G+ZeR1cyi7LlXQG/NBnab5OVNJJN7JalVKvyfLCPBmnhgYvANn07EfoXpLvk0L9gULdKOCCYP63j1H8Bwcr2LV+HCtHnDsOVQvRFeji5Su8Cy8mCF5GmjpAsuW2W4Vh8PZ8FbL2XDY9OHQHW2VayX9g9KETEJvId+hfXIe2AtWJ2egob+Rxc58mPKXyzwg9ZjXfqXS2/ouaZ+0JFyazcmflkVb9cverM/pJNWTD1eNh02fg99dv8Yut1CLrbds59zVxEhA1NA+vtv2SPAVGuQIDAQAB',
  default_locale: 'en',
  name: 'Visual Issue Reporter by Studio N.O.P.E.',
  version: packageJson.version,
  description: '__MSG_extensionDescription__',
  host_permissions: ['<all_urls>', 'https://auth.atlassian.com/*', 'https://api.atlassian.com/*'],
  permissions: ['activeTab', 'storage', 'sidePanel', 'declarativeNetRequest', 'identity'],
  optional_permissions: ['cookies'],
  content_security_policy: {
    extension_pages: "script-src 'self'; object-src 'self'",
  },
  background: {
    service_worker: 'background.js',
    type: 'module',
  },
  action: {
    default_icon: 'icon-34.png',
  },
  side_panel: {
    default_path: 'side-panel/index.html',
  },
  options_page: 'options/index.html',
  icons: {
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
};

export default manifest;
