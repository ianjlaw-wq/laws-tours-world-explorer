// Generates original, seamlessly tiling Inca masonry textures (albedo + OpenGL normal map) in
// headless Chromium's canvas: no third-party imagery, so no licence questions.
//   masonry_fine_*   ceremonial ashlar: tight joints, pillowed blocks in courses that get lower
//                    towards the top (as in the Temple of the Sun / Three Windows), 3 m x 3 m tile.
//   masonry_rough_*  ordinary buildings: irregular field stones of varied size set in clay
//                    mortar (pirka masonry), 3 m x 3 m tile.
// Usage: node scripts/generate-masonry.mjs   (writes public/textures/masonry_*.webp)
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const dir = join(homedir(), '.cache/ms-playwright');
  for (const d of readdirSync(dir).filter((d) => d.startsWith('chromium-')).sort().reverse()) {
    const p = join(dir, d, 'chrome-linux64/chrome');
    if (existsSync(p)) return p;
  }
  throw new Error('No Chromium found');
}
const browser = await chromium.launch({ executablePath: findChrome() });
const page = await browser.newPage();

const result = await page.evaluate(() => {
  const S = 1024; // pixels per tile
  const M = 3; // metres per tile
  const px = S / M;
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // tileable value noise
  function makeNoise(cells) {
    const g = Array.from({ length: cells * cells }, rnd);
    return (x, y) => {
      const fx = (x / S) * cells, fy = (y / S) * cells;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (a, b) => g[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)];
      const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
      const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
      return a + (b - a) * sy;
    };
  }
  const n1 = makeNoise(8), n2 = makeNoise(32), n3 = makeNoise(128), n4 = makeNoise(4);
  const fbm = (x, y) => n1(x, y) * 0.5 + n2(x, y) * 0.3 + n3(x, y) * 0.2;

  function encode(height, albedo, strength) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d');
    const ia = ctx.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      ia.data[i * 4] = albedo[i * 3]; ia.data[i * 4 + 1] = albedo[i * 3 + 1]; ia.data[i * 4 + 2] = albedo[i * 3 + 2]; ia.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(ia, 0, 0);
    const diff = c.toDataURL('image/webp', 0.86);
    const nm = ctx.createImageData(S, S);
    const H = (x, y) => height[((y + S) % S) * S + ((x + S) % S)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
      // OpenGL convention (green = up): image y grows downwards, so +dy (lower pixel higher) tilts the normal down
      let nx = -dx, ny = dy, nz = 1;
      const L = Math.hypot(nx, ny, nz);
      nx /= L; ny /= L; nz /= L;
      const i = (y * S + x) * 4;
      nm.data[i] = (nx * 0.5 + 0.5) * 255; nm.data[i + 1] = (ny * 0.5 + 0.5) * 255; nm.data[i + 2] = (nz * 0.5 + 0.5) * 255; nm.data[i + 3] = 255;
    }
    ctx.putImageData(nm, 0, 0);
    return { diff, nor: c.toDataURL('image/webp', 0.9) };
  }

  // granite colour for a stone: pale grey with warm/cool and brightness variation, plus grain
  const n5 = makeNoise(256);
  function granite(base, x, y, out, i, shade) {
    // fine crystalline grain (soft), weathering stains (large scale) and lichen patches
    const grain = 0.93 + n5(x, y) * 0.1 + (n3(x, y) - 0.5) * 0.08;
    const stain = 0.84 + n1(x * 1.7, y * 0.6) * 0.26; // darker streaks run downwards
    const f = grain * stain * (0.9 + fbm(x, y) * 0.16) * shade;
    let r = base[0] * f, g = base[1] * f, b = base[2] * f;
    const lich = n2(x * 1.3 + 400, y * 1.3) * 0.7 + n3(x, y + 200) * 0.3;
    if (lich > 0.66) { const k = Math.min(1, (lich - 0.66) * 6) * 0.45; r += (196 - r) * k; g += (190 - g) * k; b += (160 - b) * k; } // pale lichen
    else if (lich < 0.24) { const k = Math.min(1, (0.24 - lich) * 6) * 0.3; r *= 1 - k * 0.45; g *= 1 - k * 0.4; b *= 1 - k * 0.5; } // dark crust
    out[i * 3] = Math.min(255, r); out[i * 3 + 1] = Math.min(255, g); out[i * 3 + 2] = Math.min(255, b);
  }
  const stoneTone = () => {
    const v = 138 + rnd() * 46;
    const warm = (rnd() - 0.4) * 10;
    return [v + warm, v + warm * 0.5, v - warm * 0.4 - 6];
  };

  // ------------------------------------------------------------------ fine ashlar
  function fine() {
    const height = new Float32Array(S * S);
    const albedo = new Uint8ClampedArray(S * S * 3);
    // course heights shrink slightly upwards (texture v = 0 at the top of the image = top of wall)
    const courses = [];
    let total = 0;
    while (total < M) { const h = 0.3 + rnd() * 0.16; courses.push(h); total += h; }
    const k = M / total;
    let y0 = 0;
    const rows = courses.map((h) => {
      const hh = h * k;
      const blocks = [];
      let t = 0;
      while (t < M) { const w = 0.5 + rnd() * 0.75; blocks.push(w); t += w; }
      const kw = M / t;
      const off = rnd() * M;
      let x0 = off;
      const r = { y0, y1: y0 + hh, blocks: blocks.map((w) => { const b = { x0, x1: x0 + w * kw, tone: stoneTone(), bulge: 0.7 + rnd() * 0.5, tilt: (rnd() - 0.5) * 0.06 }; x0 += w * kw; return b; }) };
      y0 += hh;
      return r;
    });
    for (let y = 0; y < S; y++) {
      const ym = (y / S) * M;
      const row = rows.find((r) => ym >= r.y0 && ym < r.y1) ?? rows[rows.length - 1];
      for (let x = 0; x < S; x++) {
        const xm = (x / S) * M;
        let blk = row.blocks[0], dx = 0;
        for (const b of row.blocks) {
          // wrap the block span into the tile
          let u = xm;
          while (u < b.x0) u += M;
          if (u < b.x1) { blk = b; dx = Math.min(u - b.x0, b.x1 - u); break; }
        }
        // slightly wavy joints (fitted stones are not perfect rectangles)
        const wob = (n2(x, y) - 0.5) * 0.008;
        const dy = Math.min(ym - row.y0, row.y1 - ym) + wob;
        const d = Math.max(0, Math.min(dx + wob, dy));
        const joint = d < 0.0045;
        const pillow = Math.pow(Math.min(1, d / (0.07 * blk.bulge)), 0.55);
        const h = joint ? 0 : pillow * 0.9 + fbm(x * 3, y * 3) * 0.1;
        const i = y * S + x;
        height[i] = h;
        const shade = joint ? 0.3 : 0.62 + 0.38 * pillow;
        granite(blk.tone, x, y, albedo, i, shade);
      }
    }
    return encode(height, albedo, 2.2);
  }

  // ------------------------------------------------------------------ rough field stone in mortar
  function rough() {
    const height = new Float32Array(S * S);
    const albedo = new Uint8ClampedArray(S * S * 3);
    // stones: jittered points with individual sizes (weighted Voronoi), courses roughly horizontal
    const pts = [];
    const chs = [];
    let tot = 0;
    while (tot < M) { const c = 0.16 + rnd() * 0.24; chs.push(c); tot += c + 0.02; }
    const kc = M / tot;
    let yy = 0;
    for (const c0 of chs) {
      const ch = c0 * kc;
      let xx = rnd() * 0.3;
      while (xx < M) {
        const w = ch * (0.9 + rnd() * 1.1);
        const a = (rnd() - 0.5) * 0.8;
        pts.push({ x: (xx + w / 2) % M, y: (yy + ch / 2 + (rnd() - 0.5) * 0.08) % M, s: Math.min(1.8, w / ch), r: ch / 2, tone: stoneTone(), bump: 0.6 + rnd() * 0.5, ca: Math.cos(a), sa: Math.sin(a) });
        xx += w + 0.02;
      }
      yy += (ch + 0.02 * kc);
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const xm = (x / S) * M, ym = (y / S) * M;
      let f1 = 1e9, f2 = 1e9, best = pts[0];
      for (const p of pts) {
        let ddx = Math.abs(xm - p.x); if (ddx > M / 2) ddx = M - ddx;
        let ddy = Math.abs(ym - p.y); if (ddy > M / 2) ddy = M - ddy;
        // angular, slightly rotated stones: blend of round and square distance
        const sx = xm - p.x > M / 2 ? -1 : xm - p.x < -M / 2 ? 1 : 1;
        const qx = (ddx * p.ca - ddy * p.sa * sx) / p.s, qy = ddx * p.sa * sx + ddy * p.ca;
        const d = (Math.hypot(qx, qy) * 0.45 + Math.max(Math.abs(qx), Math.abs(qy)) * 0.55) / p.r;
        if (d < f1) { f2 = f1; f1 = d; best = p; } else if (d < f2) f2 = d;
      }
      const edge = (f2 - f1) * best.r; // metres to the boundary (approx.)
      const wob = (n2(x, y) - 0.5) * 0.025;
      const e = edge + wob;
      const mortar = e < 0.022;
      const i = y * S + x;
      if (mortar) {
        // recessed clay mortar with grit
        const m = fbm(x * 2, y * 2);
        height[i] = 0.05 * m;
        const v = 78 + m * 34;
        albedo[i * 3] = v * 1.06; albedo[i * 3 + 1] = v * 0.95; albedo[i * 3 + 2] = v * 0.82;
      } else {
        const t = Math.min(1, (e - 0.022) / (0.05 * best.bump));
        const dome = Math.sqrt(t) * (1 - f1 * 0.25);
        height[i] = 0.25 + dome * 0.6 + n3(x * 1.5, y * 1.5) * 0.12 + n2(x, y) * 0.08;
        granite(best.tone, x, y, albedo, i, 0.66 + 0.34 * Math.sqrt(t));
      }
    }
    return encode(height, albedo, 2.6);
  }
  void n4;
  return { fine: fine(), rough: rough() };
});

for (const [kind, { diff, nor }] of Object.entries(result)) {
  for (const [map, url] of [['diff', diff], ['nor', nor]]) {
    const file = `public/textures/masonry_${kind}_${map}.webp`;
    writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log(file);
  }
}
await browser.close();
