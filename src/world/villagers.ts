// Inhabitants of the living city (Milestone E): jointed figures drawn with thin instances (one draw
// call per body-part type for the whole crowd). Farmers work the terraces with foot-ploughs and
// hoes, carriers walk with baskets, people sit and weave by their houses, neighbours chat, masons
// shape stone in the quarry. Idle people turn to look at an approaching explorer; walkers pause.
// Clothing follows common descriptions of Inca dress (unku tunics, anaku wrapped dresses, lliclla
// shawls, sandals). Artistic impression only.

import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { CollisionWorld } from './colliders';
import { AG } from './layout';
import { PartBatch, RGB, bake, damp, joint, rand, rigMaterial, rootMatrix, vcolour, wrapA } from './rig';

type Role = 'walk' | 'carry' | 'farm' | 'sit' | 'chat' | 'mason';
interface Person {
  role: Role;
  pts: Array<[number, number]>;
  seg: number; u: number; speed: number; pause: number;
  x: number; y: number; z: number; heading: number; face: number;
  phase: number; seed: number; size: number; woman: boolean;
  look: number; turn: number; walkK: number;
  skip: number;
}

const CLOTH: RGB[] = [
  [0.62, 0.18, 0.13], [0.24, 0.3, 0.5], [0.72, 0.55, 0.22], [0.36, 0.22, 0.32], [0.55, 0.45, 0.32],
  [0.18, 0.36, 0.3], [0.68, 0.3, 0.16], [0.42, 0.18, 0.2], [0.78, 0.72, 0.6], [0.3, 0.26, 0.22],
];
const SKIN: RGB[] = [[0.56, 0.38, 0.27], [0.5, 0.33, 0.23], [0.6, 0.42, 0.3], [0.46, 0.31, 0.22]];

const T = (k: number) => AG.zStart - AG.depth * k - 3; // middle of terrace k (seen from the plaza)

/** [role, points, facing (for stationary roles)] */
const PEOPLE: Array<[Role, Array<[number, number]>, number?]> = [
  // walkers between buildings (Milestone D routes)
  ['walk', [[-12, -32], [8, -22], [-4, 6], [-14, -10]]],
  ['carry', [[6, 8], [14, -12], [-8, -28]]],
  ['walk', [[-2, 10], [-12, 0], [4, -14]]],
  ['carry', [[30, -10], [40, 12], [32, 40], [40, 12]]],
  ['walk', [[44, 30], [30, 20], [38, -6]]],
  ['carry', [[-36, -26], [-30, 0], [-40, 12], [-30, 0]]],
  ['walk', [[-18, -114], [-4, -120], [-14, -121]]],
  ['carry', [[AG.stairX, -42], [AG.stairX, -104]]],
  ['walk', [[26, 32], [26, 2], [36, 0], [26, 2]]],
  ['walk', [[-34, 44], [-30, 36], [-36, 14], [-30, 36]]],
  // farmers on the terraces
  ['farm', [[-16, T(2)]], 0.3], ['farm', [[9, T(3)]], -0.8], ['farm', [[-6, T(5)]], 2.2], ['farm', [[20, T(1)]], 1.2],
  ['farm', [[-24, T(4)]], -2.4], ['farm', [[14, T(6)]], 0.9], ['farm', [[-11, T(7)]], -1.4],
  // household life
  ['sit', [[35.5, 19.2]], Math.PI], ['sit', [[27.8, 47.4]], Math.PI / 2], ['sit', [[-12, 72.6]], 0.2],
  ['chat', [[5.6, 60]], Math.PI / 2], ['chat', [[7.0, 60.3]], -Math.PI / 2],
  ['mason', [[-27.4, 13.2]], -0.6], ['mason', [[-26.5, 18.8]], -2.5],
];

export class Villagers {
  private people: Person[] = [];
  private parts: Record<string, PartBatch> = {};
  private visible = 0;
  private frame = 0;
  private M = Array.from({ length: 10 }, () => Matrix.Identity());
  /** masons' chisel taps (positional sound hook) */
  onTap: ((x: number, y: number, z: number) => void) | null = null;
  get count() { return this.people.length; }
  /** visible in the scene (the living city) */
  get present() { return this.visible > 0.001; }

