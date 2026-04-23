// backend/supabase/functions/_shared/license-key.test.ts
import { assertEquals, assertMatch, assertNotEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { generateLicenseKey, normalizeLicenseKey } from './license-key.ts';

Deno.test('generateLicenseKey returns GL- prefix + 4 groups of 4 Crockford-base32 chars', () => {
  const k = generateLicenseKey();
  assertMatch(k, /^GL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assertMatch(k.slice(3), /^[^ILOU]+$/);
});

Deno.test('generateLicenseKey produces unique values', () => {
  const a = generateLicenseKey();
  const b = generateLicenseKey();
  assertNotEquals(a, b);
});

Deno.test('normalizeLicenseKey uppercases and trims whitespace', () => {
  assertEquals(normalizeLicenseKey('  gl-xkp3-9w7r-n4zb-m2cy  '), 'GL-XKP3-9W7R-N4ZB-M2CY');
});

Deno.test('normalizeLicenseKey passes through already-normalized keys', () => {
  assertEquals(normalizeLicenseKey('GL-XKP3-9W7R-N4ZB-M2CY'), 'GL-XKP3-9W7R-N4ZB-M2CY');
});
