// Small artefact models (all fictional) built from primitives: the golden llama, the silver moon
// disc, the golden sun disc and the golden condor. Each returns a root node at its base.

import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

let gold: StandardMaterial | null = null;
let silver: StandardMaterial | null = null;
export function goldMaterial(scene: Scene) {
  if (gold && gold.getScene() === scene) return gold;
  gold = new StandardMaterial('relicMat', scene);
  gold.diffuseColor = new Color3(0.85, 0.57, 0.14);
  gold.specularColor = new Color3(1, 0.88, 0.5);
  gold.specularPower = 48;
  gold.emissiveColor = new Color3(0.3, 0.18, 0.02);
  return gold;
}
export function silverMaterial(scene: Scene) {
  if (silver && silver.getScene() === scene) return silver;
  silver = new StandardMaterial('silverMat', scene);
  silver.diffuseColor = new Color3(0.78, 0.8, 0.84);
  silver.specularColor = new Color3(1, 1, 1);
  silver.specularPower = 64;
  silver.emissiveColor = new Color3(0.22, 0.23, 0.27);
  return silver;
}

/** Merge parts into a single mesh under `root` (one draw call per artefact). */
function finish(name: string, root: TransformNode, parts: Mesh[], mat: StandardMaterial) {
  const m = Mesh.MergeMeshes(parts, true, true)!;
  m.name = name + 'Mesh';
  m.material = mat;
  m.parent = root;
  m.isPickable = false;
  return root;
}

export function makeLlama(scene: Scene, name = 'goldenLlama'): TransformNode {
  const root = new TransformNode(name, scene);
  const parts: Mesh[] = [];
  const part = (mesh: Mesh, x: number, y: number, z: number) => { mesh.position.set(x, y, z); parts.push(mesh); return mesh; };
  const body = part(MeshBuilder.CreateCapsule('lBody', { height: 0.3, radius: 0.07 }, scene), 0, 0.2, 0);
  body.rotation.x = Math.PI / 2;
  part(MeshBuilder.CreateCapsule('lNeck', { height: 0.2, radius: 0.035 }, scene), 0, 0.33, 0.11);
  const head = part(MeshBuilder.CreateCapsule('lHead', { height: 0.1, radius: 0.035 }, scene), 0, 0.43, 0.14);
  head.rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) {
    part(MeshBuilder.CreateCylinder('lEar', { height: 0.06, diameterTop: 0, diameterBottom: 0.025, tessellation: 6 }, scene), sx * 0.02, 0.48, 0.12);
    for (const sz of [-1, 1]) part(MeshBuilder.CreateCylinder('lLeg', { height: 0.16, diameter: 0.03, tessellation: 6 }, scene), sx * 0.04, 0.08, sz * 0.09);
  }
  part(MeshBuilder.CreateSphere('lTail', { diameter: 0.05, segments: 6 }, scene), 0, 0.24, -0.16);
  return finish(name, root, parts, goldMaterial(scene));
}

export function makeMoon(scene: Scene, name = 'silverMoon'): TransformNode {
  const root = new TransformNode(name, scene);
  const disc = MeshBuilder.CreateCylinder('mDisc', { height: 0.03, diameter: 0.42, tessellation: 32 }, scene);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = 0.26;
  // raised crescent on the front face
  const path: Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * 0.2 + (i / 24) * Math.PI * 1.6;
    const r = 0.13;
    path.push(new Vector3(Math.cos(a) * r - 0.02, 0.26 + Math.sin(a) * r, 0.02));
  }
  const crescent = MeshBuilder.CreateTube('mCres', { path, radiusFunction: (i) => 0.012 + 0.03 * Math.sin((i / 24) * Math.PI), tessellation: 8, cap: Mesh.CAP_ALL }, scene);
  const stand = MeshBuilder.CreateCylinder('mStand', { height: 0.06, diameterTop: 0.08, diameterBottom: 0.16, tessellation: 12 }, scene);
  stand.position.y = 0.03;
  return finish(name, root, [disc, crescent, stand], silverMaterial(scene));
}

