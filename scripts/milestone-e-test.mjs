// Milestone E checks: running (RUN toggle, Shift, travel time, downhill stability, multitouch),
// the four-puzzle adventure, coins and persistence, wildlife and inhabitants, audio/voice controls,
// saves (including Milestone D saves) and the completion sequence. Captures inspection screenshots.
//
// Usage: node scripts/milestone-e-test.mjs [url] [--only=run,puzzles,...]
// Exit code is non-zero when any check fails or the page logs an error.
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith('--')) ?? 'http://localhost:4173/laws-tours-world-explorer/';
const only = (args.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const want = (s) => !only.length || only.includes(s);
mkdirSync('test-output', { recursive: true });
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const dir = join(homedir(), '.cache/ms-playwright');
  for (const d of readdirSync(dir).filter((d) => d.startsWith('chromium-')).sort().reverse()) {
    const p = join(dir, d, 'chrome-linux64/chrome');
    if (existsSync(p)) return p;
  }
  throw new Error('No Chromium found; set CHROME_PATH');
}
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };
const browser = await chromium.launch({
  executablePath: findChrome(),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
const r1 = (v) => Math.round(v * 10) / 10;

/** Open the game. `save` = localStorage save JSON to install first (null = fresh). */
async function open({ touch = false, save = null, quality = 'low', w = 800, h = 450, prefs = null } = {}) {
  const ctx = await browser.newContext(touch
    ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }
    : { viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGE ERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text()); } });
  await page.goto(base + (quality ? `?quality=${quality}` : ''));
  await page.evaluate(([s, p]) => {
    localStorage.clear();
    localStorage.setItem('ltwe.seenHelp', '1');
    if (s) localStorage.setItem('ltwe.save.v1', s);
    if (p) localStorage.setItem('ltwe.prefs.v1', p);
  }, [save ? JSON.stringify(save) : null, prefs ? JSON.stringify(prefs) : null]);
  await page.reload();
  await page.waitForSelector('#start-btn:not([hidden])', { timeout: 180000 });
  if (touch) await page.tap('#start-btn'); else await page.click('#start-btn');
  await page.waitForTimeout(800);
  return { ctx, page };
}
const G = (page, fn, arg) => page.evaluate(fn, arg);
/** Wait for n rendered frames (headless software rendering is slow: wall-clock waits under-simulate). */
const frames = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => { if (++k >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
const state = (page) => G(page, () => window.__ltwe.adventure.debugState());

const SUNGATE_TO_GUARDHOUSE = [[150, -239], [128, -216], [102, -194], [74, -170], [49, -148], [26, -129], [10, -117], [0, -112], [-6, -112]];

// ---------------------------------------------------------------------------------------------
if (want('run')) {
  console.log('\n== Running and movement ==');
  const { ctx, page } = await open();
  await G(page, () => window.__ltwe.skipIntro());
  // walk, then run, the whole Sun Gate -> Guardhouse route
  const walk = await G(page, (pts) => { const g = window.__ltwe; g.teleport(159.6, -249.4); return g.travel(pts, false); }, SUNGATE_TO_GUARDHOUSE);
  const run = await G(page, (pts) => { const g = window.__ltwe; g.teleport(159.6, -249.4); return g.travel(pts, true); }, SUNGATE_TO_GUARDHOUSE);
  check('walk Sun Gate -> Guardhouse arrives', walk.arrived, `${r1(walk.seconds)} s`);
  check('run Sun Gate -> Guardhouse arrives', run.arrived, `${r1(run.seconds)} s`);
  check('running roughly halves the travel time', run.seconds < walk.seconds * 0.6, `ratio ${r1(run.seconds / walk.seconds * 100)}%`);
  check('running downhill stays on the ground (no long falls)', run.longestAir < 20, `airborne frames ${run.airFrames}, longest ${run.longestAir}`);
  check('running downhill never hops off the ground', run.airFrames === 0, `slope reversals ${run.bounces} (terrain undulation)`);
  check('no respawns on the trail', run.respawns === 0 && walk.respawns === 0);
  // running down the terrace stairway
  const stairs = await G(page, () => { const g = window.__ltwe; g.teleport(-2, -108); return g.travel([[-2, -104], [-2, -46]], true); });
  check('running down the terrace stairway', stairs.arrived && stairs.longestAir < 20, `${r1(stairs.seconds)} s, longest air ${stairs.longestAir}`);
  // desktop: Shift runs, R toggles
  const speed = async (keys) => {
    await G(page, () => { const g = window.__ltwe; g.teleport(-2, -90, 0); g.player.vel.setAll(0); });
    for (const k of keys) await page.keyboard.down(k);
    await frames(page, 60);
    const v = await G(page, () => window.__ltwe.player.horizontalSpeed);
    for (const k of [...keys].reverse()) await page.keyboard.up(k);
    await frames(page, 30);
    return v;
  };
  const vw = await speed(['KeyW']);
  const vr = await speed(['ShiftLeft', 'KeyW']);
  await page.keyboard.press('KeyR');
  const vt = await speed(['KeyW']);
  await page.keyboard.press('KeyR');
  check('desktop W walks', vw > 2.4 && vw < 3.3, `${r1(vw)} m/s`);
  check('desktop Shift+W runs about twice as fast', vr > vw * 1.8 && vr < vw * 2.4, `${r1(vr)} m/s`);
  check('desktop R toggles running', vt > vw * 1.8, `${r1(vt)} m/s`);
  // jump while running
  const jr = await G(page, () => { const g = window.__ltwe; g.teleport(-2, -60, Math.PI); return g.simulate(1.2, 0, 1, true, 20); });
  check('jump while running', jr.maxY > -1 && jr.grounded, `maxY ${r1(jr.maxY)}`);
  await ctx.close();

  // ---- touch: RUN button with joystick, camera swipe and JUMP (real CDP multi-touch) ----
  console.log('\n== RUN button (touch) ==');
  const t = await open({ touch: true });
  const tp = t.page;
  await G(tp, () => { const g = window.__ltwe; g.skipIntro(); g.teleport(0, 10, 0); });
  const cdp = await t.ctx.newCDPSession(tp);
  const active = new Map();
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...active.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id, radiusX: 4, radiusY: 4, force: 1 })) });
  const down = async (id, x, y) => { active.set(id, { x, y }); await send('touchStart'); };
  const move = async (id, x, y, steps = 6) => { const p = active.get(id); const sx = p.x, sy = p.y; for (let i = 1; i <= steps; i++) { p.x = sx + (x - sx) * i / steps; p.y = sy + (y - sy) * i / steps; await send('touchMove'); } };
  const up = async (id) => { const p = active.get(id); active.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: p.x, y: p.y, id }] }); };
  const rect = (sel) => G(tp, (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom }; }, sel);
  const runR = await rect('#btn-run');
  const jumpR = await rect('#btn-jump');
  const joyR = await rect('#joystick-base');
  check('RUN button visible on touch', runR.w >= 50, `${Math.round(runR.w)} px at ${Math.round(runR.x)},${Math.round(runR.y)}`);
  const overlap = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
  check('RUN does not overlap JUMP', !overlap(runR, jumpR));
  // walk with the joystick (full deflection, run off)
  await down(1, joyR.x, joyR.y);
  await move(1, joyR.x, joyR.y - 60);
  await frames(tp, 45);
  const vWalk = await G(tp, () => window.__ltwe.player.horizontalSpeed);
  // second finger taps RUN while the joystick is held
  await down(2, runR.x, runR.y); await up(2);
  await frames(tp, 60);
  const s1 = await G(tp, () => ({ v: window.__ltwe.player.horizontalSpeed, on: window.__ltwe.input.runToggle, cls: document.getElementById('btn-run').className, joy: window.__ltwe.input.joystickActive(), lbl: document.querySelector('#btn-run .lbl').textContent }));
  check('joystick full deflection walks (run off)', vWalk > 2.4 && vWalk < 3.3, `${r1(vWalk)} m/s`);
  check('tapping RUN while walking switches to running', s1.on && s1.v > vWalk * 1.7, `${r1(s1.v)} m/s`);
  check('RUN shows its active state', s1.cls.includes('on') && s1.lbl === 'RUNNING', s1.cls);
  check('RUN tap does not release the joystick', s1.joy);
  // camera swipe with a third finger while running
  const a0 = await G(tp, () => window.__ltwe.camera.cam.alpha);
  await down(3, 600, 200); await move(3, 700, 210, 8); await up(3);
  const a1 = await G(tp, () => ({ a: window.__ltwe.camera.cam.alpha, v: window.__ltwe.player.horizontalSpeed, joy: window.__ltwe.input.joystickActive() }));
  check('camera swipe while running turns the camera', Math.abs(a1.a - a0) > 0.2, `dAlpha ${r1(a1.a - a0)}`);
  check('still running during the swipe', a1.v > 5 && a1.joy, `${r1(a1.v)} m/s`);
  // jump while running
  await down(4, jumpR.x, jumpR.y); await up(4);
  await tp.waitForTimeout(150);
  const jumped = await G(tp, () => !window.__ltwe.player.grounded || window.__ltwe.player.vel.y > 0);
  check('JUMP works while running and holding the joystick', jumped);
  await tp.waitForTimeout(1000);
  // screenshot: running down from the Sun Gate
  await up(1);
  await G(tp, () => { const g = window.__ltwe; g.teleport(128, -216, Math.atan2(102 - 128, -194 + 216)); });
  await down(1, joyR.x, joyR.y); await move(1, joyR.x, joyR.y - 60);
  await frames(tp, 50);
  await tp.screenshot({ path: 'test-output/e-run-sungate.png' });
  await up(1);
  await frames(tp, 40);
  const stop = await G(tp, () => window.__ltwe.player.horizontalSpeed);
  check('releasing the joystick stops the explorer', stop < 0.5, `${r1(stop)} m/s`);
  // toggle back to walking
  await down(5, runR.x, runR.y); await up(5);
  check('tap RUN again returns to walking', !(await G(tp, () => window.__ltwe.input.runToggle)));
  await t.ctx.close();
}


