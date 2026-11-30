// Player preferences (audio / subtitles), stored separately from adventure progress so that
// "New journey" never resets them. Never throws: storage may be unavailable.

const KEY = 'ltwe.prefs.v1';

export interface Prefs {
  /** Killa's spoken dialogue */
  voice: boolean;
  /** subtitles (always shown anyway when speech is muted or unavailable) */
  subs: boolean;
  /** ambient sound and effects */
  sound: boolean;
  /** Milestone E: separate volumes (0..1) for the environment and for Killa's voice */
  ambVol: number;
  voiceVol: number;
  /** Milestone F: graphics mode ('quality' = full effects, 'performance' = lighter rendering) */
  gfx: 'quality' | 'performance';
}

export function loadPrefs(): Prefs {
  const d: Prefs = { voice: true, subs: false, sound: true, ambVol: 0.8, voiceVol: 1, gfx: 'quality' };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const p = JSON.parse(raw) as Partial<Prefs>;
    if (typeof p.voice === 'boolean') d.voice = p.voice;
    if (typeof p.subs === 'boolean') d.subs = p.subs;
    if (typeof p.sound === 'boolean') d.sound = p.sound;
    if (typeof p.ambVol === 'number' && p.ambVol >= 0 && p.ambVol <= 1) d.ambVol = p.ambVol;
    if (typeof p.voiceVol === 'number' && p.voiceVol >= 0 && p.voiceVol <= 1) d.voiceVol = p.voiceVol;
    if (p.gfx === 'quality' || p.gfx === 'performance') d.gfx = p.gfx;
  } catch { /* defaults */ }
  return d;
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch { /* ignore */ }
}
