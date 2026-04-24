// Super-admin gate for the Studio N.O.P.E. team. Used to show the "Show
// theme branding" toggle (which swaps neutral theme labels for the actual
// client brand names — Ink -> Ask Phill, Voltage -> Strix). The check is
// purely client-side today and reads `auth.email` from chrome.storage.local;
// it's a UX gate, not a security boundary.

import { useEffect, useState } from 'react';

// Emails in this allowlist are always treated as super admin, regardless of
// domain. Add team members who use a personal address as their primary
// extension identity.
const SUPER_ADMIN_EMAIL_ALLOWLIST = new Set<string>([
  'basfijnemantelefoon@gmail.com',
  // Add tijsluitse@... here once confirmed.
]);

// Any email on these domains is treated as super admin automatically, so
// onboarding a new teammate doesn't require a code change as long as they
// activate the extension with a team email.
const SUPER_ADMIN_EMAIL_DOMAINS = new Set<string>(['studionope.nl']);

// Theme families that wrap Studio N.O.P.E. client-brand design systems.
// Visible to everyone, labelled with their neutral names ("Ink" / "Voltage")
// by default. Super admins who enable the "Show theme branding" toggle get
// the actual client brand names surfaced in place of the neutral labels.
const GATED_THEME_FAMILIES = new Set<string>(['ask-phill', 'strix']);

const BRANDED_LABEL_OVERRIDES: Record<string, string> = {
  'ask-phill': 'Ask Phill',
  strix: 'Strix',
};

const isSuperAdminEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  if (!lower) return false;
  if (SUPER_ADMIN_EMAIL_ALLOWLIST.has(lower)) return true;
  const atIndex = lower.lastIndexOf('@');
  if (atIndex === -1) return false;
  const domain = lower.slice(atIndex + 1);
  return SUPER_ADMIN_EMAIL_DOMAINS.has(domain);
};

// Reactively track whether the active extension user is a super admin. Reads
// `auth.email` on mount and subscribes to storage changes so sign-out /
// account switch propagates without a reload.
const useIsSuperAdmin = (): boolean => {
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    chrome.storage.local.get('auth.email', result => {
      setIsSuperAdmin(isSuperAdminEmail(result['auth.email'] as string | undefined));
    });
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ('auth.email' in changes) {
        setIsSuperAdmin(isSuperAdminEmail(changes['auth.email'].newValue as string | undefined));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  return isSuperAdmin;
};

// Sync variant for non-React code (background scripts, helper modules).
// Pass the already-resolved email rather than re-reading storage.
const isGatedFamily = (family: string): boolean => GATED_THEME_FAMILIES.has(family);

// Returns the branded label when `branded` is true and the family is one of
// the client-brand themes; otherwise returns the neutral label unchanged.
// Pure function — safe to call from anywhere.
const resolveFamilyLabel = (family: string, neutralLabel: string, branded: boolean): string => {
  if (branded && BRANDED_LABEL_OVERRIDES[family]) {
    return BRANDED_LABEL_OVERRIDES[family];
  }
  return neutralLabel;
};

export { GATED_THEME_FAMILIES, isGatedFamily, isSuperAdminEmail, resolveFamilyLabel, useIsSuperAdmin };