// ---------------------------------------------------------------------------------------------
const ROUTES = {
  p2: [[14, -35.5], [8, -26], [-2, -12], [-10, -2], [-14.6, 2], [-21, 2], [-23, 5], [-23.6, 12], [-23.8, 21.5], [-27, 23.6], [-31.3, 24.2], [-31.3, 29.5], [-28.4, 32]],
  p3: [[-28.4, 32], [-31, 31], [-31.5, 40], [-32, 47], [-32, 49.3], [-32, 52.6], [-32, 55.4], [-32, 58.4], [-32, 59.3]],
  p4: [[-32, 59.3], [-32, 52.6], [-32, 48], [-27, 41], [-22, 40], [-15.4, 40], [-8, 32], [0, 16], [4, 10], [14, -2], [19.5, -6], [24.6, -6], [27.5, -10], [27.8, -17.4]],
  p4in: [[27.8, -17.4], [31.5, -18.6], [34, -18.4], [34, -16.4], [34, -13], [33.75, -8.6]],
};
const pressE = async (page) => { await page.keyboard.press('KeyE'); await frames(page, 4); };
const tele = (page, x, z, h) => G(page, ([x, z, h]) => window.__ltwe.teleport(x, z, h), [x, z, h]);
/** click the n-th row's prev (0) / next (1) button in the puzzle panel */
const rowBtn = (page, row, which) => page.click(`#pz-wheels .wheel-row:nth-child(${row + 1}) .wheel-btn:nth-of-type(${which + 1})`);

