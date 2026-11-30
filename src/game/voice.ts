// Spoken dialogue playback.
//
// Milestone E: Killa's lines are pre-generated during development with a local neural TTS model
// (Kokoro-82M, see scripts/generate-voice.py) and bundled as MP3 files in public/voice/, looked up
// by a hash of the line's text. The phone only plays audio files: nothing is synthesised on the
// device and no cloud service is used. If a clip is missing or cannot be decoded, the browser's
// built-in speech synthesis (Web Speech API) is used as a fallback.

import MANIFEST from './voice-manifest.json';
import { voiceHash } from './voiceHash';

const CLIPS = MANIFEST as Record<string, number>;
const CLIP_BASE = `${import.meta.env.BASE_URL}voice/`;
/** URL of the bundled clip for a line, if one exists. */
export function clipFor(text: string): string | null {
  const h = voiceHash(text);
  return CLIPS[h] !== undefined ? `${CLIP_BASE}${h}.mp3` : null;
}

export interface SpokenLine {
  text: string;
  /** optional recorded audio file (future milestone) */
  clip?: string;
}

export type VoiceStatus = 'idle' | 'speaking' | 'blocked';

const BAD_VOICE = /compact|eloquence|novelty|whisper|bad news|bells|zarvox|trinoids|albert|jester|organ|cellos|bubbles|boing|superstar|wobble|grandma|grandpa|rocko|shelley|reed|sandy|flo|eddy/i;
const FEMALE = /female|samantha|serena|karen|moira|tessa|fiona|victoria|zira|aria|jenny|sonia|libby|hazel|susan|kate|emma|ava|allison|michelle|natasha|clara|joanna|amy|salli/i;
const MALE = /\bmale|daniel|david|mark|george|james|fred|alex|guy|ryan|thomas|oliver|arthur|rishi|aaron/i;

function scoreVoice(v: SpeechSynthesisVoice): number {
  if (!/^en([-_]|$)/i.test(v.lang)) return -1;
  let s = 1;
  if (BAD_VOICE.test(v.name)) s -= 20;
  if (/natural|neural|online|enhanced|premium/i.test(v.name)) s += 6;
  if (/google/i.test(v.name)) s += 3;
  if (FEMALE.test(v.name)) s += 3; // Killa is a young woman
  else if (MALE.test(v.name)) s -= 2;
  if (/en[-_](GB|US|AU|IE|NZ|CA)/i.test(v.lang)) s += 1;
  if (v.default) s += 0.5;
  return s;
}

export class DialogueVoice {
  readonly supported: boolean;
  /** recorded (pre-generated) clips are available */
  // `?synthvoice` forces the browser's speech synthesis (comparison / testing the fallback)
  readonly recorded = Object.keys(CLIPS).length > 0 && !/[?&]synthvoice\b/.test(location.search);
  /** playback volume 0..1 */
  volume = 1;
  /** called with true while a line is audible (to duck the ambience) */
  onSpeaking: ((on: boolean) => void) | null = null;
  /** what is currently used: 'clip' or 'synth' (tests / settings text) */
  lastMode: 'clip' | 'synth' | '' = '';
  el: HTMLAudioElement | null = null;
  enabled = true;
  status: VoiceStatus = 'idle';
  /** called whenever `status` changes */
  onStatus: ((s: VoiceStatus) => void) | null = null;
  voiceName = '';
  private synth: SpeechSynthesis | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private token = 0;
  private timers: number[] = [];
  private audio: HTMLAudioElement | null = null;
  private current: { line: SpokenLine; onEnd: () => void } | null = null;

