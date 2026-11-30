#!/usr/bin/env python3
"""Generate Killa's recorded dialogue locally with the Kokoro-82M neural TTS model (CPU, offline).

Development-time only: the game ships the resulting MP3 files and never synthesises speech on the
player's device (browser speech synthesis remains only as a fallback for missing clips).

Setup (one time, outside the repo; ~350 MB of model files):
    python3 -m venv ~/.cache/ltwe-tts/venv
    ~/.cache/ltwe-tts/venv/bin/pip install kokoro-onnx soundfile
    curl -L -o ~/.cache/ltwe-tts/kokoro-v1.0.onnx \
      https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -L -o ~/.cache/ltwe-tts/voices-v1.0.bin \
      https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
Run:
    node scripts/export-lines.mjs
    ~/.cache/ltwe-tts/venv/bin/python scripts/generate-voice.py

Licences: Kokoro-82M weights and voices Apache-2.0 (hexgrad); kokoro-onnx MIT; phonemisation via
espeak-ng (GPL-3.0, used as a build tool only). Voice "af_heart" is a synthetic voice shipped
with the model, not a clone of an identifiable person.
"""
import json, os, re, sys
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.expanduser(os.environ.get("LTWE_TTS", "~/.cache/ltwe-tts"))
VOICE = os.environ.get("LTWE_VOICE", "af_heart")
SPEED = float(os.environ.get("LTWE_SPEED", "0.93"))
OUT = os.path.join(ROOT, "public", "voice")

# Pronunciation help for Quechua words (respelled for the English phonemiser; subtitles keep the
# real spelling).
# Checked against the phonemiser's output (k.tokenizer.phonemize):
#   "Machu Picchu" as written -> /ˈmætʃuː ˈpɪkuː/ ("MATCH-oo PICK-oo": wrong, the ch is lost)
#   "Mahchoo Peekchoo"        -> /ˈmɑːtʃuː ˈpiːktʃuː/ ("MAH-choo PEEK-choo")
#   "Eentee-wah-tahna"        -> /ˈiːntiːwˈɑːtˈɑːnə/ (Quechua: een-tee-wah-TAH-nah)
RESPELL = {
    r"\bMachu Picchu\b": "Mahchoo Peekchoo",
    r"\bHuayna Picchu\b": "Wayna Peekchoo",
    r"\bPicchu\b": "Peekchoo",
    r"\bIntipunku\b": "Eentee Poonkoo",
    r"\bAllillanchu\b": "Ah-yee-yahn-choo",
    r"\bKilla\b": "Keeya",
    r"\bIntihuatana\b": "Eentee-wah-tahna",
    r"\bSapa Inca\b": "Sahpa Inca",
}

def speakable(text: str) -> str:
    for k, v in RESPELL.items():
        text = re.sub(k, v, text)
    return text

def trim(a: np.ndarray, sr: int) -> np.ndarray:
    thr = 0.01 * max(1e-6, float(np.max(np.abs(a))))
    idx = np.where(np.abs(a) > thr)[0]
    if not len(idx):
        return a
    start = max(0, idx[0] - int(0.03 * sr))
    end = min(len(a), idx[-1] + int(0.12 * sr))
    return a[start:end]

def main():
    lines = json.load(open(os.path.join(ROOT, "voice", "lines.json")))
    os.makedirs(OUT, exist_ok=True)
    k = Kokoro(os.path.join(CACHE, "kokoro-v1.0.onnx"), os.path.join(CACHE, "voices-v1.0.bin"))
    # LTWE_ONLY=<regex>: regenerate only matching lines (others keep their existing clips)
    only = os.environ.get("LTWE_ONLY")
    mpath = os.path.join(ROOT, "src", "game", "voice-manifest.json")
    old = json.load(open(mpath)) if os.path.exists(mpath) else {}
    manifest = {}
    for h, text in lines.items():
        if only and not re.search(only, text) and h in old and os.path.exists(os.path.join(OUT, f"{h}.mp3")):
            manifest[h] = old[h]
            continue
        path = os.path.join(OUT, f"{h}.mp3")
        samples, sr = k.create(speakable(text), voice=VOICE, speed=SPEED, lang="en-us")
        samples = trim(np.asarray(samples, dtype=np.float32), sr)
        # gentle normalisation to about -1 dBFS peak, plus 0.15 s of lead-in silence
        samples = samples / max(1e-6, float(np.max(np.abs(samples)))) * 0.89
        samples = np.concatenate([np.zeros(int(0.15 * sr), dtype=np.float32), samples])
        sf.write(path, samples, sr, format="MP3", compression_level=0.6)
        manifest[h] = round(len(samples) / sr, 2)
        print(f"{h}  {manifest[h]:5.1f}s  {text[:60]}\n          phonemes: {k.tokenizer.phonemize(speakable(text), 'en-us')[:110]}")
    # remove clips for lines that no longer exist
    for f in os.listdir(OUT):
        if f.endswith(".mp3") and f[:-4] not in manifest:
            os.remove(os.path.join(OUT, f))
    json.dump(manifest, open(mpath, "w"), indent=1, sort_keys=True)
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f"{len(manifest)} clips, {total / 1024:.0f} KB, voice {VOICE}")

if __name__ == "__main__":
    sys.exit(main())