if (want('puzzles')) {
  console.log('\n== Four-puzzle adventure ==');
  const { ctx, page } = await open();
  await G(page, () => window.__ltwe.skipIntro());
  await frames(page, 6);
  let s = await state(page);
  check('coins total 60-80', s.coinsTotal >= 60 && s.coinsTotal <= 80, `${s.coinsTotal} ${JSON.stringify(s.coinGroups)}`);
  check('later trails hidden at first', s.coinsVisible === s.coinGroups.p1 + s.coinGroups.hidden, `visible ${s.coinsVisible}`);
  // every coin sits just above walkable ground and not inside a wall
  const bad = await G(page, () => {
    const g = window.__ltwe; const out = [];
    for (const c of g.adventure.coins) {
      const ground = g.world.groundAt(c.x, c.z, c.y, 0).y;
      if (c.y - ground < 0.6 || c.y - ground > 1.1 || g.world.solidAt(c.x, c.y, c.z, 0.05)) out.push(`${c.id}@${c.x.toFixed(1)},${c.z.toFixed(1)} h=${(c.y - ground).toFixed(2)}`);
    }
    return out;
  });
  check('all coins float just above open ground', bad.length === 0, bad.slice(0, 6).join(' '));
  // routes are walkable (deterministic controller run, puzzle 4 stairwell checked later)
  for (const k of ['p2', 'p3', 'p4']) {
    const r = await G(page, (pts) => { const g = window.__ltwe; g.teleport(pts[0][0], pts[0][1]); return g.travel(pts.slice(1), true, 200); }, ROUTES[k]);
    check(`route ${k} is walkable`, r.arrived, `${r1(r.seconds)} s, stopped at ${r1(r.x)},${r1(r.z)}`);
  }

  // ---- puzzle 1 (existing): solve and take the golden llama ----
  await tele(page, 14, -37.2, Math.PI);
  await pressE(page);
  s = await state(page);
  check('puzzle 1 panel opens with E', s.modal === 'puzzle');
  for (const i of [0, 1, 2]) await G(page, (i) => window.__ltwe.adventure.turnWheel(i, 1), i);
  await frames(page, 150);
  await tele(page, 14, -48.6, Math.PI);
  await pressE(page);
  s = await state(page);
  check('golden llama taken -> objective p2go', s.flags.treasure && s.objective === 'p2go' && s.artefacts.includes('golden-llama'), s.objective);
  check('trail 2 coins revealed', s.coinsVisible >= s.coinGroups.p1 + s.coinGroups.hidden + s.coinGroups.p2 - s.coins.length, `visible ${s.coinsVisible}`);
  await tele(page, 14, -36, Math.PI);
  await frames(page, 6);
  s = await state(page);
  check('nav points to the Temple of the Three Windows', s.nav.shown && /Three Windows/.test(s.nav.label), s.nav.label);
  check('beacon moved to the Three Windows', Math.abs(s.beaconAt.x + 25.2) < 0.5 && Math.abs(s.beaconAt.z - 32) < 0.5 && s.beacon, JSON.stringify(s.beaconAt));
  await page.screenshot({ path: 'test-output/e-p2-trail.png' });

  // ---- Killa at the Sacred Plaza ----
  await tele(page, -24, 10, 0);
  await frames(page, 10);
  s = await state(page);
  check('Killa relocated to the Sacred Plaza station', s.station === 2 && !s.relocating && Math.hypot(s.killa.x + 32.6, s.killa.z - 29.5) < 1, JSON.stringify(s.killa));
  await tele(page, -30, 25, 0);
  await frames(page, 90);
  s = await state(page);
  check('Killa starts the station conversation', s.stationTalk === 'p2' && s.modal === 'dialogue', `${s.stationTalk} ${s.node}`);
  await page.screenshot({ path: 'test-output/e-p2-killa.png' });
  await page.keyboard.press('Escape');
  await frames(page, 5);
  s = await state(page);
  check('station conversation can be skipped and is remembered', s.modal === 'none' && s.heard.includes('p2'));

  // ---- puzzle 2: clue stones and window stones ----
  for (const [x, z] of [[-41.55, 32], [-33.5, 40.8], [-35.4, 24.2]]) {
    await tele(page, x, z);
    await frames(page, 3);
    await pressE(page);
  }
  s = await state(page);
  check('three clue stones read', s.clues.length === 3, s.clues.join(','));
  await page.screenshot({ path: 'test-output/e-p2-clue.png' });
  await tele(page, -27.2, 32, Math.PI / 2);
  await pressE(page);
  s = await state(page);
  check('window puzzle opens', s.modal === 'puzzle' && s.quests.active === 'windows');
  await frames(page, 40);
  await page.screenshot({ path: 'test-output/e-p2-windows.png' });
  await rowBtn(page, 0, 1); await rowBtn(page, 1, 1); await rowBtn(page, 2, 0);
  await frames(page, 30);
  s = await state(page);
  check('window stones solved by observation (star, sun, moon)', s.puzzles.includes('mp-three-windows'), JSON.stringify(s.quests.windows));
  await page.screenshot({ path: 'test-output/e-p2-solved.png' });
  await frames(page, 200);
  await tele(page, -28.6, 32, Math.PI / 2);
  await frames(page, 3);
  await pressE(page);
  s = await state(page);
  check('silver moon taken -> p3go', s.artefacts.includes('silver-moon') && s.objective === 'p3go', s.objective);

  // ---- puzzle 3: Intihuatana shadow ----
  await tele(page, -32, 47, 0);
  await frames(page, 500);
  s = await state(page);
  if (s.stationTalk === 'p3') { await page.screenshot({ path: 'test-output/e-p3-killa.png' }); await page.keyboard.press('Escape'); await frames(page, 4); }
  check('Killa explained the Intihuatana', (await state(page)).heard.includes('p3'));
  await tele(page, -32, 59.3, 0);
  await pressE(page);
  s = await state(page);
  check('Intihuatana puzzle opens', s.quests.active === 'inti');
  await frames(page, 40);
  // wrong order first: summer dusk (hour 7, season 2)
  for (let i = 0; i < 3; i++) await rowBtn(page, 0, 1);
  await rowBtn(page, 1, 1);
  s = await state(page);
  const status = await page.textContent('#pz-status');
  check('out-of-order marker stays dark with an explanation', s.quests.lit === 0 && /dawn/.test(status), status);
  await page.screenshot({ path: 'test-output/e-p3-shadow.png' });
  // winter dawn (1, 0)
  for (let i = 0; i < 6; i++) await rowBtn(page, 0, 0);
  for (let i = 0; i < 2; i++) await rowBtn(page, 1, 0);
  s = await state(page);
  check('winter dawn lights the first stone', s.quests.lit === 1, `hour ${s.quests.hour} season ${s.quests.season}`);
  // noon of the equal day (4, 1)
  for (let i = 0; i < 3; i++) await rowBtn(page, 0, 1);
  await rowBtn(page, 1, 1);
  s = await state(page);
  check('equinox noon lights the second stone', s.quests.lit === 2, `hour ${s.quests.hour} season ${s.quests.season}`);
  for (let i = 0; i < 3; i++) await rowBtn(page, 0, 1);
  await rowBtn(page, 1, 1);
  s = await state(page);
  check('summer dusk completes the Intihuatana', s.puzzles.includes('mp-intihuatana'));
  await frames(page, 20);
  await page.screenshot({ path: 'test-output/e-p3-solved.png' });
  await frames(page, 220);
  await tele(page, -32, 59.4, 0);
  await frames(page, 3);
  await pressE(page);
  s = await state(page);
  check('golden sun taken -> p4go', s.artefacts.includes('golden-sun') && s.objective === 'p4go', s.objective);

  // ---- puzzle 4: niches, stairwell, chamber, finale ----
  await tele(page, 27, -9, Math.PI);
  await frames(page, 90);
  s = await state(page);
  if (s.stationTalk === 'p4') { await page.screenshot({ path: 'test-output/e-p4-killa.png' }); await page.keyboard.press('Escape'); await frames(page, 4); }
  check('Killa explained the Condor', (await state(page)).heard.includes('p4'));
  await tele(page, 27.8, -18, -Math.PI / 2);
  await pressE(page);
  s = await state(page);
  check('niche puzzle opens', s.quests.active === 'niches');
  for (let i = 0; i < 3; i++) await rowBtn(page, 0, 1);
  for (let i = 0; i < 2; i++) await rowBtn(page, 2, 1);
  await frames(page, 30);
  await page.screenshot({ path: 'test-output/e-p4-niches.png' });
  await rowBtn(page, 1, 1);
  s = await state(page);
  check('treasures in their niches open the condor', s.puzzles.includes('mp-condor') && s.objective === 'p4in', JSON.stringify(s.niches));
  await frames(page, 220);
  s = await state(page);
  check('lid slid away', s.quests.lidOpen);
  const down = await G(page, (pts) => { const g = window.__ltwe; g.teleport(pts[0][0], pts[0][1]); return g.travel(pts.slice(1), false, 120); }, ROUTES.p4in);
  check('stairwell leads down into the chamber', down.arrived && (await G(page, () => window.__ltwe.player.pos.y)) < -5.5, `${r1(down.seconds)} s`);
  await frames(page, 40); // already standing in the chamber (teleport would land on the roof)
  s = await state(page);
  check('condor chamber discovered', s.discovered.includes("The Condor's Hidden Chamber"));
  await page.screenshot({ path: 'test-output/e-p4-chamber.png' });
  await G(page, () => window.__ltwe.travel([[33.75, -7.6]], false, 20));
  await frames(page, 3);
  await pressE(page);
  s = await state(page);
  check('golden condor taken -> finale', s.artefacts.length === 4 && s.flags.complete && s.modal === 'cinematic', s.modal);
  await frames(page, 140);
  await page.screenshot({ path: 'test-output/e-finale.png' });
  await page.click('#era-skip');
  await frames(page, 10);
  s = await state(page);
  check('completion panel shows gold, coins and artefacts', s.modal === 'complete' && /Golden Condor/.test(await page.textContent('#complete-stats')));
  await page.screenshot({ path: 'test-output/e-complete.png' });
  await page.click('#complete-close');
  await frames(page, 40);
  s = await state(page);
  check('free exploration after completion', s.modal === 'none' && s.objective === 'complete');
  await G(page, () => window.__ltwe.adventure.toggleJournal());
  await frames(page, 4);
  const jt = await page.textContent('#journal-body');
  check('journal shows adventure complete, 4/4 puzzles and artefacts', /Adventure complete/.test(jt) && /4 \/ 4 puzzles/.test(jt) && /Golden Condor/.test(jt));
  await page.screenshot({ path: 'test-output/e-journal.png' });
  await G(page, () => window.__ltwe.adventure.toggleJournal());
  // persistence: reload and continue
  await G(page, () => window.__ltwe.adventure.persist());
  const before = await state(page);
  await page.reload();
  await page.waitForSelector('#start-btn:not([hidden])', { timeout: 180000 });
  await page.click('#start-btn');
  await frames(page, 10);
  s = await state(page);
  check('reload keeps all puzzles, artefacts and coins', s.puzzles.length === 4 && s.artefacts.length === 4 && s.coins.length === before.coins.length && s.flags.complete,
    `coins ${s.coins.length}/${before.coins.length}`);
  check('collected coins do not respawn after reload', s.coinsVisible === s.coinsTotal - s.coins.length);
  await ctx.close();
}

