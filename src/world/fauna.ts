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
      const skull = bake(MeshBuilder.CreateSphere('aSkull', { diameter: 0.2, segments: 6 }, scene), 0, 0.02, 0.05, 0.8, 0.85, 1.2);
      const muzzle = bake(MeshBuilder.CreateSphere('aMuzzle', { diameter: 0.13, segments: 5 }, scene), 0, -0.02, 0.2, 0.8, 0.85, 1.1);
      const eyes = [-1, 1].map((sx) => vcolour(bake(MeshBuilder.CreateSphere('aEye', { diameter: 0.035, segments: 2 }, scene), sx * 0.075, 0.05, 0.1), [0.15, 0.15, 0.15]));
      vcolour(skull, [1, 1, 1]); vcolour(muzzle, [0.85, 0.85, 0.85]);
      P('head', Mesh.MergeMeshes([skull, muzzle, ...eyes], true)!);
    }
    P('ear', vcolour(bake(MeshBuilder.CreateCylinder('aEar', { height: 0.16, diameterTop: 0.01, diameterBottom: 0.06, tessellation: 6 }, scene), 0, 0.08, 0, 1, 1, 0.55), [1, 1, 1]), n * 2);
    P('legU', vcolour(bake(MeshBuilder.CreateCylinder('aLegU', { height: 1, diameterTop: 0.16, diameterBottom: 0.1, tessellation: 8 }, scene), 0, -0.5, 0), [1, 1, 1], 0.2), n * 4);
    {
      const shin = vcolour(bake(MeshBuilder.CreateCylinder('aLegL', { height: 1, diameterTop: 0.075, diameterBottom: 0.06, tessellation: 7 }, scene), 0, -0.5, 0), [1, 1, 1]);
      const hoof = vcolour(bake(MeshBuilder.CreateSphere('aHoof', { diameter: 0.09, segments: 3 }, scene), 0, -1, 0.025, 1, 0.5, 1.4), [0.45, 0.45, 0.45]);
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
// Andean condors (Milestone F: new model and flight)
// ---------------------------------------------------------------------------------------------
// Reference points (adult Vultur gryphus): ~3 m wingspan, broad "fingered" wings held flat or
// slightly raised, glossy black plumage, silvery-white upper secondaries and coverts (visible from
// above), white ruff at the base of a bare dark-red/grey neck and head, short rounded tail.
// Condors soar in thermals (circling climbs), glide long distances between them and flap rarely.

interface Bird {
  x: number; y: number; z: number; heading: number; bank: number; pitch: number;
  /** thermal centre + radius, or a glide target */
  mode: 'thermal' | 'glide'; cx: number; cz: number; r: number; dir: number; ang: number; climb: number;
  tx: number; tz: number; speed: number; timer: number;
  flap: number; flapPhase: number; flex: number; seed: number;
  /** close pass towards the explorer (seconds left) */
  pass: number;
}

const BLACK: RGB = [0.055, 0.055, 0.06];
const GLOSS: RGB = [0.09, 0.09, 0.1];
const SILVER: RGB = [0.78, 0.78, 0.76];
const UNDER: RGB = [0.1, 0.1, 0.11];

/** Build a one-sided surface from triangles with per-vertex colours (helper for the wings). */
function surface(scene: Scene, name: string, tris: Array<[number[], number[], number[]]>, cols: RGB[], flip: boolean): Mesh {
  const P: number[] = [], C: number[] = [], I: number[] = [];
  tris.forEach((t, k) => {
    const base = P.length / 3;
    for (const v of t) { P.push(v[0], v[1], v[2]); const c = cols[k]; C.push(c[0], c[1], c[2], 1); }
    if (flip) I.push(base, base + 2, base + 1); else I.push(base, base + 1, base + 2);
  });
  const vd = new VertexData();
  vd.positions = P; vd.indices = I; vd.colors = C;
  vd.uvs = new Array((P.length / 3) * 2).fill(0); // same attribute set as the other parts (merging)
  const N: number[] = [];
  VertexData.ComputeNormals(P, I, N);
  vd.normals = N;
  const m = new Mesh(name, scene);
  vd.applyToMesh(m);
  return m;
}

/**
 * Wing halves for the RIGHT wing (+x), in the wing's local space (shoulder / wrist at the origin):
 * inner wing (arm: secondaries, white band on top) and outer wing (hand: seven primaries spread as
 * fingers that curl upward at the tips). Top and bottom are separate one-sided surfaces so the
 * silvery band only shows from above.
 */
function wingParts(scene: Scene): { arm: Mesh; hand: Mesh } {
  // ---- arm: x 0..1.05, leading edge z +0.2, trailing edge serrated around z -0.42
  const armTop: Array<[number[], number[], number[]]> = [], armTopC: RGB[] = [];
  const armBot: Array<[number[], number[], number[]]> = [], armBotC: RGB[] = [];
  const segs = 7;
  for (let i = 0; i < segs; i++) {
    const x0 = (i / segs) * 1.05, x1 = ((i + 1) / segs) * 1.05;
    const camber = (x: number) => 0.03 * Math.sin((x / 1.05) * Math.PI);
    const le0 = [x0, camber(x0) + 0.03, 0.2], le1 = [x1, camber(x1) + 0.03, 0.19];
    const mid0 = [x0, camber(x0) + 0.02, -0.06], mid1 = [x1, camber(x1) + 0.02, -0.06];
    const tip = [(x0 + x1) / 2, camber((x0 + x1) / 2) - 0.01, -0.46]; // serrated secondaries
    const te0 = [x0, camber(x0), -0.38], te1 = [x1, camber(x1), -0.38];
    // coverts (black leading half), secondaries (silver on top, dark below)
    armTop.push([le0, le1, mid1], [le0, mid1, mid0], [mid0, mid1, te1], [mid0, te1, te0], [te0, te1, tip]);
    armTopC.push(GLOSS, GLOSS, SILVER, SILVER, [0.62, 0.62, 0.6]);
    armBot.push([le0, le1, mid1], [le0, mid1, mid0], [mid0, mid1, te1], [mid0, te1, te0], [te0, te1, tip]);
    armBotC.push(UNDER, UNDER, UNDER, UNDER, UNDER);
  }
  // ---- hand: x 0..0.95 from the wrist; broad base then 7 separated primaries curling up
  const handTop: Array<[number[], number[], number[]]> = [], handTopC: RGB[] = [];
  const base = [[0, 0.03, 0.19], [0.32, 0.05, 0.12], [0.32, 0.05, -0.32], [0, 0.03, -0.38]];
  handTop.push([base[0], base[1], base[2]], [base[0], base[2], base[3]]);
  handTopC.push(BLACK, BLACK);
  for (let f = 0; f < 7; f++) {
    const z0 = 0.1 - f * 0.065;
    const spread = (f - 3) * 0.1;
    const len = 0.5 + Math.sin((f / 6) * Math.PI) * 0.18;
    const w = 0.045;
    const midX = 0.32 + len * 0.55, tipX = 0.32 + len;
    const mz = z0 + spread * len * 0.5, tz = z0 + spread * len;
    const curl = 0.06 + 0.05 * Math.sin((f / 6) * Math.PI); // primaries bend up under load
    const a = [0.32, 0.05, z0 + w], b2 = [0.32, 0.05, z0 - w];
    const c = [midX, 0.07 + curl * 0.35, mz + w * 0.9], d = [midX, 0.07 + curl * 0.35, mz - w * 0.9];
    const t = [tipX, 0.07 + curl, tz];
    handTop.push([a, c, d], [a, d, b2], [c, t, d]);
    handTopC.push(BLACK, BLACK, BLACK);
  }
  const armM = Mesh.MergeMeshes([surface(scene, 'cArmTop', armTop, armTopC, false), surface(scene, 'cArmBot', armBot, armBotC, true)], true)!;
  const handM = Mesh.MergeMeshes([surface(scene, 'cHandTop', handTop, handTopC, false), surface(scene, 'cHandBot', handTop, handTop.map(() => UNDER), true)], true)!;
  return { arm: armM, hand: handM };
}

/** Mirror a mesh across x (and fix the winding): used for the left wing. */
function mirrorX(m: Mesh, name: string): Mesh {
  const c = m.clone(name)!;
  c.makeGeometryUnique();
  const p = c.getVerticesData('position')!.slice();
  const nrm = c.getVerticesData('normal')!.slice();
  for (let i = 0; i < p.length; i += 3) { p[i] = -p[i]; nrm[i] = -nrm[i]; }
  const idx = c.getIndices()!.slice();
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  c.setVerticesData('position', p);
  c.setVerticesData('normal', nrm);
  c.setIndices(idx);
  return c;
}

function condorBody(scene: Scene): Mesh {
  // tapered body (lathe along z): chest -> tail base
  const prof = [[0, -0.46], [0.07, -0.4], [0.13, -0.22], [0.15, 0.0], [0.13, 0.2], [0.09, 0.34], [0.05, 0.4]].map(([r, z]) => new Vector3(r, z, 0));
  const body = bake(MeshBuilder.CreateLathe('cBody', { shape: prof, tessellation: 9 }, scene), 0, 0, 0, 1, 1, 0.85, Math.PI / 2);
  vcolour(body, BLACK);
  // white ruff: lumpy ring at the base of the neck
  const ruff = bake(fleeceBlob(scene, 'cRuff', 11, 0.24, 0.25), 0, 0.03, 0.4, 1.05, 0.8, 0.55);
  vcolour(ruff, [0.93, 0.93, 0.9]);
  // bare neck and head (dark reddish grey), hooked pale beak
  const neck = bake(MeshBuilder.CreateCylinder('cNeck', { height: 0.16, diameterTop: 0.06, diameterBottom: 0.08, tessellation: 6 }, scene), 0, 0.04, 0.5, 1, 1, 1, Math.PI / 2 - 0.25);
  vcolour(neck, [0.36, 0.22, 0.2]);
  const head = bake(MeshBuilder.CreateSphere('cHead', { diameter: 0.1, segments: 4 }, scene), 0, 0.075, 0.6, 0.85, 0.85, 1.25);
  vcolour(head, [0.33, 0.21, 0.19]);
  const beak = bake(MeshBuilder.CreateCylinder('cBeak', { height: 0.08, diameterTop: 0.0, diameterBottom: 0.04, tessellation: 5 }, scene), 0, 0.06, 0.68, 1, 1, 1, Math.PI / 2 + 0.35);
  vcolour(beak, [0.78, 0.74, 0.62]);
  // short, rounded tail fan
  const tailTris: Array<[number[], number[], number[]]> = [];
  const tailC: RGB[] = [];
  for (let i = 0; i < 6; i++) {
    const a0 = -0.55 + (i / 6) * 1.1, a1 = -0.55 + ((i + 1) / 6) * 1.1;
    tailTris.push([[0, 0, -0.34], [Math.sin(a0) * 0.3, 0, -0.34 - Math.cos(a0) * 0.3], [Math.sin(a1) * 0.3, 0, -0.34 - Math.cos(a1) * 0.3]]);
    tailC.push(BLACK);
  }
  const tail = Mesh.MergeMeshes([surface(scene, 'cTailT', tailTris, tailC, false), surface(scene, 'cTailB', tailTris, tailC, true)], true)!;
  // feet tucked under the tail (pale grey)
  const feet = vcolour(bake(MeshBuilder.CreateBox('cFeet', { width: 0.12, height: 0.03, depth: 0.12 }, scene), 0, -0.08, -0.3), [0.45, 0.43, 0.4]);
  return Mesh.MergeMeshes([body, ruff, neck, head, beak, tail, feet], true)!;
}

export class Condors {
  private birds: Bird[] = [];
  private body: PartBatch;
  private arm: PartBatch;
  private hand: PartBatch;
  private armL: PartBatch;
  private handL: PartBatch;
  private M = [Matrix.Identity(), Matrix.Identity(), Matrix.Identity(), Matrix.Identity()];
  private passTimer = 20;
  private focus: Vector3 | null = null;
  private focusT = 0;
  private rnd = rand(2024);
  get count() { return this.birds.length; }

  constructor(scene: Scene, n = 5) {
    const r = rand(1234);
    for (let i = 0; i < n; i++) {
      const cx = -60 + r() * 160, cz = -140 + r() * 220;
      this.birds.push({
        x: cx, y: 70 + r() * 50, z: cz, heading: r() * 6.28, bank: 0, pitch: 0,
        mode: 'thermal', cx, cz, r: 35 + r() * 30, dir: r() < 0.5 ? -1 : 1, ang: r() * 6.28, climb: 0.6 + r() * 0.6,
        tx: 0, tz: 0, speed: 12 + r() * 3, timer: 20 + r() * 40, flap: 0, flapPhase: 0, flex: 0, seed: r() * 100, pass: 0,
      });
    }
    const mat = rigMaterial(scene, 'condorMat', 0.12);
    mat.specularPower = 24; // glossy black plumage
    const parts = wingParts(scene);
    this.body = new PartBatch(condorBody(scene), n, mat);
    this.armL = new PartBatch(mirrorX(parts.arm, 'cArmL'), n, mat);
    this.handL = new PartBatch(mirrorX(parts.hand, 'cHandL'), n, mat);
    this.arm = new PartBatch(parts.arm, n, mat);
    this.hand = new PartBatch(parts.hand, n, mat);
  }

  /** Bring the birds circling low over a point for a while (finale fly-by, review shots). */
  gather(x: number, y: number, z: number, seconds: number) {
    this.focus = new Vector3(x, y, z);
    this.focusT = seconds;
    this.birds.forEach((b, i) => {
      b.mode = 'thermal'; b.cx = x + Math.sin(i * 2.1) * 12; b.cz = z + Math.cos(i * 1.7) * 12; b.r = 22 + i * 7; b.timer = seconds;
      if (Math.hypot(b.x - b.cx, b.z - b.cz) > 120) { b.x = b.cx + b.r; b.z = b.cz; b.y = y + 16 + i * 5; }
    });
  }

  update(dt: number, time: number, px: number, py: number, pz: number) {
    const M = this.M;
    const r = this.rnd;
    this.passTimer -= dt;
    if (this.focusT > 0) this.focusT -= dt; else this.focus = null;
    // every minute or so one condor glides past the city low enough to admire
    if (this.passTimer <= 0 && !this.focus) {
      this.passTimer = 45 + r() * 45;
      const b = this.birds[Math.floor(r() * this.birds.length)];
      b.mode = 'glide'; b.pass = 30;
      const side = r() * Math.PI * 2;
      b.tx = px + Math.sin(side) * 18; b.tz = pz + Math.cos(side) * 18; b.timer = 30;
    }
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.timer -= dt;
      let wantH = b.heading, wantY = b.y, speed = b.speed;
      if (this.focus) {
        const f = this.focus;
        wantY = f.y + 16 + i * 5;
      }
      if (b.mode === 'thermal') {
        // circle the thermal, rising slowly; the circle drifts with the wind
        b.ang += (b.dir * speed * dt) / b.r;
        b.cx += dt * 0.6; b.cz += dt * 0.25;
        const ex = b.cx + Math.cos(b.ang) * b.r, ez = b.cz + Math.sin(b.ang) * b.r;
        wantH = Math.atan2(ex - b.x, ez - b.z);
        if (!this.focus) wantY = b.y + b.climb * dt * 2;
        if (!this.focus && (b.timer <= 0 || b.y > 150)) {
          // leave the thermal: long glide towards another part of the valley (or the explorer)
          b.mode = 'glide';
          const a = r() * Math.PI * 2, d = 60 + r() * 90;
          b.tx = Math.max(-140, Math.min(200, px + Math.sin(a) * d)); b.tz = Math.max(-260, Math.min(160, pz + Math.cos(a) * d));
          b.timer = 40;
          b.flap = 1.6 + r() * 1.4; // a few deep wingbeats to set off
        }
      } else {
        wantH = Math.atan2(b.tx - b.x, b.tz - b.z);
        const dist = Math.hypot(b.tx - b.x, b.tz - b.z);
        const low = b.pass > 0 ? py + 14 : 45;
        wantY = Math.max(low, b.y - dt * 1.6); // gliding loses height
        speed = b.speed * 1.25;
        if (b.pass > 0) b.pass -= dt;
        if (dist < 8 || b.timer <= 0) {
          b.mode = 'thermal'; b.cx = b.x + Math.cos(b.heading) * 30; b.cz = b.z - Math.sin(b.heading) * 30;
          b.r = 30 + r() * 35; b.dir = r() < 0.5 ? -1 : 1; b.ang = Math.atan2(b.z - b.cz, b.x - b.cx); b.timer = 30 + r() * 50; b.climb = 0.5 + r() * 0.7;
          if (b.y < 55) b.flap = 2 + r() * 2;
        }
      }
      // turn smoothly; bank into the turn in proportion to the turn rate
      const turn = wrapA(wantH - b.heading);
      const rate = Math.max(-0.5, Math.min(0.5, turn * 1.2));
      b.heading += rate * dt;
      b.bank = damp(b.bank, Math.max(-0.6, Math.min(0.6, -rate * speed * 0.09)), 1.2, dt);
      const vy = Math.max(-2.5, Math.min(2.5, (wantY - b.y) * 0.5));
      b.y += vy * dt;
      b.pitch = damp(b.pitch, -vy * 0.05, 1.5, dt);
      b.x += Math.sin(b.heading) * speed * dt;
      b.z += Math.cos(b.heading) * speed * dt;
      // rare wingbeats (deep, slow), otherwise gliding with small flex and gust wobble
      if (b.flap <= 0 && r() < dt / 40) b.flap = 1.2 + r() * 1.5;
      let up = 0.12 + Math.sin(time * 0.7 + b.seed) * 0.03; // slight dihedral
      let wrist = 0.08 + Math.sin(time * 1.3 + b.seed * 2) * 0.04;
      if (b.flap > 0) {
        b.flap -= dt;
        b.flapPhase += dt * 4.4;
        const s = Math.sin(b.flapPhase);
        up += s * 0.55;
        wrist += -s * 0.25 + 0.1; // the hand lags and folds slightly on the upstroke
      } else b.flapPhase = 0;
      const roll = b.bank + Math.sin(time * 0.9 + b.seed) * 0.04;
      const [root, sh, wr, tmp] = M;
      rootMatrix(root, b.x, b.y, b.z, b.heading, 1.0, b.pitch, roll);
      this.body.write(i, root);
      // right wing (+x) and the mirrored left wing (-x): raising = positive roll on the right
      joint(sh, root, 0.1, 0.04, 0.04, 0, 0, up);
      this.arm.write(i, sh);
      joint(wr, sh, 1.05, 0.03, 0, 0, -0.08, wrist);
      this.hand.write(i, wr);
      joint(sh, root, -0.1, 0.04, 0.04, 0, 0, -up);
      this.armL.write(i, sh);
      joint(wr, sh, -1.05, 0.03, 0, 0, 0.08, -wrist);
      this.handL.write(i, wr);
      void tmp;
    }
    this.body.flush();
    this.arm.flush();
    this.hand.flush();
    this.armL.flush();
    this.handL.flush();
  }

  /** test hook */
  debug() {
    return this.birds.map((b) => ({ x: b.x, y: b.y, z: b.z, bank: b.bank, mode: b.mode, flapping: b.flap > 0 }));
  }
}
