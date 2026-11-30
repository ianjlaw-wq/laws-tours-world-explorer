// Reproducible review screenshots + rendering metrics (Milestone F before/after comparison).
// Usage: node scripts/review-shots.mjs <label> [url]
// Writes review/<label>/<scene>.png and review/<label>/metrics.json (review/ is git-ignored).
// Fixed: viewport 1280x720 desktop, quality=high, same save, same player pose and camera
// (alpha/beta/radius/fov), HUD hidden, sun/lighting are static in the game. Headless swiftshader:
// draw calls / meshes / triangles are meaningful; millisecond timings are NOT phone timings.
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const label = args[0] ?? 'snapshot';
const base = args[1] ?? 'http://localhost:4173/laws-tours-world-explorer/';
const out = join('review', label);
mkdirSync(out, { recursive: true });
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const dir = join(homedir(), '.cache/ms-playwright');
  for (const d of readdirSync(dir).filter((d) => d.startsWith('chromium-')).sort().reverse()) {
    const p = join(dir, d, 'chrome-linux64/chrome');
    if (existsSync(p)) return p;
  }
  throw new Error('No Chromium found');
}
const browser = await chromium.launch({ executablePath: findChrome(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => {
  const w = window;
  w.__draws = 0;
  for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) {
    if (!C) continue;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = C.prototype[f];
      if (!orig) continue;
      C.prototype[f] = function (...a) { w.__draws++; return orig.apply(this, a); };
    }
  }
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// living city, puzzles 1-3 solved, the three treasures standing in the niches (wrong order: unsolved)
const save = {
  v: 1, pos: { x: 27.8, y: -2, z: -18, heading: -Math.PI / 2 }, checkpoint: 'condor', coins: [], gold: 300,
  puzzles: ['mp-turning-stones', 'mp-three-windows', 'mp-intihuatana'], discovered: [],
  flags: { transformed: true, introDialogue: true, treasure: true }, objective: 'p4', heard: ['p2', 'p3', 'p4'],
  artefacts: ['golden-llama', 'silver-moon', 'golden-sun'], clues: ['clue-star', 'clue-sun', 'clue-moon'],
  niches: ['golden-sun', 'silver-moon', 'golden-llama'], savedAt: 1,
};
const t0 = Date.now();
await page.goto(base + '?fps');
await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('ltwe.seenHelp', '1'); localStorage.setItem('ltwe.save.v1', JSON.stringify(s)); }, save);
await page.reload();
await page.waitForSelector('#start-btn:not([hidden])', { timeout: 240000 });
const loadSeconds = (Date.now() - t0) / 1000;
await page.click('#start-btn');
await page.waitForTimeout(1500);
await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }' });

const frames = (n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => { if (++k >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);

// [name, player x, z, heading, cam alpha offset from behind, beta, radius, extra]
const SCENES = [
  ['1-sungate', 150, -239, null, 0, 1.38, 9, { lookAt: [0, -40] }],
  ['2-guardhouse', -10, -108, null, 0, 1.3, 9, { lookAt: [0, 0] }],
  ['3-stonework', -20.5, 32, -Math.PI / 2, 0.5, 1.45, 4.2, {}],
  ['4-buildings-roofs', 26, -2, 0.3, 0.3, 1.2, 12, {}],
  ['5-main-plaza', -2, 18, Math.PI, 0, 1.3, 9, {}],
  ['6-terraces', 2, -60, Math.PI, 0.35, 1.15, 14, {}],
  ['7-mountains-valley', 46, 30, null, 0, 1.45, 8, { lookAt: [200, 120] }],
  ['8-condors', -6, -110, null, 0, 1.45, 7, { lookAt: [0, 0], condors: true }],
  ['9-niches', 27.8, -18, -Math.PI / 2, 0, 1.42, 5.6, { nicheView: true }],
];

const metrics = { label, base, loadSeconds, viewport: '1280x720', quality: 'high', scenes: {} };
for (const [name, x, z, heading, dAlpha, beta, radius, extra] of SCENES.filter((sc) => !only.length || only.some((o) => sc[0].startsWith(o)))) {
  const h = extra.lookAt ? Math.atan2(extra.lookAt[0] - x, extra.lookAt[1] - z) : heading;
  await page.evaluate(([x, z, h, dAlpha, beta, radius, extra]) => {
    const g = window.__ltwe;
    g.input.lastLookTime = performance.now() + 1e9; // no automatic camera re-centring
    g.adventure.d.explorerRoot.setEnabled(true);
    g.teleport(x, z, h);
    const cam = g.camera.cam;
    cam.alpha += dAlpha;
    cam.beta = beta;
    cam.radius = radius;
    if (extra.condors) {
      // bring the condors round at eye level ~40-70 m in front of the camera
      const p = g.player.pos;
      g.adventure.condors.gather(p.x + Math.sin(h) * 32, p.y - 13, p.z + Math.cos(h) * 32, 120);
      g.adventure.d.explorerRoot.setEnabled(false);
    }
    window.__cam = { alpha: cam.alpha, beta, radius, fov: cam.fov };
  }, [x, z, h, dAlpha, beta, radius, extra]);
  await frames(extra.condors ? 200 : 40);
  await page.evaluate(([dAlpha, beta, radius]) => { const c = window.__ltwe.camera.cam; c.beta = beta; c.radius = radius; void dAlpha; }, [dAlpha, beta, radius]);
  await frames(4);
  const m = await page.evaluate(() => new Promise((res) => {
    const g = window.__ltwe;
    const sc = g.player && g.camera.cam.getScene();
    let n = 0; const start = window.__draws;
    const f = () => {
      if (++n <= 10) { requestAnimationFrame(f); return; }
      const draws = (window.__draws - start) / 10;
      const act = sc.getActiveMeshes();
      let tris = 0;
      for (let i = 0; i < act.length; i++) {
        const mm = act.data[i];
        const inst = mm.thinInstanceCount || (mm.instances ? mm.instances.length + 1 : 1);
        tris += ((mm.getTotalIndices?.() ?? 0) / 3) * inst;
      }
      let tex = 0;
      for (const t of sc.textures) { const s = t.getSize?.(); if (s && s.width) tex += s.width * s.height * 4 * (t.noMipmap ? 1 : 1.33) * (t.isCube ? 6 : 1); }
      const st = g.sceneStats();
      const pf = g.perfStats();
      res({ drawCalls: draws, activeMeshes: act.length, activeTriangles: Math.round(tris), meshes: st.meshes, materials: st.materials,
        textures: sc.textures.length, textureMB: Math.round(tex / 1048576), jsAvgMs: pf.jsAvgMs, renderAvgMs: pf.renderAvgMs, cam: window.__cam,
        player: { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z } });
    };
    requestAnimationFrame(f);
  }));
  metrics.scenes[name] = m;
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(name.padEnd(20), `draws ${m.drawCalls.toFixed(0).padStart(4)}  active ${String(m.activeMeshes).padStart(4)}  tris ${String(m.activeTriangles).padStart(8)}  js ${m.jsAvgMs.toFixed(1)} ms  render ${m.renderAvgMs.toFixed(1)} ms`);
}
metrics.errors = errors;
writeFileSync(join(out, only.length ? `metrics-${only.join('_')}.json` : 'metrics.json'), JSON.stringify(metrics, null, 1));
console.log(`load ${loadSeconds.toFixed(1)} s, textures ${Object.values(metrics.scenes)[0].textureMB} MB est., errors ${errors.length}`);
await browser.close();
process.exit(errors.length ? 1 : 0);
