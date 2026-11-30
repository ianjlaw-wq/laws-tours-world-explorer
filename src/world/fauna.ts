// Domestic animals of the living city (llamas and alpacas) and Andean condors over the valley.
//
// No suitable freely licensed, redistributable animated llama/alpaca/condor models in a web
// format (glTF) and a matching realistic style were found (see docs/ASSETS.md), so the animals are
// procedural: jointed parts drawn with thin instances (one draw call per part type for the whole
// herd), animated in code. Llamas and alpacas pace (both legs on one side move together), as
// camelids do, with leg cadence matched to ground speed so they never slide.

import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { CollisionWorld } from './colliders';
import { PartBatch, RGB, bake, damp, joint, rand, rigMaterial, rootMatrix, vcolour, wrapA } from './rig';

// ---------------------------------------------------------------------------------------------
// Llamas and alpacas
// ---------------------------------------------------------------------------------------------

interface Kind {
  scale: number;
  body: [number, number, number]; bodyY: number;
  hipY: number; legX: number; legZf: number; legZh: number; uL: number; lL: number; legW: number;
  neckY: number; neckZ: number; neckL: number; neckW: number;
  ear: [number, number]; topknot: number; tailY: number; tailZ: number; restDrop: number;
}
const LLAMA: Kind = {
  scale: 1, body: [0.58, 0.6, 1.25], bodyY: 1.02,
  hipY: 0.98, legX: 0.15, legZf: 0.38, legZh: 0.4, uL: 0.5, lL: 0.5, legW: 1.45,
  neckY: 1.12, neckZ: 0.48, neckL: 0.72, neckW: 1.3,
  ear: [1, 1.5], topknot: 0.4, tailY: 1.1, tailZ: 0.56, restDrop: 0.62,
};
const ALPACA: Kind = {
  scale: 1, body: [0.64, 0.64, 1.0], bodyY: 0.8,
  hipY: 0.74, legX: 0.16, legZf: 0.3, legZh: 0.32, uL: 0.38, lL: 0.38, legW: 1.75,
  neckY: 0.9, neckZ: 0.4, neckL: 0.52, neckW: 1.7,
  ear: [0.9, 0.8], topknot: 1.15, tailY: 0.86, tailZ: 0.46, restDrop: 0.46,
};

type AState = 'graze' | 'walk' | 'idle' | 'rest';
interface Animal {
  kind: Kind; llama: boolean;
  herd: Herd;
  x: number; y: number; z: number; heading: number; size: number;
  state: AState; timer: number; tx: number; tz: number; speed: number; flee: boolean;
  phase: number; neck: number; headYaw: number; chew: number; restK: number; seed: number;
  /** distant animals animate less often */
  skip: number;
}
interface Herd { x0: number; x1: number; z0: number; z1: number; y: number }

/** Grazing areas (artistic impression): guardhouse platform, plaza lawn, flank terraces. */
const HERDS: Array<{ x0: number; x1: number; z0: number; z1: number; animals: Array<'l' | 'a'> }> = [
  { x0: -21, x1: 6, z0: -122, z1: -108, animals: ['l', 'l', 'a'] },
  { x0: -14, x1: 14, z0: 19, z1: 43, animals: ['a', 'a', 'l'] },
  { x0: 50.6, x1: 52.7, z0: -22, z1: 34, animals: ['a', 'a'] },
  { x0: -52.7, x1: -50.6, z0: -6, z1: 40, animals: ['l'] },
];
/** keep clear of puzzle entrances, Killa's stations and the guardhouse */
const EXCLUDE: Array<[number, number, number]> = [
  [-12, -115, 6], [5, -116, 3], [14, -37, 5], [-27.2, 32, 5], [-32, 59, 5], [27.8, -18, 5], [34, -15, 4],
];

const FLEECE: RGB[] = [
  [0.95, 0.93, 0.88], [0.55, 0.38, 0.24], [0.3, 0.2, 0.14], [0.82, 0.68, 0.48], [0.18, 0.15, 0.13], [0.9, 0.85, 0.78], [0.66, 0.5, 0.34],
];
const FACE: RGB[] = [[0.32, 0.24, 0.18], [0.22, 0.17, 0.13], [0.85, 0.8, 0.74], [0.12, 0.1, 0.09]];