if (want('saves')) {
  console.log('\n== Milestone D save compatibility ==');
  const dsave = {
    v: 1, pos: { x: 14, y: 0.02, z: -45, heading: 0 }, checkpoint: 'chamber',
    coins: Array.from({ length: 15 }, (_, i) => `mp-coin-${String(i + 1).padStart(2, '0')}`), gold: 200,
    puzzles: ['mp-turning-stones'], discovered: ['The Carved Doorway', 'The Hidden Chamber'],
    flags: { transformed: true, introDialogue: true, treasure: true }, objective: 'explore', savedAt: 1,
  };
  const { ctx, page } = await open({ save: dsave });
  await frames(page, 10);
  let s = await state(page);
  check('D save continues towards puzzle 2', s.objective === 'p2go' && s.artefacts.includes('golden-llama'), s.objective);
  check('D save keeps its 15 coins and 200 gold', s.coins.length === 15 && s.gold === 200);
  check('Killa waits at the Sacred Plaza for a D save', s.station === 2);
  check('trail 2 visible for a D save', s.coinsVisible >= s.coinGroups.p2);
  await ctx.close();
  // mid-milestone-E save: puzzle 2 solved but moon not taken
  const e2 = { ...dsave, puzzles: ['mp-turning-stones', 'mp-three-windows'], artefacts: ['golden-llama'], clues: ['clue-star'], objective: 'p2', heard: ['p2'], niches: ['', '', ''], pos: null, checkpoint: 'windows' };
  const b = await open({ save: e2 });
  await frames(b.page, 10);
  s = await state(b.page);
  check('E save resumes at the windows checkpoint with the moon waiting', s.quests.moon && Math.hypot((await G(b.page, () => window.__ltwe.player.pos.x)) + 29.5, 0) < 1.5);
  await b.ctx.close();
}