  constructor(scene: Scene, private world: CollisionWorld) {
    const r = rand(777);
    PEOPLE.forEach(([role, pts, face], i) => {
      const [x, z] = pts[0];
      this.people.push({
        role, pts, seg: 0, u: 0, speed: 0.95 + r() * 0.35, pause: i * 0.6,
        x, y: world.groundAt(x, z, 200, 400).y, z, heading: face ?? r() * 6, face: face ?? 0,
        phase: r() * 10, seed: r() * 100, size: (i === 9 ? 0.72 : 0.92 + r() * 0.12), woman: r() < 0.5 || role === 'sit',
        look: 0, turn: 0, walkK: 0, skip: 0,
      });
    });
    const n = this.people.length;
    const mat = rigMaterial(scene, 'villagerMat', 0.03);
    const P = (name: string, mesh: Mesh, count = n) => (this.parts[name] = new PartBatch(mesh, count, mat));
    // torso (tinted cloth) with a woven belt
    {
      const t = vcolour(bake(MeshBuilder.CreateCylinder('vTorso', { height: 0.56, diameterTop: 0.34, diameterBottom: 0.36, tessellation: 10 }, scene), 0, 0.28, 0, 1, 1, 0.7), [1, 1, 1], 0.15);
      const belt = vcolour(bake(MeshBuilder.CreateCylinder('vBelt', { height: 0.07, diameter: 0.375, tessellation: 10 }, scene), 0, 0.04, 0, 1, 1, 0.72), [1.35, 1.15, 0.55]);
      P('torso', Mesh.MergeMeshes([t, belt], true)!);
    }
    // skirt / tunic hem: long for women (anaku), knee-length for men (unku): scaled per person
    P('skirt', vcolour(bake(MeshBuilder.CreateCylinder('vSkirt', { height: 1, diameterTop: 0.36, diameterBottom: 0.46, tessellation: 12 }, scene), 0, -0.5, 0, 1, 1, 0.75), [1, 1, 1], 0.25));
    // shawl (lliclla) / mantle (yacolla) over the shoulders: second colour
    P('mantle', vcolour(bake(MeshBuilder.CreateSphere('vMantle', { diameter: 0.46, segments: 6 }, scene), 0, 0.5, -0.03, 1, 0.45, 0.78), [1, 1, 1]));
    {
      const skull = vcolour(bake(MeshBuilder.CreateSphere('vHead', { diameter: 0.21, segments: 6 }, scene), 0, 0.12, 0.01, 0.9, 1.05, 1), [1, 1, 1]);
      const hair = vcolour(bake(MeshBuilder.CreateSphere('vHair', { diameter: 0.225, segments: 6, slice: 0.6 }, scene), 0, 0.14, -0.01, 0.92, 1, 1), [0.09, 0.08, 0.07]);
      const neck = vcolour(bake(MeshBuilder.CreateCylinder('vNeck', { height: 0.1, diameter: 0.085, tessellation: 6 }, scene), 0, 0.0, 0), [1, 1, 1]);
      const nose = vcolour(bake(MeshBuilder.CreateSphere('vNose', { diameter: 0.035, segments: 2 }, scene), 0, 0.1, 0.1), [0.95, 0.95, 0.95]);
      P('head', Mesh.MergeMeshes([skull, hair, neck, nose], true)!);
    }
    P('braid', vcolour(bake(MeshBuilder.CreateCapsule('vBraid', { height: 0.4, radius: 0.028, tessellation: 5, subdivisions: 1, capSubdivisions: 1 }, scene), 0, -0.05, -0.11, 1, 1, 1, 0.15), [0.09, 0.08, 0.07]));
    P('armU', vcolour(bake(MeshBuilder.CreateCapsule('vArmU', { height: 0.32, radius: 0.05, tessellation: 7, subdivisions: 1, capSubdivisions: 2 }, scene), 0, -0.14, 0), [1, 1, 1]), n * 2);
    {
      const fore = vcolour(bake(MeshBuilder.CreateCapsule('vArmL', { height: 0.3, radius: 0.04, tessellation: 7, subdivisions: 1, capSubdivisions: 2 }, scene), 0, -0.13, 0), [1, 1, 1]);
      const hand = vcolour(bake(MeshBuilder.CreateSphere('vHand', { diameter: 0.08, segments: 3 }, scene), 0, -0.29, 0.01, 0.8, 1.1, 1), [1, 1, 1]);
      P('armL', Mesh.MergeMeshes([fore, hand], true)!, n * 2);
    }
    P('legU', vcolour(bake(MeshBuilder.CreateCapsule('vLegU', { height: 0.46, radius: 0.065, tessellation: 8, subdivisions: 1, capSubdivisions: 2 }, scene), 0, -0.2, 0), [1, 1, 1]), n * 2);
    {
      const shin = vcolour(bake(MeshBuilder.CreateCapsule('vLegL', { height: 0.44, radius: 0.05, tessellation: 7, subdivisions: 1, capSubdivisions: 2 }, scene), 0, -0.19, 0), [1, 1, 1]);
      const foot = vcolour(bake(MeshBuilder.CreateSphere('vFoot', { diameter: 0.1, segments: 3 }, scene), 0, -0.42, 0.05, 0.85, 0.45, 1.7), [0.62, 0.5, 0.38]);
      P('legL', Mesh.MergeMeshes([shin, foot], true)!, n * 2);
    }
    // tools and loads
    {
      const shaft = vcolour(bake(MeshBuilder.CreateCylinder('vShaft', { height: 1.3, diameter: 0.035, tessellation: 5 }, scene), 0, -0.3, 0), [0.45, 0.32, 0.18]);
      const blade = vcolour(bake(MeshBuilder.CreateBox('vBlade', { width: 0.14, height: 0.2, depth: 0.03 }, scene), 0, -0.98, 0.05, 1, 1, 1, 0.4), [0.42, 0.36, 0.3]);
      P('hoe', Mesh.MergeMeshes([shaft, blade], true)!);
    }
    {
      const basket = vcolour(bake(MeshBuilder.CreateCylinder('vBasket', { height: 0.42, diameterTop: 0.42, diameterBottom: 0.3, tessellation: 10 }, scene), 0, 0, 0), [0.72, 0.58, 0.34], 0.3);
      const load = vcolour(bake(MeshBuilder.CreateSphere('vLoad', { diameter: 0.38, segments: 6 }, scene), 0, 0.2, 0, 1, 0.5, 1), [0.85, 0.72, 0.3]);
      P('basket', Mesh.MergeMeshes([basket, load], true)!);
    }
    P('hammer', vcolour(MeshBuilder.CreateSphere('vStoneHammer', { diameter: 0.12, segments: 5 }, scene), [0.55, 0.53, 0.5]));
    // colours
    this.people.forEach((p, i) => {
      const main = CLOTH[(i * 3) % CLOTH.length];
      const second = CLOTH[(i * 7 + 4) % CLOTH.length];
      const skin = SKIN[i % SKIN.length];
      this.parts.torso.setColour(i, main);
      this.parts.skirt.setColour(i, p.woman ? second : main);
      this.parts.mantle.setColour(i, p.woman ? second : CLOTH[(i + 5) % CLOTH.length]);
      this.parts.head.setColour(i, skin);
      for (let s = 0; s < 2; s++) {
        this.parts.armU.setColour(i * 2 + s, p.woman ? skin : main);
        this.parts.armL.setColour(i * 2 + s, skin);
        this.parts.legU.setColour(i * 2 + s, skin);
        this.parts.legL.setColour(i * 2 + s, skin);
      }
    });
    for (const k in this.parts) this.parts[k].coloursDone();
    this.setPresence(0);
  }

