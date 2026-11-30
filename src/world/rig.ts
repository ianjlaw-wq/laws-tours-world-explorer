// Articulated characters drawn with thin instances: every body part is ONE mesh whose instances
// belong to different characters. A crowd of 20 people or 10 animals therefore costs one draw call
// per part type, while each character still gets its own jointed pose every frame.
// All math below reuses preallocated objects (no per-frame allocations).

import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/thinInstanceMesh';

export type RGB = [number, number, number];

/** Paint a whole mesh with one vertex colour (multiplied by the per-instance tint). */
export function vcolour(m: Mesh, c: RGB, shadeBottom = 0) {
  const pos = m.getVerticesData('position')!;
  const n = pos.length / 3;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) { minY = Math.min(minY, pos[i * 3 + 1]); maxY = Math.max(maxY, pos[i * 3 + 1]); }
  const cols = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    // cheap baked occlusion: undersides a little darker
    const t = maxY > minY ? (pos[i * 3 + 1] - minY) / (maxY - minY) : 1;
    const k = 1 - shadeBottom * (1 - t);
    cols[i * 4] = c[0] * k; cols[i * 4 + 1] = c[1] * k; cols[i * 4 + 2] = c[2] * k; cols[i * 4 + 3] = 1;
  }
  m.setVerticesData('color', cols);
  return m;
}

/** Bake a transform into a primitive (so the part's pivot can sit at a joint). */
export function bake(m: Mesh, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  m.scaling.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.position.set(x, y, z);
  m.bakeCurrentTransformIntoVertices();
  return m;
}

/** One body-part mesh with `n` thin instances (one per character). */
export class PartBatch {
  readonly buf: Float32Array;
  readonly cols: Float32Array;
  constructor(readonly mesh: Mesh, readonly n: number, mat: StandardMaterial) {
    this.buf = new Float32Array(n * 16);
    this.cols = new Float32Array(n * 4).fill(1);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true; // instances are spread over the whole site
    mesh.thinInstanceSetBuffer('matrix', this.buf, 16, false);
    mesh.thinInstanceSetBuffer('color', this.cols, 4, false); // colours are written after creation
  }
  setColour(i: number, c: RGB) {
    this.cols[i * 4] = c[0]; this.cols[i * 4 + 1] = c[1]; this.cols[i * 4 + 2] = c[2]; this.cols[i * 4 + 3] = 1;
  }
  coloursDone() {
    this.mesh.thinInstanceBufferUpdated('color');
  }
  write(i: number, m: Matrix) {
    m.copyToArray(this.buf, i * 16);
  }
  hide(i: number) {
    this.buf.fill(0, i * 16, i * 16 + 16);
  }
  flush() {
    this.mesh.thinInstanceBufferUpdated('matrix');
  }
}

/** Shared matte material for vertex-coloured, instance-tinted characters. */
export function rigMaterial(scene: Scene, name: string, spec = 0.04) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = new Color3(1, 1, 1);
  m.specularColor = new Color3(spec, spec, spec);
  return m;
}

const tq = new Quaternion();
const ts = new Vector3();
const tt = new Vector3();
const tl = Matrix.Identity();

/**
 * out = Local(translate, rotate yaw/pitch/roll, scale) x parent.
 * Rotation order: yaw (y), pitch (x), roll (z), Babylon's convention.
 */
export function joint(out: Matrix, parent: Matrix, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  Quaternion.RotationYawPitchRollToRef(ry, rx, rz, tq);
  ts.set(sx, sy, sz);
  tt.set(x, y, z);
  Matrix.ComposeToRef(ts, tq, tt, tl);
  tl.multiplyToRef(parent, out);
  return out;
}

/** Root matrix: position + heading (+ optional pitch/roll and uniform scale). */
export function rootMatrix(out: Matrix, x: number, y: number, z: number, heading: number, scale = 1, pitch = 0, roll = 0) {
  Quaternion.RotationYawPitchRollToRef(heading, pitch, roll, tq);
  ts.set(scale, scale, scale);
  tt.set(x, y, z);
  return Matrix.ComposeToRef(ts, tq, tt, out);
}

export const damp = (cur: number, target: number, rate: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
export const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Small deterministic random generator. */
export function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
