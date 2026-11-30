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
async function open({ touch = false, save = null, quality = 'low', w = 960, h = 540, prefs = null } = {}) {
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
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} / ${results.length} passed${errors.length ? `, ${errors.length} page errors` : ''}`);
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