/** Lumpy sphere: fleece-like silhouette. */
function fleeceBlob(scene: Scene, name: string, seed: number, d: number, lump = 0.08) {
  const m = MeshBuilder.CreateSphere(name, { diameter: d, segments: 10 }, scene);
  const pos = m.getVerticesData('position')!;
  const r = rand(seed);
  const bumps = Array.from({ length: 14 }, () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, 0.5 + r()]);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const L = Math.hypot(x, y, z) || 1;
    let k = 0;
    for (const [bx, by, bz, a] of bumps) k += Math.max(0, (x * bx + y * by + z * bz) / L) ** 6 * a;
    const s = 1 + lump * k;
    pos[i] = x * s; pos[i + 1] = y * s; pos[i + 2] = z * s;
  }
  m.updateVerticesData('position', pos);
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, m.getIndices()!, normals);
  m.updateVerticesData('normal', normals);
  return m;
}

function blobShadow(scene: Scene, n: number): PartBatch {
  const t = new DynamicTexture('blobShadowTex', 64, scene, false);
  const c = t.getContext() as unknown as CanvasRenderingContext2D;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.5)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  t.hasAlpha = true;
  t.update();
  const m = new StandardMaterial('blobShadowMat', scene);
  m.diffuseTexture = t;
  m.opacityTexture = t;
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.disableLighting = true;
  m.zOffset = -2;
  const disc = MeshBuilder.CreateGround('blobShadow', { width: 1, height: 1 }, scene);
  return new PartBatch(disc, n, m);
}

export class Herds {
  private animals: Animal[] = [];
  private parts: Record<string, PartBatch> = {};
  private presence = 0;
  private frame = 0;
  private M = Array.from({ length: 12 }, () => Matrix.Identity());
  /** called when an animal hums (llama/alpaca vocalisation) */
  onCall: ((x: number, y: number, z: number, llama: boolean) => void) | null = null;
  /** number of animals (tests) */
  get count() { return this.animals.length; }

  constructor(scene: Scene, private world: CollisionWorld) {
    const r = rand(4242);
    for (const h of HERDS) {
      const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2;
      const herd: Herd = { x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1, y: world.groundAt(cx, cz, 60, 0).y };
      for (const k of h.animals) {
        let x = cx, z = cz;
        for (let t = 0; t < 30; t++) {
          const px = h.x0 + r() * (h.x1 - h.x0), pz = h.z0 + r() * (h.z1 - h.z0);
          if (this.valid(herd, px, pz)) { x = px; z = pz; break; }
        }
        const llama = k === 'l';
        this.animals.push({
          kind: llama ? LLAMA : ALPACA, llama, herd, x, y: herd.y, z, heading: r() * Math.PI * 2,
          size: (llama ? 0.92 : 0.9) + r() * 0.16,
          state: 'graze', timer: 2 + r() * 6, tx: x, tz: z, speed: 0, flee: false,
          phase: r() * 6, neck: 1.9, headYaw: 0, chew: r() * 5, restK: 0, seed: Math.floor(r() * 1e6), skip: 0,
        });
      }
    }
    const n = this.animals.length;
    const mat = rigMaterial(scene, 'animalMat', 0.03);
    const P = (name: string, mesh: Mesh, count = n) => (this.parts[name] = new PartBatch(mesh, count, mat));
    P('body', vcolour(fleeceBlob(scene, 'aBody', 7, 1, 0.1), [1, 1, 1], 0.35));
    P('neck', vcolour(bake(MeshBuilder.CreateCylinder('aNeck', { height: 1, diameterTop: 0.15, diameterBottom: 0.25, tessellation: 10 }, scene), 0, 0.5, 0), [1, 1, 1], 0.1));
    {
      const skull = bake(MeshBuilder.CreateSphere('aSkull', { diameter: 0.2, segments: 10 }, scene), 0, 0.02, 0.05, 0.8, 0.85, 1.2);
      const muzzle = bake(MeshBuilder.CreateSphere('aMuzzle', { diameter: 0.13, segments: 8 }, scene), 0, -0.02, 0.2, 0.8, 0.85, 1.1);
      const eyes = [-1, 1].map((sx) => vcolour(bake(MeshBuilder.CreateSphere('aEye', { diameter: 0.035, segments: 6 }, scene), sx * 0.075, 0.05, 0.1), [0.15, 0.15, 0.15]));
      vcolour(skull, [1, 1, 1]); vcolour(muzzle, [0.85, 0.85, 0.85]);
      P('head', Mesh.MergeMeshes([skull, muzzle, ...eyes], true)!);
    }
    P('ear', vcolour(bake(MeshBuilder.CreateCylinder('aEar', { height: 0.16, diameterTop: 0.01, diameterBottom: 0.06, tessellation: 6 }, scene), 0, 0.08, 0, 1, 1, 0.55), [1, 1, 1]), n * 2);
    P('legU', vcolour(bake(MeshBuilder.CreateCylinder('aLegU', { height: 1, diameterTop: 0.16, diameterBottom: 0.1, tessellation: 8 }, scene), 0, -0.5, 0), [1, 1, 1], 0.2), n * 4);
    {
      const shin = vcolour(bake(MeshBuilder.CreateCylinder('aLegL', { height: 1, diameterTop: 0.075, diameterBottom: 0.06, tessellation: 7 }, scene), 0, -0.5, 0), [1, 1, 1]);
      const hoof = vcolour(bake(MeshBuilder.CreateSphere('aHoof', { diameter: 0.09, segments: 5 }, scene), 0, -1, 0.025, 1, 0.5, 1.4), [0.45, 0.45, 0.45]);
      P('legL', Mesh.MergeMeshes([shin, hoof], true)!, n * 4);
    }
    P('tail', vcolour(fleeceBlob(scene, 'aTail', 3, 0.22, 0.15), [1, 1, 1]));
    P('top', vcolour(fleeceBlob(scene, 'aTop', 5, 0.22, 0.2), [1, 1, 1]));
    this.parts.shadow = blobShadow(scene, n);
    // colours: fleece parts tinted by fleece colour, face and lower legs by face colour
    this.animals.forEach((a, i) => {
      const f = FLEECE[(a.seed >> 3) % FLEECE.length];
      const face: RGB = a.llama ? FACE[(a.seed >> 5) % FACE.length] : [f[0] * 0.85, f[1] * 0.85, f[2] * 0.85];
      for (const k of ['body', 'neck', 'tail', 'top']) this.parts[k].setColour(i, f);
      this.parts.head.setColour(i, face);
      for (let e = 0; e < 2; e++) this.parts.ear.setColour(i * 2 + e, face);
      for (let l = 0; l < 4; l++) {
        this.parts.legU.setColour(i * 4 + l, f);
        this.parts.legL.setColour(i * 4 + l, a.llama ? face : f);
      }
    });
    for (const k in this.parts) this.parts[k].coloursDone();
    this.setPresence(0);
  }