if (want('niches')) {
  console.log('\n== Condor niches regression (touch) ==');
  const nsave = {
    v: 1, pos: { x: 27.8, y: -2, z: -18, heading: -Math.PI / 2 }, checkpoint: 'condor', coins: [], gold: 300,
    puzzles: ['mp-turning-stones', 'mp-three-windows', 'mp-intihuatana'], discovered: [],
    flags: { transformed: true, introDialogue: true, treasure: true }, objective: 'p4', heard: ['p2', 'p3', 'p4'],
    artefacts: ['golden-llama', 'silver-moon', 'golden-sun'], clues: ['clue-star', 'clue-sun', 'clue-moon'], niches: ['', '', ''], savedAt: 1,
  };
  let { ctx, page } = await open({ touch: true, save: nsave });
  const tapRow = async (row, which) => { await page.tap(`#pz-wheels .wheel-row:nth-child(${row + 1}) .wheel-btn:nth-of-type(${which + 1})`); await frames(page, 2); };
  const openNiches = async () => {
    await G(page, () => { const g = window.__ltwe; g.teleport(27.8, -18, -Math.PI / 2); });
    await frames(page, 6);
    await page.tap('#btn-action');
    await frames(page, 30);
  };
  const Q = async () => (await state(page)).quests;
  const N = async () => (await state(page)).niches;
  await openNiches();
  check('niche panel opens from the touch action button', (await Q()).active === 'niches');
  // owner's scenario: one treasure placed, then cycling another niche must not take it
  for (let i = 0; i < 3; i++) await tapRow(0, 1); // south: llama -> moon -> sun
  await frames(page, 20);
  let q = await Q();
  check('one treasure placed and visible', JSON.stringify(q.nicheVisible) === JSON.stringify([['golden-sun'], [], []]), JSON.stringify(q.nicheVisible));
  await page.screenshot({ path: 'test-output/f-niches-1.png' });
  for (let i = 0; i < 2; i++) await tapRow(1, 1); // middle: llama -> moon (sun is skipped: it is in the south niche)
  await frames(page, 20);
  q = await Q();
  check('placing a second treasure keeps the first one visible', JSON.stringify(q.nicheVisible) === JSON.stringify([['golden-sun'], ['silver-moon'], []]), JSON.stringify(q.nicheVisible));
  await page.screenshot({ path: 'test-output/f-niches-2.png' });
  await tapRow(2, 1); // north: only the llama is left
  await frames(page, 20);
  q = await Q();
  let st = await state(page);
  check('all three treasures shown at once (wrong order: no opening)', JSON.stringify(q.nicheVisible) === JSON.stringify([['golden-sun'], ['silver-moon'], ['golden-llama']]) && !st.puzzles.includes('mp-condor'), JSON.stringify(q.nicheVisible));
  check('wrong order gives clear feedback', /Nothing happens/.test(await page.textContent('#pz-status')));
  await page.screenshot({ path: 'test-output/f-niches-3.png' });
  // rapid taps on one niche never duplicate or remove other treasures
  for (let i = 0; i < 9; i++) await page.tap('#pz-wheels .wheel-row:nth-child(3) .wheel-btn:nth-of-type(2)');
  await frames(page, 10);
  let n = await N();
  const others = n.filter((x, i) => i !== 2);
  check('rapid taps: no duplicates, other niches untouched', others.join() === 'golden-sun,silver-moon' && new Set(n.filter(Boolean)).size === n.filter(Boolean).length, JSON.stringify(n));
  // re-arrange into a partial state: south = sun, middle = empty, north = empty... then reload
  await tapRow(1, 0); // middle back to... (prev) llama/empty cycle
  while ((await N())[1] !== '') await tapRow(1, 1);
  while ((await N())[2] !== '') await tapRow(2, 1);
  while ((await N())[0] !== 'golden-sun') await tapRow(0, 1);
  await tapRow(2, 1); // north gets the first free treasure (llama)
  n = await N();
  check('partial placement state', n[0] === 'golden-sun' && n[1] === '' && n[2] !== '', JSON.stringify(n));
  const partial = [...n];
  // save & reload (Continue) partway through
  await page.waitForTimeout(300);
  await page.reload();
  await page.waitForSelector('#start-btn:not([hidden])', { timeout: 180000 });
  await page.tap('#start-btn');
  await page.waitForTimeout(800);
  await frames(page, 10);
  check('reload restores the placed treasures', JSON.stringify(await N()) === JSON.stringify(partial), JSON.stringify(await N()));
  await openNiches();
  await frames(page, 20);
  q = await Q();
  check('restored treasures are visible after reload', JSON.stringify(q.nicheVisible) === JSON.stringify(partial.map((x) => (x ? [x] : []))), JSON.stringify(q.nicheVisible));
  await page.screenshot({ path: 'test-output/f-niches-reloaded.png' });
  // complete in a different order: north (moon) first, then middle (llama)
  while ((await N())[2] !== 'silver-moon') await tapRow(2, 1);
  check('sun still visible after moving the north treasure', (await Q()).nicheVisible[0][0] === 'golden-sun');
  while ((await N())[1] !== 'golden-llama' && !(await state(page)).puzzles.includes('mp-condor')) await tapRow(1, 1);
  await frames(page, 20);
  st = await state(page);
  check('correct order opens the condor', st.puzzles.includes('mp-condor') && st.objective === 'p4in', JSON.stringify(st.niches));
  check('all three treasures remain visible after solving', JSON.stringify(st.quests.nicheVisible) === JSON.stringify([['golden-sun'], ['golden-llama'], ['silver-moon']]), JSON.stringify(st.quests.nicheVisible));
  await frames(page, 220);
  check('lid slid away', (await Q()).lidOpen);
  const down = await G(page, (pts) => { const g = window.__ltwe; g.teleport(pts[0][0], pts[0][1]); return g.travel(pts.slice(1), false, 120); }, ROUTES.p4in);
  check('down into the chamber', down.arrived);
  await G(page, () => window.__ltwe.travel([[33.75, -7.6]], false, 20));
  await frames(page, 3);
  await page.tap('#btn-action');
  await frames(page, 4);
  st = await state(page);
  check('golden condor collected by touch -> finale', st.artefacts.includes('golden-condor') && st.flags.complete && st.modal === 'cinematic', st.modal);
  await page.tap('#era-skip');
  await frames(page, 10);
  check('completion panel', (await state(page)).modal === 'complete');
  await page.tap('#complete-close');
  await frames(page, 20);
  const before = await G(page, () => ({ x: window.__ltwe.player.pos.x, z: window.__ltwe.player.pos.z }));
  const walk = await G(page, (p) => window.__ltwe.travel([[p.x, p.z - 3]], false, 10), before);
  check('free exploration afterwards', (await state(page)).modal === 'none' && walk.arrived);
  // completed state survives a reload
  await page.reload();
  await page.waitForSelector('#start-btn:not([hidden])', { timeout: 180000 });
  await page.tap('#start-btn');
  await page.waitForTimeout(800);
  await frames(page, 10);
  st = await state(page);
  check('reload after completion: complete, 4 artefacts, niches kept', st.flags.complete && st.artefacts.length === 4 && st.niches.join() === 'golden-sun,golden-llama,silver-moon' && st.quests.lidOpen && !st.quests.condor);
  await ctx.close();
}