  constructor() {
    const w = window as unknown as { speechSynthesis?: SpeechSynthesis; SpeechSynthesisUtterance?: unknown };
    const synth = !!w.speechSynthesis && typeof w.SpeechSynthesisUtterance === 'function';
    this.supported = synth || this.recorded;
    if (synth) {
      this.synth = w.speechSynthesis!;
      this.pickVoice();
      try { this.synth.addEventListener('voiceschanged', () => this.pickVoice()); } catch { /* old API */ }
    }
    // never keep talking in the background
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stop(); });
  }

  /** True when lines will actually be heard (enabled, supported and not blocked). */
  get audible() {
    return this.enabled && this.supported && this.status !== 'blocked';
  }

  private pickVoice() {
    if (!this.synth) return;
    let best: SpeechSynthesisVoice | null = null;
    let bestScore = 0;
    for (const v of this.synth.getVoices()) {
      const s = scoreVoice(v);
      if (s > bestScore) { best = v; bestScore = s; }
    }
    this.voice = best;
    this.voiceName = best ? `${best.name} (${best.lang})` : '';
  }

  private setStatus(s: VoiceStatus) {
    if (this.status === s) return;
    this.status = s;
    this.onSpeaking?.(s === 'speaking');
    this.onStatus?.(s);
  }

  /**
   * Call from inside a user gesture (e.g. the Start button) so that later automatic speech is
   * permitted by the browser's autoplay policy.
   */
  unlock() {
    // one reusable audio element, started inside the tap (mobile autoplay rules)
    if (this.recorded && !this.el) {
      const el = new Audio();
      el.preload = 'auto';
      this.el = el;
      const first = Object.keys(CLIPS)[0];
      el.muted = true;
      el.src = `${CLIP_BASE}${first}.mp3`;
      el.play().then(() => { el.pause(); el.muted = false; }).catch(() => { el.muted = false; });
    }
    if (!this.synth) return;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      this.synth.speak(u);
    } catch { /* ignore */ }
  }

  /**
   * Speak a line. `onEnd` fires once when it finishes (not when stopped or blocked).
   * Returns false when the line will not be heard (muted / unsupported / blocked).
   */
  speak(line: SpokenLine, onEnd: () => void): boolean {
    this.stop();
    this.current = { line, onEnd };
    if (!this.enabled || this.status === 'blocked') return false;
    const clip = line.clip ?? (this.recorded ? clipFor(line.text) : null);
    if (clip) return this.playClip(clip, line, onEnd);
    return this.speakSynth(line, onEnd);
  }

  private speakSynth(line: SpokenLine, onEnd: () => void): boolean {
    if (!this.synth) return false;
    this.lastMode = 'synth';
    const token = ++this.token;
    const synth = this.synth;
    let started = false;
    let done = false;
    const finish = () => {
      if (token !== this.token || done) return;
      done = true;
      this.clearTimers();
      this.setStatus('idle');
      this.current = null;
      onEnd();
    };
    const u = new SpeechSynthesisUtterance(line.text);
    if (this.voice) { u.voice = this.voice; u.lang = this.voice.lang; } else u.lang = 'en-GB';
    u.rate = 0.95;
    u.pitch = 1.08;
    u.volume = this.volume;
    u.onstart = () => {
      if (token !== this.token) return;
      started = true;
      this.setStatus('speaking');
    };
    u.onend = finish;
    u.onerror = (e) => {
      if (token !== this.token) return;
      const err = (e as SpeechSynthesisErrorEvent).error;
      if (err === 'interrupted' || err === 'canceled') return;
      if (err === 'not-allowed' || !started) {
        this.token++;
        this.clearTimers();
        this.setStatus('blocked');
      } else finish();
    };
    this.setStatus('speaking');
    const go = () => {
      if (token !== this.token) return;
      try { synth.speak(u); } catch { this.setStatus('blocked'); }
    };
    // Chrome may silently drop speech that directly follows cancel(), so defer slightly when
    // something was playing; otherwise speak synchronously (keeps a tap's user activation).
    if (this.cancelledAt > performance.now() - 50) this.timers.push(window.setTimeout(go, 60));
    else go();
    // If speech never starts the browser is refusing autoplay (or has no voice): offer Play Voice.
    this.timers.push(window.setTimeout(() => {
      if (token !== this.token || started) return;
      this.token++; // invalidate this attempt (the watchdog must not advance the dialogue)
      this.clearTimers();
      try { synth.cancel(); } catch { /* ignore */ }
      this.setStatus('blocked');
    }, 3000));
    // Watchdog: some engines never fire 'end'.
    const words = line.text.split(/\s+/).length;
    this.timers.push(window.setTimeout(finish, 4000 + (words / 2.3) * 1000 * 1.6));
    return token === this.token && (this.status as VoiceStatus) !== 'blocked';
  }

  private playClip(url: string, line: SpokenLine, onEnd: () => void): boolean {
    const token = ++this.token;
    this.lastMode = 'clip';
    if (!this.el) { this.el = new Audio(); this.el.preload = 'auto'; }
    const a = this.el;
    this.audio = a;
    let done = false;
    const finish = () => {
      if (token !== this.token || done) return;
      done = true;
      this.clearTimers();
      this.setStatus('idle');
      this.current = null;
      onEnd();
    };
    a.onended = finish;
    // a missing or undecodable clip falls back to the browser's speech synthesis
    a.onerror = () => {
      if (token !== this.token) return;
      this.clearTimers();
      if (!this.speakSynth(line, onEnd)) this.setStatus('blocked');
    };
    a.volume = this.volume;
    a.muted = false;
    a.src = url;
    try { a.currentTime = 0; } catch { /* not loaded yet */ }
    a.play().then(() => { if (token === this.token) this.setStatus('speaking'); })
      .catch((e: Error) => {
        if (token !== this.token) return;
        if (e && e.name === 'NotAllowedError') { this.clearTimers(); this.setStatus('blocked'); }
        else a.onerror?.(new Event('error'));
      });
    this.setStatus('speaking');
    // watchdog: if 'ended' never arrives, continue after the clip's length
    const dur = CLIPS[url.slice(url.lastIndexOf('/') + 1, -4)] ?? 10;
    this.timers.push(window.setTimeout(finish, (dur + 4) * 1000));
    return true;
  }

  /** "Play voice" button: retry the current line from inside a user gesture. */
  retry() {
    const c = this.current;
    this.setStatus('idle');
    if (c) this.speak(c.line, c.onEnd);
  }

  /** Stop any speech immediately (skip, dismiss, scene change). */
  private cancelledAt = -1e9;

  stop() {
    this.token++;
    this.clearTimers();
    if (this.synth && (this.synth.speaking || this.synth.pending)) {
      try { this.synth.cancel(); } catch { /* ignore */ }
      this.cancelledAt = performance.now();
    }
    if (this.audio) { this.audio.onended = null; this.audio.onerror = null; this.audio.pause(); this.audio = null; }
    this.current = null;
    if (this.status !== 'blocked') this.setStatus('idle');
  }

  /** Forget a previous autoplay refusal (e.g. after the user re-enables voice). */
  resetBlocked() {
    if (this.status === 'blocked') this.setStatus('idle');
  }

  private clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.length = 0;
  }
}