  private valid(h: Herd, x: number, z: number) {
    if (x < h.x0 || x > h.x1 || z < h.z0 || z > h.z1) return false;
    for (const [ex, ez, er] of EXCLUDE) if (Math.hypot(x - ex, z - ez) < er) return false;
    const g = this.world.groundAt(x, z, h.y + 0.4, 0).y;
    if (Math.abs(g - h.y) > 0.25) return false;
    return !this.world.solidAt(x, h.y + 0.9, z, 0.45);
  }

  /** Straight path check (every metre). */
  private clearPath(a: Animal, x: number, z: number) {
    const d = Math.hypot(x - a.x, z - a.z);
    for (let s = 1; s < d; s += 1) {
      if (!this.valid(a.herd, a.x + ((x - a.x) * s) / d, a.z + ((z - a.z) * s) / d)) return false;
    }
    return this.valid(a.herd, x, z);
  }

  setPresence(k: number) {
    this.presence = k;
    for (const key in this.parts) this.parts[key].mesh.setEnabled(k > 0.001);
  }

  private choose(a: Animal, r: () => number, px: number, pz: number) {
    const near = Math.hypot(px - a.x, pz - a.z) < 12;
    const p = r();
    if (p < 0.42) { a.state = 'graze'; a.timer = 5 + r() * 10; return; }
    if (p < 0.75) {
      for (let t = 0; t < 6; t++) {
        const ang = r() * Math.PI * 2, d = 3 + r() * 7;
        const x = a.x + Math.sin(ang) * d, z = a.z + Math.cos(ang) * d;
        if (this.clearPath(a, x, z)) { a.state = 'walk'; a.tx = x; a.tz = z; a.flee = false; a.timer = 30; return; }
      }
    }
    if (p > 0.9 && !near) { a.state = 'rest'; a.timer = 15 + r() * 20; return; }
    a.state = 'idle';
    a.timer = 3 + r() * 5;
  }