if (want('f')) {
  console.log('\n== Milestone F: rendering, condors, graphics mode, audio ==');
  const fsave = { v: 1, pos: { x: -2, y: 0.6, z: 16, heading: Math.PI }, checkpoint: 'chamber', coins: [], gold: 0, puzzles: ['mp-turning-stones'], discovered: [], flags: { transformed: true, introDialogue: true, treasure: true }, objective: 'p2go', artefacts: ['golden-llama'], heard: ['p2'], savedAt: 1 };
  const { ctx, page } = await open({ save: fsave });
  await frames(page, 30);
  const r = await G(page, () => {
    const g = window.__ltwe;
    const sc = g.camera.cam.getScene();
    const texNames = sc.textures.map((t) => t.name || t.url || '');
    const roofs = sc.getMeshByName('eraRoofs');
    const act = sc.getActiveMeshes();
    let tris = 0;
    for (let i = 0; i < act.length; i++) { const m = act.data[i]; tris += ((m.getTotalIndices?.() ?? 0) / 3) * (m.thinInstanceCount || 1); }
    return {
      masonry: texNames.some((n) => /masonry_fine_diff/.test(n)) && texNames.some((n) => /masonry_rough_nor/.test(n)),
      oldWall: texNames.some((n) => /wall_(rough|fine)/.test(n)),
      roofs: roofs ? { enabled: roofs.isEnabled(), verts: roofs.getTotalVertices(), y: roofs.position.y } : null,
      tris: Math.round(tris),
    };
  });
  check('generated Inca masonry textures in use (old photo walls gone)', r.masonry && !r.oldWall);
  check('thatch roof shells present in the living city', r.roofs && r.roofs.enabled && r.roofs.verts > 5000 && Math.abs(r.roofs.y) < 1e-6, JSON.stringify(r.roofs));
  check('triangle budget: plaza view under 900k (was ~1.49M in Milestone E)', r.tris < 900000, `${r.tris}`);
  // condors: move, bank in turns, flap occasionally
  const c0 = (await state(page)).condors;
  await frames(page, 400);
  const c1 = (await state(page)).condors;
  check('condors fly (all moved) and bank', c1.every((c, i) => Math.hypot(c.x - c0[i].x, c.z - c0[i].z) > 3) && c1.some((c) => Math.abs(c.bank) > 0.02), JSON.stringify(c1.map((c) => [c.mode, +c.bank.toFixed(2)])));
  check('condors stay in a plausible altitude band', c1.every((c) => c.y > 20 && c.y < 260), JSON.stringify(c1.map((c) => Math.round(c.y))));
  // graphics mode toggle and persistence
  await G(page, () => document.getElementById('btn-settings').click());
  await frames(page, 3);
  await G(page, () => document.getElementById('set-gfx').click());
  await frames(page, 5);
  const gm = await G(page, () => ({ txt: document.getElementById('set-gfx').textContent, pref: JSON.parse(localStorage.getItem('ltwe.prefs.v1')).gfx, grass: window.__ltwe.camera.cam.getScene().getMeshByName('grassTufts')?.isVisible }));
  check('Graphics: Performance mode applies and is saved', gm.txt === 'Performance' && gm.pref === 'performance' && gm.grass === false, JSON.stringify(gm));
  await G(page, () => document.getElementById('set-gfx').click());
  await frames(page, 5);
  check('Graphics: back to Quality', (await G(page, () => document.getElementById('set-gfx').textContent)) === 'Quality');
  await G(page, () => document.getElementById('settings-close').click());
  // richer ambience: run every new natural sound once with audio running
  const au = await G(page, () => {
    const a = window.__ltwe.adventure.d.audio;
    a.start();
    const out = [];
    for (const f of ['sparrowSong', 'tinamou', 'swallows', 'crickets', 'raptor', 'chirp', 'murmur']) { try { a[f](); out.push(f); } catch (e) { out.push(f + ':' + e.message); } }
    a.setListener(0, 0, 0, 0, 0.6, false);
    a.animalCall(2, 1, 2, true);
    a.footstep(5, true); a.footstep(2, false);
    return out;
  });
  check('natural ambience calls play without errors', au.every((x) => !x.includes(':')), au.join(','));
  // regenerated pronunciation clips are referenced by the manifest
  const man = await G(page, async () => (await fetch(window.location.pathname + 'voice/9f1ea168.mp3')).ok);
  check('regenerated "Machu Picchu" clip served', man);
  await ctx.close();
}

