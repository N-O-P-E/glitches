// backend/supabase/functions/_shared/license-key.ts
// Crockford base32 alphabet without visually ambiguous chars (I, L, O, U).
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ENTROPY_BYTES = 16; // 128 bits of source entropy → 26 base32 chars.

export function generateLicenseKey(): string {
  const bytes = new Uint8Array(ENTROPY_BYTES);
  crypto.getRandomValues(bytes);

  let buf = '';
  let bits = 0;
  let acc = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      buf += ALPHABET[(acc >> bits) & 0x1f];
    }
  }
  if (bits > 0) buf += ALPHABET[(acc << (5 - bits)) & 0x1f];

  // 16 bytes → 128 bits → ⌈128/5⌉ = 26 chars. Split 5-5-5-5-6 for readability.
  // Format: GL-XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX
  // Existing pre-bump keys (GL-XXXX-XXXX-XXXX-XXXX, 16 chars) remain valid —
  // `activate` looks up by exact key match, `normalizeLicenseKey` just
  // uppercases/trims. We only change the format of newly minted keys.
  const chunks = [buf.slice(0, 5), buf.slice(5, 10), buf.slice(10, 15), buf.slice(15, 20), buf.slice(20, 26)];
  return `GL-${chunks.join('-')}`;
}

export function normalizeLicenseKey(input: string): string {
  return input.trim().toUpperCase();
}