  update(dt: number, time: number, px: number, py: number, pz: number, camX: number, camZ: number) {
    if (this.presence <= 0.001) return;
    this.frame++;
    const M = this.M;
    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      const dCam = Math.hypot(camX - a.x, camZ - a.z);
      // level of detail: far animals update every 4th frame (time step scaled), very far are hidden
      if (dCam > 220) { this.hideAnimal(i); continue; }
      const every = dCam > 70 ? 4 : 1;
      if ((this.frame + i) % every !== 0) continue;
      const step = dt * every;
      this.think(a, i, step, px, py, pz);
      this.pose(a, i, step, time, M);
    }
    for (const k in this.parts) this.parts[k].flush();
  }

  private rng = rand(99);
  private think(a: Animal, _i: number, dt: number, px: number, py: number, pz: number) {
    const dp = Math.hypot(px - a.x, pz - a.z);
    const sameLevel = Math.abs(py - a.y) < 2;
    a.timer -= dt;
    // shy: step away from an explorer who comes very close
    if (sameLevel && dp < 2.6 && !(a.state === 'walk' && a.flee)) {
      if (a.state === 'rest') { a.state = 'idle'; a.timer = 1.2; }
      else {
        const ax = a.x - px, az = a.z - pz;
        const L = Math.hypot(ax, az) || 1;
        for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
          const ang = Math.atan2(ax / L, az / L) + turn;
          const x = a.x + Math.sin(ang) * 4.5, z = a.z + Math.cos(ang) * 4.5;
          if (this.clearPath(a, x, z)) {
            a.state = 'walk'; a.tx = x; a.tz = z; a.flee = true; a.timer = 10;
            if (this.rng() < 0.5) this.onCall?.(a.x, a.y + 1.2, a.z, a.llama);
            break;
          }
        }
      }
    }
    if (a.state === 'walk') {
      const dx = a.tx - a.x, dz = a.tz - a.z;
      const d = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      a.heading += wrapA(want - a.heading) * Math.min(1, dt * 3);
      const facing = Math.cos(wrapA(want - a.heading));
      const target = d < 0.3 ? 0 : (a.flee ? 1.5 : 0.85) * Math.max(0, facing);
      a.speed = damp(a.speed, target, 3, dt);
      const nx = a.x + Math.sin(a.heading) * a.speed * dt;
      const nz = a.z + Math.cos(a.heading) * a.speed * dt;
      if (this.valid(a.herd, nx, nz)) { a.x = nx; a.z = nz; } else a.timer = 0;
      if (d < 0.3 || a.timer <= 0) { a.speed = 0; this.choose(a, this.rng, px, pz); }
    } else {
      a.speed = damp(a.speed, 0, 4, dt);
      if (a.timer <= 0) {
        this.choose(a, this.rng, px, pz);
        if (this.rng() < 0.08) this.onCall?.(a.x, a.y + 1.2, a.z, a.llama);
      }
    }
    // curious: look at a nearby explorer
    const look = sameLevel && dp < 7 && a.state !== 'rest';
    const rel = wrapA(Math.atan2(px - a.x, pz - a.z) - a.heading);
    const wantYaw = look ? Math.max(-1.1, Math.min(1.1, rel)) : a.state === 'idle' ? Math.sin(a.seed + a.timer * 0.7) * 0.6 : 0;
    a.headYaw = damp(a.headYaw, wantYaw, 3, dt);
    const wantNeck = a.state === 'graze' && !look ? 2.05 : a.state === 'rest' ? 0.35 : 0.2;
    a.neck = damp(a.neck, wantNeck, 2.2, dt);
    a.restK = damp(a.restK, a.state === 'rest' ? 1 : 0, 1.6, dt);
    a.chew += dt;
    a.y = damp(a.y, a.herd.y, 6, dt);
  }

  private hideAnimal(i: number) {
    const p = this.parts;
    for (const k of ['body', 'neck', 'head', 'tail', 'top', 'shadow']) p[k].hide(i);
    for (let e = 0; e < 2; e++) p.ear.hide(i * 2 + e);
    for (let l = 0; l < 4; l++) { p.legU.hide(i * 4 + l); p.legL.hide(i * 4 + l); }
  }

  private pose(a: Animal, i: number, dt: number, time: number, M: Matrix[]) {
    const K = a.kind;
    const p = this.parts;
    const s = a.size * this.presenceScale();
    // pace gait: cadence follows ground speed (stride ~1.1 m per cycle) so the feet do not slide
    a.phase += (a.speed / (1.1 * a.size)) * Math.PI * 2 * dt;
    const mv = Math.min(1, a.speed / 0.5);
    const sw = Math.sin(a.phase);
    const R = a.restK;
    const bob = Math.abs(Math.cos(a.phase)) * 0.025 * mv;
    const [root, body, neck, head, tmp] = M;
    rootMatrix(root, a.x, a.y + bob - R * K.restDrop * s, a.z, a.heading, s, 0, sw * 0.02 * mv);
    // body (fleece), slight sway when walking
    joint(body, root, 0, K.bodyY, 0, 0, sw * 0.03 * mv, 0);
    joint(tmp, body, 0, 0, 0, 0, 0, 0, K.body[0], K.body[1], K.body[2]);
    p.body.write(i, tmp);
    // legs: left pair in phase, right pair opposite; fold under the body when resting
    for (let l = 0; l < 4; l++) {
      const front = l < 2;
      const side = l % 2 === 0 ? -1 : 1;
      const ph = side < 0 ? sw : -sw;
      const swing = -0.38 * ph * mv;
      const lift = Math.max(0, side < 0 ? Math.cos(a.phase) : -Math.cos(a.phase)) * mv;
      const fold = front ? [1.25, -2.4] : [-1.15, 2.3];
      const uRx = swing * (1 - R) + fold[0] * R;
      const lRx = (front ? 0.55 : -0.45) * lift * (1 - R) + fold[1] * R;
      const hip = M[5];
      joint(hip, root, side * K.legX, K.hipY, front ? K.legZf : -K.legZh, uRx, 0, 0);
      joint(tmp, hip, 0, 0, 0, 0, 0, 0, K.legW, K.uL, K.legW);
      p.legU.write(i * 4 + l, tmp);
      const knee = M[6];
      joint(knee, hip, 0, -K.uL, 0, lRx, 0, 0);
      joint(tmp, knee, 0, 0, 0, 0, 0, 0, K.legW, K.lL, K.legW);
      p.legL.write(i * 4 + l, tmp);
    }
    // neck and head: grazing (down), alert (up), chewing; looks around / at the explorer
    const nb = Math.sin(a.phase * 2) * 0.04 * mv;
    joint(neck, body, 0, K.neckY - K.bodyY, K.neckZ, a.neck * 0.85 + nb - 0.1, a.headYaw * 0.55, 0);
    joint(tmp, neck, 0, 0, 0, 0, 0, 0, K.neckW, K.neckL, K.neckW);
    p.neck.write(i, tmp);
    const chew = a.state === 'graze' ? Math.sin(a.chew * 9) * 0.05 : 0;
    joint(head, neck, 0, K.neckL, 0.02, -a.neck * 0.55 + 0.25 + chew, a.headYaw * 0.45, 0);
    p.head.write(i, head);
    for (let e = 0; e < 2; e++) {
      const sx = e === 0 ? -1 : 1;
      const twitch = Math.max(0, Math.sin(time * 0.9 + a.seed + e * 2)) ** 20 * 0.4;
      joint(tmp, head, sx * 0.055, 0.08, -0.01, -0.15 + twitch, 0, sx * (a.llama ? 0.12 : 0.3), K.ear[0], K.ear[1], K.ear[0]);
      p.ear.write(i * 2 + e, tmp);
    }
    joint(tmp, head, 0, 0.1, 0.02, 0, 0, 0, K.topknot, K.topknot * 0.8, K.topknot);
    p.top.write(i, tmp);
    joint(tmp, body, 0, K.tailY - K.bodyY, -K.tailZ, 0.6 + Math.sin(time * 1.3 + a.seed) * 0.08, 0, 0, 1, 1.4, 1);
    p.tail.write(i, tmp);
    // contact shadow under the animal
    rootMatrix(tmp, a.x, a.y + 0.03, a.z, a.heading, 1);
    joint(M[7], tmp, 0, 0, 0, 0, 0, 0, 0.9 * s, 1, 1.7 * s);
    p.shadow.write(i, M[7]);
    void dt;
  }

  private presenceScale() {
    return Math.max(0.001, this.presence);
  }

  /** test hook */
  debug() {
    return this.animals.map((a) => ({ llama: a.llama, x: a.x, z: a.z, y: a.y, state: a.state, speed: a.speed }));
  }
}

