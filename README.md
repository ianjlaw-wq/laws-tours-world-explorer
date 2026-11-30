# Laws Tours — World Explorer

A mobile-first, browser-based 3D exploration adventure. First destination: **Machu Picchu, Peru**.

Built with [Babylon.js](https://www.babylonjs.com/) (Apache-2.0), TypeScript and Vite. Deployed to GitHub Pages.

## Play

- **Touchscreen (landscape):** fixed joystick bottom-left, **RUN** button to switch between walking and running (about twice walking speed, no stamina), swipe anywhere else to look, pinch to zoom, JUMP button to jump, TALK / EXAMINE / TAKE / WATCH button to interact, 📖 for the Journal.
- **Top-right controls:** **CC** subtitles on/off, **🔊** Killa's spoken voice on/off, **⚙** pause/settings (voice, subtitles, sound, voice volume, ambience volume, controls). Preferences are saved in the browser.
- **Keyboard & mouse:** WASD / arrow keys to walk, hold Shift to run (R toggles running), Space to jump, drag to look, mouse wheel to zoom, E to interact, Enter / 1-4 in conversations, J for the Journal, Esc to close panels or skip the introduction / transformation.
- URL options: `?fps` shows frame-time statistics (average, worst frame, counts of frames over 33 / 50 ms, JavaScript vs render time, draw calls); `?quality=low` disables shadows and grass for slower phones.

### The adventure (Milestone E)

Four puzzles, each rewarding a treasure. All four puzzles, their clues and the treasures are fiction (marked **Story** in the journal):

1. **The Carved Doorway** on the agricultural terraces: turning stones → the golden llama.
2. **Temple of the Three Windows**: read three clue stones around the Sacred Plaza, then set the carved window stones → the silver moon disc.
3. **Intihuatana**: move a sun through the hours and seasons until the stone's shadow touches three marked stones in order → the golden sun disc. This works regardless of real time or lighting.
4. **Temple of the Condor**: return the three treasures to their niches. A hidden stairway then opens to a chamber with the golden condor, followed by the finale and free exploration.

There are 73 gold coins. Each trail appears after the previous treasure is taken, and 20 more are hidden around the city. Llamas, alpacas, condors and about two dozen inhabitants appear once the city comes to life.

### Killa's voice

Killa's lines are **pre-recorded with an AI text-to-speech voice**: Kokoro-82M (Apache-2.0), run locally during development with `scripts/generate-voice.py`. They ship as about 1.6 MB of MP3 in `public/voice/`, and the phone only plays audio files. Each clip is found by a hash of its line's text.
- **Lines without a clip:** an edited or new line uses the browser's built-in speech synthesis until it is regenerated.
- **Blocked autoplay:** if the browser blocks it, a **▶ Play voice** button appears.
- **Subtitles:** shown automatically when voice is unavailable or muted.

To regenerate the clips: `node scripts/export-lines.mjs`, then `scripts/generate-voice.py` (setup steps are in the script header).

## Develop

```bash
npm install
npm run dev        # local dev server (http://localhost:5173/laws-tours-world-explorer/)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build (http://localhost:4173/laws-tours-world-explorer/)
npm run smoke      # headless browser smoke test against the preview server (screenshots in test-output/)
npm run touchtest  # real multi-touch (CDP) checks of the fixed joystick, camera gestures and JUMP
npm run advtest    # end-to-end adventure test: Killa, transformation, coins, puzzle, chamber, journal, saves
npm run dtest      # Milestone D: spoken welcome, cinematic, CC/voice controls, fallbacks, arrow, saves, old saves
npm run etest      # Milestones E/F: running, four puzzles, coins, voice clips, wildlife, inhabitants, saves, niches, rendering (--only=run,puzzles,voice,life,saves,niches,f)
node scripts/review-shots.mjs <label> [url]   # fixed-camera screenshots + draw/triangle metrics into review/<label>/ (git-ignored)
node scripts/generate-masonry.mjs            # regenerate the original masonry textures
npm run perfprobe  # WebGL draw calls per frame at fixed viewpoints (compare builds; not phone timings)
```

The smoke test needs a Chromium binary: it uses the Playwright browser cache, or set `CHROME_PATH`.

## Project layout

```
src/
  main.ts              bootstrap, loading screen, game loop, adaptive quality
  input.ts             keyboard, mouse, virtual joystick, swipe/pinch camera, jump
  camera.ts            third-person follow camera with terrain/wall avoidance
  audio.ts             procedural zone-based soundscape via Web Audio (wind, river, birds, village, animals, surface footsteps, chamber echo)
  player/explorer.ts   procedural explorer model + animation
  player/controller.ts walk/run/jump kinematic controller
  world/layout.ts      site layout: trail, sectors, terraces, named zones
  world/terrain.ts     height model, terrain meshes, exact ground queries
  world/colliders.ts   box collision world
  world/site.ts        Sun Gate, terraces, temples, houses, trees, trail paving, clouds
  world/environment.ts sky, sun, fog, shadows, river
  world/textures.ts    procedural textures (foliage, grass, clouds)
  game/adventure.ts    opening (Killa, transformation cinematic), coins, doorway + puzzle, chamber, journal, autosave
  game/story.ts        dialogue, objectives, journal notes (each labelled History or Story)
  game/voice.ts        spoken dialogue: bundled clips, speech-synthesis fallback
  game/prefs.ts        voice / subtitle / sound preferences (localStorage)
  game/nav.ts          route-following objective arrow
  game/save.ts         versioned localStorage save
  world/crops.ts       maize and potato models (thin-instanced)
  world/villagers.ts   inhabitants of the living city (jointed, thin-instanced)
  world/fauna.ts       llamas, alpacas and Andean condors (jointed, thin-instanced)
  world/rig.ts         shared helpers for jointed thin-instanced characters
  game/quests.ts       puzzles 2-4, the hidden condor chamber and the finale
  game/coins.ts        coin trails and hidden coins
  game/artefacts.ts    treasure models (llama, moon, sun, condor)
  game/voiceHash.ts    text hash shared by the game and the clip generator
  game/glyphs.ts       carved symbols shared by the 3D wheels and the puzzle panel
```

## Saving

Progress is saved automatically in the browser's localStorage (key `ltwe.save.v1`) every few seconds,
on every collectible/puzzle/dialogue event and when the page is hidden: last safe position, checkpoint,
collected coin IDs, gold, solved puzzles, discovered landmarks, transformation and dialogue flags.
The loading screen offers *Continue* or *New journey*; the Journal also has a reset button.
Voice/subtitle/sound preferences are stored separately (`ltwe.prefs.v1`) and survive a new journey.
Milestone D saves continue straight to puzzle 2 with the golden llama in the inventory. Milestone C saves load safely (e.g. a save that had seen the transformation but not met Killa gets a
short greeting from her at the guardhouse instead of the full opening).

## Accuracy and assets

- **The landscape and ruins are an artistic approximation** inspired by the real layout of Machu Picchu (saddle between Machu Picchu Mountain and Huayna Picchu, Sun Gate on the south-east ridge, agricultural terraces, main plaza, upper/lower sectors). Distances and heights are compressed for gameplay; it is **not** survey-accurate.
- **Full asset and licence list:** `docs/ASSETS.md`.
- **Photo textures:** CC0 (public domain) from Poly Haven. See `public/textures/LICENSE.md`. Regenerate with `node scripts/prepare-textures.mjs`.
- Geometry, the explorer, foliage cards, clouds and audio are generated in code. Libraries: Babylon.js (Apache-2.0); Vite/TypeScript (build-time only).

- **Story vs history:** Killa, both hidden chambers, all four puzzles and their mechanisms, the clue stones and all four treasures are fictional.
  The living city (people, roofs, crops, smoke) is an artistic impression; crop placement on the terraces is plausible, not archaeologically established.
  Journal notes and dialogue notes are tagged **History** (documented / widely accepted) or **Story** (invented).

## Status

Milestone F (realism, performance and fixes). See `docs/ROADMAP.md`.
