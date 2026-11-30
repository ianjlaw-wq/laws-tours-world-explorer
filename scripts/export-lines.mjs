// Collect every line Killa speaks (all dialogue node texts and stage hints in src/game/story.ts)
// and write them, keyed by a text hash, to voice/lines.json for scripts/generate-voice.py.
// The game looks clips up by the same hash (src/game/voiceHash.ts), so editing a line simply
// makes the game fall back to speech synthesis until the clip is regenerated.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const out = join(tmpdir(), `ltwe-story-${process.pid}.mjs`);
await build({ entryPoints: ['src/game/story.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const story = await import(pathToFileURL(out).href);
rmSync(out);
const { voiceHash } = await import(pathToFileURL(join(process.cwd(), 'src/game/voiceHash.js')).href).catch(async () => {
  const o2 = join(tmpdir(), `ltwe-hash-${process.pid}.mjs`);
  await build({ entryPoints: ['src/game/voiceHash.ts'], bundle: true, format: 'esm', platform: 'node', outfile: o2, logLevel: 'error' });
  const m = await import(pathToFileURL(o2).href);
  rmSync(o2);
  return m;
});

const lines = new Map();
const add = (text) => { if (typeof text === 'string' && text.trim()) lines.set(voiceHash(text), text); };
for (const [name, value] of Object.entries(story)) {
  if (!value || typeof value !== 'object') continue;
  if (name === 'STAGE_HINTS') { Object.values(value).forEach(add); continue; }
  for (const node of Object.values(value)) {
    if (node && typeof node === 'object' && 'speaker' in node && 'text' in node) add(node.text);
  }
}
mkdirSync('voice', { recursive: true });
writeFileSync('voice/lines.json', JSON.stringify(Object.fromEntries(lines), null, 1));
console.log(`${lines.size} spoken lines -> voice/lines.json`);