// ---------------------------------------------------------------------------------------------
// Andean condors
// ---------------------------------------------------------------------------------------------

interface Bird {
  cx: number; cz: number; r: number; alt: number; ang: number; dir: number; speed: number;
  flap: number; flapTimer: number; drift: number; seed: number;
  x: number; y: number; z: number; heading: number; bank: number;
  /** close pass towards the explorer */
  pass: number;
}

/** Wing: broad, with "fingered" primaries; vertex colours: black with a pale band of secondaries. */
function wingMesh(scene: Scene): Mesh {
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], col: RGB) => {
    const base = P.length / 3;
    for (const v of [a, b, c, d]) { P.push(v[0], v[1], v[2]); C.push(col[0], col[1], col[2], 1); }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const black: RGB = [0.07, 0.07, 0.075];
  const pale: RGB = [0.72, 0.72, 0.7];
  // inner wing (x 0..1.05): leading half black, trailing half pale (white upper secondaries)
  quad([0, 0, 0.22], [1.05, 0.03, 0.2], [1.05, 0.03, -0.05], [0, 0, -0.05], black);
  quad([0, 0, -0.05], [1.05, 0.03, -0.05], [1.05, 0.03, -0.34], [0, 0, -0.38], pale);
  // hand (x 1.05..1.35)
  quad([1.05, 0.03, 0.2], [1.35, 0.06, 0.14], [1.35, 0.06, -0.3], [1.05, 0.03, -0.34], black);
  // six spread primaries
  for (let f = 0; f < 6; f++) {
    const z0 = 0.12 - f * 0.08;
    const spread = (f - 2.5) * 0.09;
    const len = 0.32 + (f < 3 ? f * 0.03 : (5 - f) * 0.03);
    const tipX = 1.35 + len, tipZ = z0 + spread * len - 0.02;
    quad([1.35, 0.06, z0], [tipX, 0.09 + f * 0.01, tipZ], [tipX, 0.09 + f * 0.01, tipZ - 0.035], [1.35, 0.06, z0 - 0.06], black);
  }
  const vd = new VertexData();
  vd.positions = P;
  vd.indices = I;
  vd.colors = C;
  const normals: number[] = [];
  VertexData.ComputeNormals(P, I, normals);
  vd.normals = normals;
  const m = new Mesh('condorWing', scene);
  vd.applyToMesh(m);
  return m;
}