if (want('voice')) {
  console.log('\n== Killa voice clips ==');
  const { ctx, page } = await open();
  const r = await G(page, async () => {
    const v = window.__ltwe.adventure.voice;
    const line = 'Allillanchu! Hello, traveller, and welcome to Machu Picchu. My name is Killa.';
    v.unlock();
    let ended = false;
    v.speak({ text: line }, () => { ended = true; });
    const mode = v.lastMode;
    const src = v.el && v.el.src;
    const res = src ? await fetch(src) : null;
    const t0 = performance.now();
    while (!ended && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 200));
    v.stop();
    v.speak({ text: 'A line that has no recorded clip.' }, () => {});
    const fallback = v.lastMode;
    v.stop();
    return { mode, ok: res && res.ok, type: res && res.headers.get('content-type'), ended, recorded: v.recorded, fallback, hasSynth: !!window.speechSynthesis };
  });
  check('recorded clips bundled and used for known lines', r.recorded && r.mode === 'clip' && r.ok, JSON.stringify(r));
  check('clip plays to the end (dialogue advances)', r.ended);
  check('unknown lines fall back to speech synthesis', r.fallback === 'synth' || !r.hasSynth, `${r.fallback} (speechSynthesis ${r.hasSynth ? 'present' : 'absent'})`);
  await ctx.close();
}