export function makeSun(scene: Scene, name = 'goldenSun'): TransformNode {
  const root = new TransformNode(name, scene);
  const parts: Mesh[] = [];
  const disc = MeshBuilder.CreateCylinder('sDisc', { height: 0.04, diameter: 0.24, tessellation: 28 }, scene);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = 0.28;
  parts.push(disc);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const ray = MeshBuilder.CreateCylinder('sRay', { height: 0.12, diameterTop: 0, diameterBottom: 0.07, tessellation: 4 }, scene);
    ray.rotation.z = -a + Math.PI / 2;
    ray.position.set(Math.cos(a) * 0.17, 0.28 + Math.sin(a) * 0.17, 0);
    parts.push(ray);
  }
  const stand = MeshBuilder.CreateCylinder('sStand', { height: 0.06, diameterTop: 0.08, diameterBottom: 0.16, tessellation: 12 }, scene);
  stand.position.y = 0.03;
  parts.push(stand);
  return finish(name, root, parts, goldMaterial(scene));
}

export function makeCondor(scene: Scene, name = 'goldenCondor'): TransformNode {
  const root = new TransformNode(name, scene);
  const parts: Mesh[] = [];
  const body = MeshBuilder.CreateCapsule('cBody', { height: 0.34, radius: 0.07 }, scene);
  body.rotation.x = Math.PI / 2 - 0.25;
  body.position.set(0, 0.32, 0);
  parts.push(body);
  const ruff = MeshBuilder.CreateTorus('cRuff', { diameter: 0.1, thickness: 0.04, tessellation: 14 }, scene);
  ruff.rotation.x = 1.2;
  ruff.position.set(0, 0.38, 0.13);
  parts.push(ruff);
  const head = MeshBuilder.CreateSphere('cHead', { diameter: 0.07, segments: 8 }, scene);
  head.position.set(0, 0.42, 0.19);
  parts.push(head);
  const beak = MeshBuilder.CreateCylinder('cBeak', { height: 0.06, diameterTop: 0, diameterBottom: 0.03, tessellation: 6 }, scene);
  beak.rotation.x = Math.PI / 2 + 0.4;
  beak.position.set(0, 0.405, 0.24);
  parts.push(beak);
  for (const sx of [-1, 1]) {
    // broad wings, raised and spread, with "fingered" primary feathers
    const wing = MeshBuilder.CreateBox('cWing', { width: 0.36, height: 0.02, depth: 0.16 }, scene);
    wing.rotation.z = sx * 0.35;
    wing.position.set(sx * 0.21, 0.4, 0);
    parts.push(wing);
    for (let f = 0; f < 4; f++) {
      const fe = MeshBuilder.CreateBox('cFeather', { width: 0.09, height: 0.015, depth: 0.03 }, scene);
      fe.rotation.z = sx * (0.45 + f * 0.05);
      fe.rotation.y = sx * (f - 1.5) * 0.18;
      fe.position.set(sx * 0.42, 0.48 + f * 0.003, -0.05 + f * 0.035);
      parts.push(fe);
    }
  }
  const tail = MeshBuilder.CreateBox('cTail', { width: 0.12, height: 0.015, depth: 0.12 }, scene);
  tail.position.set(0, 0.26, -0.2);
  parts.push(tail);
  const stand = MeshBuilder.CreateCylinder('cStand', { height: 0.2, diameterTop: 0.04, diameterBottom: 0.18, tessellation: 12 }, scene);
  stand.position.y = 0.1;
  parts.push(stand);
  return finish(name, root, parts, goldMaterial(scene));
}

export const ARTEFACT_MODELS: Record<string, (scene: Scene, name?: string) => TransformNode> = {
  'golden-llama': makeLlama,
  'silver-moon': makeMoon,
  'golden-sun': makeSun,
  'golden-condor': makeCondor,
};
