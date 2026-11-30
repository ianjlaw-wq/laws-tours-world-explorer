/** Stable key for a spoken line (FNV-1a, 32 bit, hex). Shared by the game and the clip generator. */
export function voiceHash(text: string): string {
  let h = 0x811c9dc5;
  const t = text.trim();
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