export class Condors {
  private birds: Bird[] = [];
  private body: PartBatch;
  private wing: PartBatch;
  private M = [Matrix.Identity(), Matrix.Identity(), Matrix.Identity()];
  private passTimer = 25;
  private focus: Vector3 | null = null;
  private focusT = 0;
  get count() { return this.birds.length; }

  constructor(scene: Scene, n = 5) {
    const r = rand(1234);
    for (let i = 0; i < n; i++) {
      this.birds.push({
        cx: -40 + r() * 120, cz: -120 + r() * 200, r: 45 + r() * 70, alt: 45 + r() * 55, ang: r() * 6.28,
        dir: r() < 0.5 ? -1 : 1, speed: 11 + r() * 4, flap: 0, flapTimer: 8 + r() * 25, drift: r() * 100, seed: r() * 100,
        x: 0, y: 0, z: 0, heading: 0, bank: 0, pass: 0,
      });
    }
    const mat = rigMaterial(scene, 'condorMat', 0.05);
    mat.backFaceCulling = false;
    mat.twoSidedLighting = true;
    const torso = vcolour(bake(MeshBuilder.CreateSphere('cTorso', { diameter: 0.32, segments: 8 }, scene), 0, 0, 0, 1, 0.8, 3.2), [0.08, 0.08, 0.085]);
    const ruff = vcolour(bake(MeshBuilder.CreateTorus('cRuffW', { diameter: 0.18, thickness: 0.08, tessellation: 12 }, scene), 0, 0.02, 0.42, 1, 1, 1, Math.PI / 2), [0.92, 0.92, 0.9]);
    const head = vcolour(bake(MeshBuilder.CreateSphere('cHeadW', { diameter: 0.12, segments: 6 }, scene), 0, 0.03, 0.56, 0.9, 0.9, 1.3), [0.45, 0.3, 0.28]);
    const beak = vcolour(bake(MeshBuilder.CreateCylinder('cBeakW', { height: 0.1, diameterTop: 0, diameterBottom: 0.05, tessellation: 5 }, scene), 0, 0.01, 0.65, 1, 1, 1, Math.PI / 2), [0.75, 0.7, 0.6]);
    const tail = vcolour(bake(MeshBuilder.CreateBox('cTailW', { width: 0.36, height: 0.02, depth: 0.4 }, scene), 0, 0, -0.62), [0.07, 0.07, 0.075]);
    this.body = new PartBatch(Mesh.MergeMeshes([torso, ruff, head, beak, tail], true)!, n, mat);
    this.wing = new PartBatch(wingMesh(scene), n * 2, mat);
  }

