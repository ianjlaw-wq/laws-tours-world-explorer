// Automatic local save (browser localStorage). Never throws: storage may be unavailable.

const KEY = 'ltwe.save.v1';

export interface SaveData {
  v: 1;
  /** last safe grounded position of the explorer */
  pos: { x: number; y: number; z: number; heading: number } | null;
  checkpoint: string;
  coins: string[];
  gold: number;
  puzzles: string[];
  discovered: string[];
  flags: {
    transformed: boolean;
    introDialogue: boolean;
    treasure: boolean;
    /** Milestone E: all four puzzles done and the final treasure taken */
    complete: boolean;
  };
  objective: string;
  savedAt: number;
  // ---- Milestone E (absent in older saves; filled in by loadSave) ----
  /** artefacts collected (ids from story ARTEFACTS) */
  artefacts: string[];
  /** clue stones read */
  clues: string[];
  /** niche contents at the Temple of the Condor (artefact id or '') */
  niches: string[];
  /** Killa conversations already heard (dialogue progress) */
  heard: string[];
  /** seconds of play (for the completion summary) */
  playSeconds: number;
}

export function freshSave(): SaveData {
  return {
    v: 1,
    pos: null,
    checkpoint: 'sungate',
    coins: [],
    gold: 0,
    puzzles: [],
    discovered: [],
    flags: { transformed: false, introDialogue: false, treasure: false, complete: false },
    objective: 'walk',
    savedAt: 0,
    artefacts: [],
    clues: [],
    niches: ['', '', ''],
    heard: [],
    playSeconds: 0,
  };
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<SaveData>;
    if (d.v !== 1) return null;
    const base = freshSave();
    const strs = (a: unknown) => (Array.isArray(a) ? a.filter((c) => typeof c === 'string') as string[] : []);
    const out = {
      ...base,
      ...d,
      flags: { ...base.flags, ...(d.flags ?? {}) },
      coins: strs(d.coins),
      puzzles: strs(d.puzzles),
      discovered: strs(d.discovered),
      gold: Number.isFinite(d.gold) ? (d.gold as number) : 0,
      artefacts: strs(d.artefacts),
      clues: strs(d.clues),
      niches: Array.isArray(d.niches) && d.niches.length === 3 ? strs(d.niches) : ['', '', ''],
      heard: strs(d.heard),
      playSeconds: Number.isFinite(d.playSeconds) ? (d.playSeconds as number) : 0,
    } as SaveData;
    migrate(out);
    return out;
  } catch {
    return null;
  }
}

/**
 * Older saves (Milestones C/D) end with the golden llama and objective 'explore'. Milestone E adds
 * three more puzzles: such a player continues straight towards the second puzzle.
 */
function migrate(d: SaveData) {
  if (d.flags.treasure && !d.artefacts.includes('golden-llama')) d.artefacts.unshift('golden-llama');
  if (d.objective === 'explore' && d.flags.treasure && !d.flags.complete) d.objective = 'p2go';
}

export function writeSave(d: SaveData): boolean {
  try {
    d.savedAt = Date.now();
    localStorage.setItem(KEY, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch { /* ignore */ }
}