if (want('life')) {
  console.log('\n== Wildlife and inhabitants ==');
  const lsave = {
    v: 1, pos: { x: -4, y: 0.6, z: 14, heading: 0 }, checkpoint: 'chamber', coins: [], gold: 0,
    puzzles: ['mp-turning-stones'], discovered: [], flags: { transformed: true, introDialogue: true, treasure: true },
    objective: 'p2go', artefacts: ['golden-llama'], heard: ['p2'], savedAt: 1,
  };
  const { ctx, page } = await open({ save: lsave });
  await frames(page, 20);
  let s = await state(page);
  const llamas = s.animals.filter((a) => a.llama).length;
  check('6-10 llamas and alpacas, both kinds', s.animals.length >= 6 && s.animals.length <= 10 && llamas > 0 && llamas < s.animals.length, `${llamas} llamas, ${s.animals.length - llamas} alpacas`);
  check('condors in the sky', s.condors.length >= 3 && s.condors.every((c) => c.y > 20), `${s.condors.length}`);
  check('20+ inhabitants with farmers, carriers, sitters', s.people.length >= 20 && ['farm', 'carry', 'sit', 'walk', 'chat', 'mason'].every((r) => s.people.some((p) => p.role === r)), `${s.people.length}`);
  const start = s.animals.map((a) => [a.x, a.z, a.y]);
  await frames(page, 900);
  s = await state(page);
  const moved = s.animals.filter((a, i) => Math.hypot(a.x - start[i][0], a.z - start[i][1]) > 0.5).length;
  check('animals wander (grazing / walking / resting)', moved >= 1 && new Set(s.animals.map((a) => a.state)).size >= 2, `${moved} moved, states ${[...new Set(s.animals.map((a) => a.state))]}`);
  check('animals stay on their ground level', s.animals.every((a, i) => Math.abs(a.y - start[i][2]) < 0.4));
  // explorer walks up to a plaza animal: it looks / steps away
  const near = s.animals.find((a) => Math.abs(a.x) < 15 && a.z > 18 && a.z < 44);
  if (near) {
    await tele(page, near.x - 3.5, near.z, Math.PI / 2);
    await frames(page, 20);
    await page.screenshot({ path: 'test-output/e-llamas.png' });
    await G(page, (p) => window.__ltwe.travel([[p.x - 1, p.z]], false, 6), near);
    await frames(page, 120);
    s = await state(page);
    const after = s.animals.find((a) => Math.abs(a.x - near.x) < 6 && Math.abs(a.z - near.z) < 6);
    check('a llama/alpaca reacts to the explorer', after && (Math.hypot(after.x - near.x, after.z - near.z) > 0.8 || after.state === 'walk'), after && after.state);
  } else check('a plaza animal exists', false);
  // guardhouse herd and farmers on the terraces
  await tele(page, -6, -104, Math.PI);
  await frames(page, 40);
  await page.screenshot({ path: 'test-output/e-guardhouse-herd.png' });
  await tele(page, 2, -60, Math.PI);
  await G(page, () => { const c = window.__ltwe.camera.cam; c.beta = 1.15; c.radius = 14; });
  await frames(page, 40);
  await page.screenshot({ path: 'test-output/e-farmers.png' });
  await tele(page, -2, 16, Math.PI);
  await frames(page, 40);
  await page.screenshot({ path: 'test-output/e-inhabitants.png' });
  // look up at the condors
  const c0 = s.condors[0];
  await G(page, (c) => { const g = window.__ltwe; g.teleport(c.x + 30, c.z + 30); const cam = g.camera.cam; cam.beta = 2.2; cam.radius = 6; }, c0);
  await frames(page, 8);
  await page.screenshot({ path: 'test-output/e-condors.png' });
  await ctx.close();
}

// ---------------------------------------------------------------------------------------------
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} / ${results.length} passed${errors.length ? `, ${errors.length} page errors` : ''}`);
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