  /** 0 = hidden, 1 = fully present (they "grow" out of the ground during the transformation). */
  setPresence(k: number) {
    this.visible = k;
    for (const key in this.parts) this.parts[key].mesh.setEnabled(k > 0.001);
  }

  update(dt: number, time: number, px = 1e9, pz = 1e9, camX = 0, camZ = 0) {
    if (this.visible <= 0.001 && dt > 0) return;
    this.frame++;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      const dCam = Math.hypot(camX - p.x, camZ - p.z);
      const every = dCam > 90 ? 4 : dCam > 45 ? 2 : 1;
      if (dt > 0 && (this.frame + i) % every !== 0) continue;
      this.think(p, i, dt * every, time, px, pz);
      this.pose(p, i, dt * every, time);
    }
    for (const k in this.parts) this.parts[k].flush();
  }

  private think(p: Person, i: number, dt: number, time: number, px: number, pz: number) {
    const dp = Math.hypot(px - p.x, pz - p.z);
    const toP = Math.atan2(px - p.x, pz - p.z);
    let moving = false;
    if (p.role === 'walk' || p.role === 'carry') {
      // pause and acknowledge an explorer who comes close
      if (dp < 2.8) p.pause = Math.max(p.pause, 1.2);
      if (p.pause > 0) p.pause -= dt;
      else if (p.pts.length > 1) {
        const a = p.pts[p.seg];
        const b = p.pts[(p.seg + 1) % p.pts.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        p.u += (p.speed * dt) / len;
        if (p.u >= 1) {
          p.u = 0;
          p.seg = (p.seg + 1) % p.pts.length;
          p.pause = 1.5 + ((i * 7) % 5) * 0.7;
        }
        p.x = a[0] + (b[0] - a[0]) * p.u;
        p.z = a[1] + (b[1] - a[1]) * p.u;
        const want = Math.atan2(b[0] - a[0], b[1] - a[1]);
        p.heading += wrapA(want - p.heading) * Math.min(1, dt * 6);
        moving = true;
      }
      if (dt > 0) {
        const g = this.world.groundAt(p.x, p.z, p.y + 1.2, 0.6).y;
        p.y += (g - p.y) * Math.min(1, dt * 12);
      }
    } else if (p.role === 'chat' || p.role === 'sit') {
      // turn the body towards the explorer when close
      const want = dp < 6 && p.role === 'chat' ? toP : p.face;
      p.heading += wrapA(want - p.heading) * Math.min(1, dt * 2);
    } else {
      p.heading = p.face;
    }
    p.walkK = damp(p.walkK, moving ? 1 : 0, 6, dt);
    // head turns towards the explorer (within reach of the neck)
    const rel = wrapA(toP - p.heading);
    const wantLook = dp < 7 && Math.abs(rel) < 2 ? Math.max(-1, Math.min(1, rel)) : Math.sin(time * 0.3 + p.seed) * 0.3 * (moving ? 0 : 1);
    p.look = damp(p.look, wantLook, 3, dt);
    if (p.role === 'mason' && dt > 0) {
      const before = Math.sin((time - dt) * 3.2 + p.seed);
      const now = Math.sin(time * 3.2 + p.seed);
      if (before > -0.9 && now <= -0.9 && Math.sin(time * 0.4 + p.seed) > -0.2) this.onTap?.(p.x, p.y + 0.4, p.z);
    }
  }

  private pose(p: Person, i: number, dt: number, time: number) {
    const [root, hips, torso, head, tmp, arm, fore, leg] = this.M;
    const P = this.parts;
    const s = p.size * Math.max(0.001, this.visible);
    const mv = p.walkK;
    if (mv > 0.01) p.phase += dt * (1.6 + p.speed * 1.6) * Math.PI * mv;
    const sw = Math.sin(p.phase), cw = Math.cos(p.phase);
    // per-role posture
    let hipY = 0.9, lean = 0.02, legSwing = 0.45 * sw * mv, knee = Math.max(0, cw) * 0.5 * mv, kneeR = Math.max(0, -cw) * 0.5 * mv;
    let legLx = 0, legRx = 0;
    let armL = -0.3 * sw * mv, armR = 0.3 * sw * mv, elbowL = -0.25, elbowR = -0.25, armLz = -0.1, armRz = 0.1;
    let bob = Math.abs(cw) * 0.03 * mv;
    const breathe = Math.sin(time * 1.6 + p.seed) * 0.01;
    let tool = false, basket = false, hammer = false;
    switch (p.role) {
      case 'carry':
        basket = true;
        armL = -0.5; armR = -0.5; elbowL = -1.6; elbowR = -1.6; armLz = -0.25; armRz = 0.25; // holding the straps
        lean = 0.12;
        break;
      case 'farm': {
        // digging with a foot-plough / hoe: raise, strike, pull
        const c = (time * 0.7 + p.seed) % 1;
        const raise = c < 0.45 ? Math.sin((c / 0.45) * Math.PI * 0.5) : Math.cos(((c - 0.45) / 0.55) * Math.PI * 0.5);
        lean = 0.35 + (1 - raise) * 0.35;
        armR = -0.6 - raise * 1.5; armL = -0.4 - raise * 1.2;
        elbowR = -0.4; elbowL = -0.6;
        legLx = -0.25; legRx = 0.2; knee = 0.25; kneeR = 0.15;
        tool = true;
        break;
      }
      case 'sit': {
        hipY = 0.32;
        legLx = -1.45; legRx = -1.4; knee = 1.5; kneeR = 1.55; lean = 0.15;
        // spinning / weaving in the lap
        armL = -0.7 + Math.sin(time * 2.1 + p.seed) * 0.08; armR = -0.8 + Math.sin(time * 3.3 + p.seed) * 0.15;
        elbowL = -1.0; elbowR = -1.1 + Math.sin(time * 3.3 + p.seed) * 0.25;
        armLz = 0.15; armRz = -0.15;
        break;
      }
      case 'chat': {
        const g = Math.max(0, Math.sin(time * 0.9 + p.seed));
        armR = -0.3 - g * 0.6; elbowR = -0.8 - Math.sin(time * 2.5 + p.seed) * 0.3 * g;
        bob = Math.sin(time * 0.5 + p.seed) * 0.01;
        break;
      }
      case 'mason': {
        hipY = 0.52; legLx = -1.3; knee = 1.3; legRx = 0.6; kneeR = 1.9; lean = 0.4;
        const strike = Math.sin(time * 3.2 + p.seed);
        armR = -1.2 - strike * 0.6; elbowR = -0.6; armL = -0.9; elbowL = -0.8;
        hammer = true;
        break;
      }
    }
    rootMatrix(root, p.x, p.y + bob, p.z, p.heading + p.turn, s);
    joint(hips, root, 0, hipY + breathe * 0.3, 0, 0, sw * 0.1 * mv, sw * 0.03 * mv);
    joint(torso, hips, 0, 0, 0, lean, -sw * 0.12 * mv, 0);
    P.torso.write(i, torso);
    const skirtLen = p.role === 'sit' ? 0.3 : p.woman ? 0.78 : 0.5;
    joint(tmp, hips, 0, 0.02, 0, p.role === 'sit' ? -0.9 : 0, 0, 0, 1, skirtLen, 1);
    P.skirt.write(i, tmp);
    P.mantle.write(i, torso);
    joint(head, torso, 0, 0.6, 0.0, -lean * 0.6 + 0.05, p.look * 0.9, 0);
    P.head.write(i, head);
    if (p.woman) { joint(tmp, head, 0, 0, 0, 0, 0, 0); P.braid.write(i, tmp); } else P.braid.hide(i);
    // arms
    for (let side = 0; side < 2; side++) {
      const sx = side === 0 ? -1 : 1;
      joint(arm, torso, sx * 0.2, 0.5, 0, side === 0 ? armL : armR, 0, side === 0 ? armLz : armRz);
      P.armU.write(i * 2 + side, arm);
      joint(fore, arm, 0, -0.29, 0, side === 0 ? elbowL : elbowR, 0, 0);
      P.armL.write(i * 2 + side, fore);
      if (side === 1) {
        if (tool) { joint(tmp, fore, 0, -0.29, 0.02, -0.9, 0, 0); P.hoe.write(i, tmp); } else P.hoe.hide(i);
        if (hammer) { joint(tmp, fore, 0, -0.33, 0.04, 0, 0, 0); P.hammer.write(i, tmp); } else P.hammer.hide(i);
      }
    }
    if (basket) { joint(tmp, torso, 0, 0.42, -0.28, 0.2, 0, 0); P.basket.write(i, tmp); } else P.basket.hide(i);
    // legs
    for (let side = 0; side < 2; side++) {
      const sx = side === 0 ? -1 : 1;
      const swing = (side === 0 ? -legSwing : legSwing) + (side === 0 ? legLx : legRx);
      joint(leg, hips, sx * 0.09, -0.02, 0, swing, 0, 0);
      P.legU.write(i * 2 + side, leg);
      joint(tmp, leg, 0, -0.43, 0, side === 0 ? knee : kneeR, 0, 0);
      P.legL.write(i * 2 + side, tmp);
    }
  }

  /** test hook */
  debug() {
    return this.people.map((p) => ({ role: p.role, x: p.x, z: p.z, y: p.y, look: p.look }));
  }
}
