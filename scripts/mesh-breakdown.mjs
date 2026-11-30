// Lists the most expensive active meshes (triangles x instances) at a few viewpoints, plus the
// shadow-map caster list. Usage: node scripts/mesh-breakdown.mjs [url]
import { chromium } from 'playwright-core';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const base = process.argv[2] ?? 'http://localhost:4173/laws-tours-world-explorer/';
const dir = join(homedir(), '.cache/ms-playwright');
const exe = readdirSync(dir).filter((d) => d.startsWith('chromium-')).sort().reverse().map((d) => join(dir, d, 'chrome-linux64/chrome')).find(existsSync);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const save = { v: 1, pos: { x: 0, y: 0, z: 0, heading: 0 }, checkpoint: 'chamber', coins: [], gold: 0, puzzles: ['mp-turning-stones'], discovered: [], flags: { transformed: true, introDialogue: true, treasure: true }, objective: 'p2go', artefacts: ['golden-llama'], heard: ['p2'], savedAt: 1 };
await page.goto(base);
await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('ltwe.seenHelp', '1'); localStorage.setItem('ltwe.save.v1', JSON.stringify(s)); }, save);
await page.reload();
await page.waitForSelector('#start-btn:not([hidden])', { timeout: 240000 });
await page.click('#start-btn');
await page.waitForTimeout(1500);
for (const [name, x, z, tx, tz] of [['sungate', 150, -239, 0, -40], ['plaza', -2, 18, -2, -20]]) {
  const r = await page.evaluate(([x, z, tx, tz]) => new Promise((res) => {
    const g = window.__ltwe;
    g.teleport(x, z, Math.atan2(tx - x, tz - z));
    let n = 0;
    const f = () => {
      if (++n < 20) { requestAnimationFrame(f); return; }
      const sc = g.camera.cam.getScene();
      const act = sc.getActiveMeshes();
      const rows = [];
      let total = 0;
      for (let i = 0; i < act.length; i++) {
        const m = act.data[i];
        const inst = m.thinInstanceCount || (m.instances ? m.instances.length + 1 : 1);
        const t = Math.round(((m.getTotalIndices?.() ?? 0) / 3) * inst);
        total += t;
        rows.push([m.name, t, inst, m.material?.name ?? '-']);
      }
      rows.sort((a, b) => b[1] - a[1]);
      const sg = sc.lights.find((l) => l.getShadowGenerator?.())?.getShadowGenerator();
      const rl = sg?.getShadowMap()?.renderList ?? [];
      let shadowTris = 0;
      for (const m of rl) shadowTris += ((m.getTotalIndices?.() ?? 0) / 3) * (m.thinInstanceCount || 1);
      res({ total, n: act.length, top: rows.slice(0, 22), shadowCasters: rl.length, shadowTris: Math.round(shadowTris), shadowSize: sg?.getShadowMap()?.getSize().width });
    };
    requestAnimationFrame(f);
  }), [x, z, tx, tz]);
  console.log(`\n== ${name}: ${r.n} active meshes, ${r.total} triangles; shadow casters ${r.shadowCasters} (${r.shadowTris} tris, map ${r.shadowSize})`);
  for (const [nm, t, inst, mat] of r.top) console.log(`${String(t).padStart(9)}  x${String(inst).padEnd(6)} ${nm}  [${mat}]`);
}
await browser.close();
