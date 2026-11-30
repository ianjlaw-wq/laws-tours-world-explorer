# Assets, licences and attribution

Laws Tours: World Explorer uses only assets that are free to redistribute. Nothing was bought, and
no commercial game assets were used. This file lists every third-party asset and tool that ships
with the game or that produced something it ships.

## Shipped with the game

| What | Source | Licence | Notes |
|---|---|---|---|
| Stone, grass, meadow, cliff, boulder, trail and thatch photo textures (`public/textures/`) | [Poly Haven](https://polyhaven.com) | CC0 1.0 (public domain) | Per-file list in `public/textures/LICENSE.md`. Downscaled to 1k WebP. |
| Killa's recorded dialogue (`public/voice/*.mp3`) | Generated locally with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), voice `af_heart` | Model weights and voices: Apache-2.0 | Synthetic voice. It is not a recording or clone of a real person. See "Killa's voice" below. |
| Babylon.js engine | [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js) | Apache-2.0 | npm dependency, bundled by Vite. |

Everything else is generated in code at runtime. That covers:
- all geometry: masonry, buildings, terraces, the explorer, Killa, the inhabitants, the llamas and alpacas, the condors, and the artefacts;
- foliage cards, clouds, fabric patterns and glyph textures;
- all sound effects and ambience (Web Audio synthesis, no audio files).

## Development tools (not shipped)

| Tool | Licence | Used for |
|---|---|---|
| [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) 0.6.x | MIT | Running Kokoro on the CPU in `scripts/generate-voice.py`. |
| ONNX Runtime | MIT | Inference backend for kokoro-onnx. |
| espeak-ng (via espeakng-loader) | GPL-3.0 | Phonemisation during generation only. It is not distributed and not linked into the game. |
| soundfile / libsndfile | BSD-3 / LGPL-2.1 | Writing the MP3 files. |
| esbuild | MIT | `scripts/export-lines.mjs` reads the dialogue from `src/game/story.ts`. |
| Playwright-core | Apache-2.0 | Automated tests and screenshots. |

## Killa's voice

- **How it is made.** `node scripts/export-lines.mjs` collects every spoken line, and
  `scripts/generate-voice.py` renders them with Kokoro on the developer's own machine. Setup steps
  are in the script's header. There is no cloud service, account or cost.
- **How the game uses it.** It plays the MP3 clips, about 1.6 MB for 37 lines. Each clip is
  looked up by a hash of the line's text (`src/game/voiceHash.ts`).
- **When a clip is missing.** If a line is edited and not regenerated, or a clip fails to load,
  the game falls back to the browser's own speech synthesis. Subtitles are always available.
- **Voice choice.** `af_heart` is a warm, neutral (American English) female voice from the Kokoro
  voice pack. No accent is imitated.
- **Quechua words.** "Allillanchu" and "Killa" are respelled for the phonemiser, so their
  pronunciation is approximate. The subtitles keep the correct spelling.
- **Disclosure.** The settings screen says that the voice is AI-generated and not a human actor.

## Animals: why they are procedural

Licensed models were looked for before building the llamas, alpacas and condors in code:

- **[Quaternius "Animated Farm Animal Pack"](https://opengameart.org/content/lowpoly-animated-farm-animal-pack) (CC0).**
  It includes an alpaca and a llama, but in a stylised cartoon look that does not match the
  game. It is also only available as FBX/OBJ, with no glTF.
- **Realistic animated alpaca and llama models** on CGTrader, Superhive and similar marketplaces.
  These are paid, so they were excluded.
- **Several "free" models on asset aggregators.** Their redistribution terms or provenance were
  unclear, so they were excluded.

The animals are therefore jointed procedural figures drawn with thin instances. That gives one
draw call per body part for the whole herd. The llamas and alpacas move with a pacing gait (both
legs on one side together), and their cadence follows their speed so the feet do not slide.

## Historical and fictional content

Everything fictional is marked **Story** in the journal and kept separate from **History**. That
includes:
- the puzzles;
- the clue stones;
- the silver moon, the golden sun and the golden condor;
- the hidden chamber under the Temple of the Condor;
- Killa herself.

Reconstructions of the city's appearance, people and clothing are artistic impressions.