  /** Bring the birds circling low over a point for a while (finale fly-by). */
  gather(x: number, y: number, z: number, seconds: number) {
    this.focus = new Vector3(x, y, z);
    this.focusT = seconds;
  }

  update(dt: number, time: number, px: number, py: number, pz: number) {
    const M = this.M;
    this.passTimer -= dt;
    if (this.focusT > 0) this.focusT -= dt; else this.focus = null;
    // every minute or two, one condor makes a closer pass over the explorer
    if (this.passTimer <= 0) {
      this.passTimer = 55 + Math.random() * 50;
      const b = this.birds[Math.floor(Math.random() * this.birds.length)];
      b.pass = 22;
    }
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      // slowly wandering circle centre and radius: no two loops are the same
      const t = time * 0.02 + b.drift;
      let cx = b.cx + Math.sin(t * 1.3) * 40 + Math.sin(t * 0.37) * 25;
      let cz = b.cz + Math.cos(t * 0.9) * 40;
      let r = b.r * (0.8 + 0.25 * Math.sin(t * 2.1 + b.seed));
      let alt = b.alt + Math.sin(t * 1.7 + b.seed) * 18;
      if (b.pass > 0) {
        b.pass -= dt;
        const k = Math.sin(Math.min(1, (22 - b.pass) / 22) * Math.PI);
        cx += (px - cx) * k; cz += (pz - cz) * k;
        r += (32 - r) * k;
        alt += (py + 22 - alt) * k;
      }
      if (this.focus) {
        cx = this.focus.x + Math.sin(i * 1.7) * 15; cz = this.focus.z + Math.cos(i * 1.3) * 15;
        r = 30 + i * 9; alt = this.focus.y + 18 + i * 6;
      }
      b.ang += (b.dir * b.speed * dt) / Math.max(20, r);
      const nx = cx + Math.cos(b.ang) * r;
      const nz = cz + Math.sin(b.ang) * r;
      const ny = damp(b.y || alt, alt, 0.3, dt);
      const vx = nx - b.x, vz = nz - b.z;
      if (b.x !== 0 || b.z !== 0) {
        const h = Math.atan2(vx, vz);
        const turn = wrapA(h - b.heading);
        b.heading += turn * Math.min(1, dt * 2);
        // bank into the turn (gliding birds lean towards the centre of the circle)
        b.bank = damp(b.bank, Math.max(-0.5, Math.min(0.5, -b.dir * (b.speed * b.speed) / (Math.max(20, r) * 9.8))), 1.5, dt);
      }
      b.x = nx; b.y = ny; b.z = nz;
      // mostly gliding; occasional slow flaps
      b.flapTimer -= dt;
      if (b.flapTimer <= 0) { b.flap = 2.5 + Math.random() * 2; b.flapTimer = 15 + Math.random() * 30; }
      let wingA = 0.1 + Math.sin(time * 0.8 + b.seed) * 0.03; // slight dihedral
      if (b.flap > 0) { b.flap -= dt; wingA += Math.sin(b.flap * 5.5) * 0.45; }
      const [root, , tmp] = M;
      rootMatrix(root, b.x, b.y, b.z, b.heading, 1.15, -0.05, b.bank);
      this.body.write(i, root);
      joint(tmp, root, 0.12, 0.03, 0.05, 0, 0, wingA);
      this.wing.write(i * 2, tmp);
      joint(tmp, root, -0.12, 0.03, 0.05, 0, 0, -wingA, -1, 1, 1);
      this.wing.write(i * 2 + 1, tmp);
    }
    this.body.flush();
    this.wing.flush();
  }

  /** test hook */
  debug() {
    return this.birds.map((b) => ({ x: b.x, y: b.y, z: b.z, bank: b.bank }));
  }
}
