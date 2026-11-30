// Milestone E: puzzles 2-4 of the Machu Picchu adventure and the finale.
//
//   2. The Window Stones (Temple of the Three Windows): three clue stones around the Sacred Plaza
//      tell which carved symbol belongs in which window. Reward: the silver moon disc.
//   3. The Shadow of the Sun (Intihuatana): move the sun through the day and the seasons until the
//      pillar's shadow touches three marked stones in order. The shadow is drawn geometry, so it
//      works whatever the scene lighting or the real time. Reward: the golden sun disc.
//   4. The Condor's Niches (Temple of the Condor): return the llama, moon and sun to the niches
//      bearing their signs; a slab slides away from a stairwell to a hidden chamber. Reward: the
//      golden condor, then a short celebratory sequence and free exploration.
//
// All mechanisms, chambers and artefacts are invented for the game (labelled "Story" in game).

import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

import type { Adventure, Interaction } from './adventure';
import { CONDOR, EAST_Y, INTI, WEST_Y, WIN } from '../world/layout';
import { Glyph, GLYPH_NAMES, WINDOW_GLYPHS, drawGlyph, glyphCanvas, paintGlyphCanvas } from './glyphs';
import { ARTEFACTS, WINDOW_CLUES } from './story';
import { ARTEFACT_MODELS, makeCondor, makeMoon, makeSun } from './artefacts';
import type { Box } from '../world/colliders';
import { CamPose, lerpPose, newPose } from '../camera';

export const P2_ID = 'mp-three-windows';
export const P3_ID = 'mp-intihuatana';
export const P4_ID = 'mp-condor';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---- puzzle 2 ----
/** window numbering as seen from inside the temple, facing east: I = left (north) */
const WINDOW_Z = [WIN.zs[2], WIN.zs[1], WIN.zs[0]];
const WINDOW_NAMES = ['Window I (left)', 'Window II (middle)', 'Window III (right)'];
const WIN_SOLUTION = [0, 1, 2]; // star, sun, moon (indices into WINDOW_GLYPHS)
const WIN_START = [3, 0, 3];
const WIN_Y = WEST_Y + WIN.sill + 0.42;
const MOON_SPOT = { x: -27.4, z: 32 };
const CLUE_SPOTS: Record<string, { x: number; z: number; y: number; face: [number, number] }> = {
  'clue-star': { x: -42.45, z: 32, y: WEST_Y + 0.9, face: [1, 0] }, // on the Main Temple altar
  'clue-sun': { x: -33.5, z: 41.7, y: WEST_Y, face: [0, -1] }, // north of the Sacred Plaza
  'clue-moon': { x: -35.4, z: 23.3, y: WEST_Y, face: [0, 1] }, // by the quarry
};

// ---- puzzle 3 ----
export const HOURS = [6, 7.5, 9, 10.5, 12, 13.5, 15, 16.5, 18];
export const SEASONS = [
  { name: 'June solstice · winter', decl: 23.44 },
  { name: 'Equinox · equal day', decl: 0 },
  { name: 'December solstice · summer', decl: -23.44 },
];
/** the three marked stones: [hour index, season index] in the required order */
export const INTI_TARGETS: Array<{ hour: number; season: number; glyph: Glyph; label: string }> = [
  { hour: 1, season: 0, glyph: 'star', label: 'Winter dawn' },
  { hour: 4, season: 1, glyph: 'sun', label: 'Noon of the equal day' },
  { hour: 7, season: 2, glyph: 'moon', label: 'Summer dusk' },
];
const LAT = (-13.16 * Math.PI) / 180;
const INTI_STAND = { x: INTI.x, z: INTI.z - 2.7 };

/** Sun elevation / azimuth (radians; azimuth clockwise from north) and the shadow tip offset. */
export function sunAt(hourIdx: number, seasonIdx: number) {
  const H = ((HOURS[hourIdx] - 12) * 15 * Math.PI) / 180;
  const d = (SEASONS[seasonIdx].decl * Math.PI) / 180;
  const sinEl = Math.sin(LAT) * Math.sin(d) + Math.cos(LAT) * Math.cos(d) * Math.cos(H);
  const el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
  const az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.sin(d) * Math.cos(LAT) - Math.cos(d) * Math.sin(LAT) * Math.cos(H));
  const visible = el > (3 * Math.PI) / 180;
  const L = visible ? Math.min(3.3, 1.35 + 0.95 / Math.tan(el)) : 0;
  // shadow points away from the sun (x = east, z = north)
  return { el, az, visible, len: L, tx: -Math.sin(az) * L, tz: -Math.cos(az) * L };
}

// ---- puzzle 4 ----
const NICHE_GLYPHS: Glyph[] = ['sun', 'llama', 'moon'];
const NICHE_NAMES = ['South niche', 'Middle niche', 'North niche'];
const NICHE_SOLUTION = ['golden-sun', 'golden-llama', 'silver-moon'];
const PLACEABLE = ['golden-llama', 'silver-moon', 'golden-sun'];
const CONDOR_RELIC = { x: 33.75, z: CONDOR.room.z1 - 1.0, y: CONDOR.room.floor + 0.95 };

type Active = 'none' | 'windows' | 'inti' | 'niches';

function stoneTexture(scene: Scene, name: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, bg = '#9a9384') {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const c = t.getContext() as unknown as CanvasRenderingContext2D;
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  let seed = name.length * 977;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < (w * h) / 90; i++) {
    const v = 120 + Math.floor(rnd() * 60);
    c.fillStyle = `rgba(${v},${v - 5},${v - 14},0.45)`;
    c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  draw(c);
  t.update();
  return t;
}

/** Carved relief: a darker groove with a light lower edge. */
function carve(c: CanvasRenderingContext2D, g: Glyph, x: number, y: number, size: number) {
  drawGlyph(c, g, x + size * 0.025, y + size * 0.025, size, 'rgba(235,225,200,0.45)');
  drawGlyph(c, g, x, y, size, 'rgba(45,38,28,0.88)');
}
function notches(c: CanvasRenderingContext2D, n: number, cx: number, cy: number, h: number, gap: number) {
  for (let i = 0; i < n; i++) {
    const x = cx + (i - (n - 1) / 2) * gap;
    c.fillStyle = 'rgba(235,225,200,0.45)';
    c.fillRect(x - h * 0.07 + 2, cy - h / 2 + 2, h * 0.14, h);
    c.fillStyle = 'rgba(45,38,28,0.9)';
    c.fillRect(x - h * 0.07, cy - h / 2, h * 0.14, h);
  }
}

/** Plane facing horizontal direction (dx, dz). */
function facingPlane(scene: Scene, name: string, w: number, h: number, mat: StandardMaterial, x: number, y: number, z: number, dx: number, dz: number) {
  const p = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
  p.material = mat;
  p.position.set(x, y, z);
  p.rotation.y = Math.atan2(-dx, -dz);
  p.isPickable = false;
  return p;
}

function decalMat(scene: Scene, name: string, tex: DynamicTexture) {
  const m = new StandardMaterial(name, scene);
  m.diffuseTexture = tex;
  m.specularColor = new Color3(0.04, 0.04, 0.04);
  m.zOffset = -2;
  return m;
}

export class Quests {
  active: Active = 'none';
  private scene: Scene;
  // puzzle 2
  private winState = [...WIN_START];
  private winNodes: TransformNode[] = [];
  private winAngle = [0, 0, 0];
  private winGlow: StandardMaterial[] = [];
  private clueMats: Record<string, StandardMaterial> = {};
  private pedestal: Mesh;
  private moon: TransformNode;
  private moonRise = -1;
  private solvedGlow = -1;
  // puzzle 3
  private hour = 4;
  private season = 1;
  private lit = 0;
  private shadow: Mesh;
  private shadowTip = new Vector3();
  private sunBall: Mesh;
  private markerMats: StandardMaterial[] = [];
  private markerPos: Array<{ x: number; z: number }> = [];
  private sunDisc: TransformNode;
  private sunRise = -1;
  private beam: Mesh;
  // puzzle 4
  private nicheModels: TransformNode[][] = [];
  private lid: Mesh;
  private lidBox: Box | null = null;
  private lidAnim = -1;
  private condor: TransformNode;
  private chamberFlames: Mesh[] = [];
  // finale
  private finale = -1;
  private fromPose = newPose();
  private toPose = newPose();
  private outPose = newPose();
  private panelPose: CamPose = newPose();
  /** called when the finale wants condors to fly past (fauna) */
  onFinaleStart: (() => void) | null = null;

  constructor(private adv: Adventure) {
    this.scene = adv.d.scene;
    const s = adv.save;
    this.buildWindows();
    this.pedestal = this.buildPedestal();
    this.moon = makeMoon(this.scene);
    this.moon.position.set(MOON_SPOT.x, WEST_Y + 1.0, MOON_SPOT.z);
    this.moon.rotation.y = -Math.PI / 2;
    this.buildClueStones();
    const inti = this.buildInti();
    this.shadow = inti.shadow;
    this.sunBall = inti.sun;
    this.beam = inti.beam;
    this.sunDisc = makeSun(this.scene);
    this.sunDisc.position.set(INTI.x, INTI.top + 0.7, INTI.z - 1.25);
    this.lid = this.buildNiches();
    this.condor = makeCondor(this.scene);
    this.condor.position.set(CONDOR_RELIC.x, CONDOR_RELIC.y, CONDOR_RELIC.z);
    this.condor.rotation.y = Math.PI;
    this.condor.scaling.setAll(1.5);
    this.buildChamberDecor();

    // ---- restore persisted state ----
    const solved = (id: string) => s.puzzles.includes(id);
    const has = (id: string) => s.artefacts.includes(id);
    if (solved(P2_ID)) this.winState = [...WIN_SOLUTION];
    this.winNodes.forEach((n, i) => { this.winAngle[i] = this.faceAngle(this.winState[i]); n.rotation.y = this.winAngle[i]; });
    this.moon.setEnabled(solved(P2_ID) && !has('silver-moon'));
    if (solved(P3_ID)) { this.lit = 3; this.hour = INTI_TARGETS[2].hour; this.season = INTI_TARGETS[2].season; }
    this.markerMats.forEach((m, i) => this.setMarkerLit(m, i < this.lit));
    this.sunDisc.setEnabled(solved(P3_ID) && !has('golden-sun'));
    this.updateShadow();
    // sanitise niche placements from older / inconsistent saves: owned treasures, each at most once
    s.niches = s.niches.map((id, i) => (id && PLACEABLE.includes(id) && has(id) && s.niches.indexOf(id) === i ? id : ''));
    this.showNiches();
    if (solved(P4_ID)) this.openLidInstant();
    this.condor.setEnabled(!has('golden-condor'));
    this.setChamberLit(solved(P4_ID));
  }

  // =====================================================================
  // Puzzle 2: the window stones
  // =====================================================================

  /** Rotation that turns symbol `g` (face g) to look west, into the temple. */
  private faceAngle(g: number) {
    return -Math.PI / 2 - g * (Math.PI / 2);
  }

  private buildWindows() {
    const scene = this.scene;
    const mats = WINDOW_GLYPHS.map((g, i) => {
      const m = decalMat(scene, 'winGlyph' + i, stoneTexture(scene, 'winGlyphTex' + i, 256, 256, (c) => {
        c.strokeStyle = 'rgba(50,42,30,0.6)';
        c.lineWidth = 10;
        c.strokeRect(10, 10, 236, 236);
        carve(c, g, 128, 128, 180);
      }, '#a39b8b'));
      this.winGlow.push(m);
      return m;
    });
    const core = new StandardMaterial('winCore', scene);
    core.diffuseColor = new Color3(0.58, 0.55, 0.5);
    core.specularColor = new Color3(0.03, 0.03, 0.03);
    // notch marks carved into the inner face of the lintel above each window
    const notchMats = [1, 2, 3].map((n) => decalMat(scene, 'notch' + n, stoneTexture(scene, 'notchTex' + n, 256, 128, (c) => notches(c, n, 128, 64, 84, 46), '#b0a894')));
    WINDOW_Z.forEach((z, i) => {
      const node = new TransformNode('winStone' + i, scene);
      node.position.set(WIN.wx, WIN_Y, z);
      const box = MeshBuilder.CreateBox('winStoneCore' + i, { size: 0.76 }, scene);
      box.parent = node;
      box.material = core;
      box.isPickable = false;
      for (let f = 0; f < 4; f++) {
        const th = (f * Math.PI) / 2;
        const p = MeshBuilder.CreatePlane('winFace' + i + f, { size: 0.72 }, scene);
        p.parent = node;
        p.position.set(Math.sin(th) * 0.385, 0, Math.cos(th) * 0.385);
        p.rotation.y = th + Math.PI;
        p.material = mats[f];
        p.isPickable = false;
      }
      this.winNodes.push(node);
      // lintel notches: the lintel's inner (west) face
      const d = facingPlane(scene, 'notchMark' + i, 0.9, 0.45, notchMats[i], WIN.wx - 0.55 + 0.02, WEST_Y + WIN.top + 0.5, z, -1, 0);
      d.isPickable = false;
    });
  }

  private buildPedestal() {
    const scene = this.scene;
    const p = MeshBuilder.CreateCylinder('moonPedestal', { height: 1.9, diameterTop: 0.55, diameterBottom: 0.7, tessellation: 10 }, scene);
    p.material = this.adv.d.site.builder.mats.fine;
    p.position.set(MOON_SPOT.x, 0, MOON_SPOT.z);
    p.isPickable = false;
    // centre height when fully raised (top 0.9 m above the temple floor)
    p.metadata = { raisedY: WEST_Y + 0.9 - 0.95 };
    p.position.y = -10; // hidden in the ground until the puzzle is solved
    return p;
  }

  private buildClueStones() {
    const scene = this.scene;
    for (const clue of WINDOW_CLUES) {
      const sp = CLUE_SPOTS[clue.id];
      const [fx, fz] = sp.face;
      const stele = MeshBuilder.CreateBox('clueStone', { width: 0.6, height: 0.85, depth: 0.24 }, scene);
      stele.material = this.adv.d.site.builder.mats.fine;
      stele.position.set(sp.x - fx * 0.02, sp.y + 0.42, sp.z - fz * 0.02);
      stele.rotation.y = Math.atan2(-fx, -fz);
      stele.isPickable = false;
      stele.receiveShadows = true;
      this.adv.d.env.shadows?.addShadowCaster(stele, false);
      this.adv.d.world.addBox(sp.x, sp.z, fx ? 0.24 : 0.6, fx ? 0.6 : 0.24, sp.y - 0.2, sp.y + 0.85, 0);
      const tex = stoneTexture(scene, 'clueTex' + clue.id, 192, 272, (c) => {
        notches(c, clue.window + 1, 96, 46, 54, 30);
        carve(c, clue.glyph, 96, 172, 150);
      }, '#aaa290');
      const m = decalMat(scene, 'clueMat' + clue.id, tex);
      this.clueMats[clue.id] = m;
      facingPlane(scene, 'clueFace', 0.52, 0.74, m, sp.x + fx * 0.105, sp.y + 0.43, sp.z + fz * 0.105, fx, fz);
    }
  }

  openWindows() {
    const s = this.adv.save;
    if (s.puzzles.includes(P2_ID)) return;
    if (s.objective === 'p2go') this.adv.setObjective('p2');
    this.beginPanel('windows', 'The Window Stones');
    this.panelPose.target.set(WIN.wx, WIN_Y - 0.1, 32);
    this.panelPose.alpha = Math.PI;
    this.panelPose.beta = 1.45;
    this.panelPose.radius = 5.2;
    this.adv.d.player.heading = Math.PI / 2;
    this.renderWindows();
  }

  private renderWindows() {
    const s = this.adv.save;
    const clues = WINDOW_CLUES.filter((c) => s.clues.includes(c.id));
    $('pz-hint').innerHTML = clues.length
      ? `Clue stones read (${clues.length}/3): ${clues.map((c) => `<b>${esc(c.text)}</b>`).join(' ')}`
      : 'Each window holds a carved stone. Clue stones around the Sacred Plaza tell which symbol belongs where: look for notches.';
    const rows = this.rows(3, (i) => `${WINDOW_NAMES[i]}: ${GLYPH_NAMES[WINDOW_GLYPHS[this.winState[i]]]}`,
      (i) => WINDOW_GLYPHS[this.winState[i]], (i, dir) => this.turnWindow(i, dir));
    void rows;
  }

  turnWindow(i: number, dir: number) {
    const s = this.adv.save;
    if (s.puzzles.includes(P2_ID) || this.active !== 'windows') return;
    this.winState[i] = (this.winState[i] + dir + 4) % 4;
    this.winAngle[i] -= dir * (Math.PI / 2);
    this.adv.d.audio.stoneTurn();
    this.renderWindows();
    if (this.winState.every((w, j) => w === WIN_SOLUTION[j])) this.solveWindows();
  }

  private solveWindows() {
    const s = this.adv.save;
    s.puzzles.push(P2_ID);
    s.checkpoint = 'windows';
    $('pz-status').textContent = 'The three stones lock together. Behind you, something rises from the floor…';
    this.adv.d.audio.unlock();
    this.solvedGlow = 0;
    this.moonRise = 0;
    this.moon.setEnabled(true);
    this.adv.unlockNote('Sun, moon and stars');
    this.adv.persist();
    setTimeout(() => { if (this.active === 'windows') this.closePanel(); this.adv.toast('📖 Journal updated: The Window Stones solved'); }, 2600);
  }

  readClue(id: string) {
    const s = this.adv.save;
    const clue = WINDOW_CLUES.find((c) => c.id === id)!;
    if (!s.clues.includes(id)) {
      s.clues.push(id);
      this.adv.d.audio.chime();
      this.adv.toast(`Clue stone (${s.clues.length}/3): ${clue.text}`, 'clue');
      if (s.objective === 'p2go') this.adv.setObjective('p2');
      this.adv.persist();
    } else {
      this.adv.toast(`Clue stone: ${clue.text}`, 'clue');
    }
  }

  // =====================================================================
  // Puzzle 3: the shadow of the Intihuatana
  // =====================================================================

  private buildInti() {
    const scene = this.scene;
    const top = INTI.top + 0.03;
    // shadow: a soft dark strip lying on the platform, pivoting at the pillar
    const st = new DynamicTexture('shadowTex', { width: 64, height: 256 }, scene, false);
    const c = st.getContext() as unknown as CanvasRenderingContext2D;
    c.clearRect(0, 0, 64, 256);
    const grd = c.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, 'rgba(0,0,0,0.75)');
    grd.addColorStop(0.85, 'rgba(0,0,0,0.6)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grd;
    c.beginPath();
    c.moveTo(4, 256); c.lineTo(60, 256); c.lineTo(46, 0); c.lineTo(18, 0); c.closePath();
    c.fill();
    st.hasAlpha = true;
    st.update();
    const sm = new StandardMaterial('shadowMat', scene);
    sm.diffuseTexture = st;
    sm.opacityTexture = st;
    sm.diffuseColor = Color3.Black();
    sm.specularColor = Color3.Black();
    sm.disableLighting = true;
    sm.backFaceCulling = false;
    sm.zOffset = -3;
    const shadow = MeshBuilder.CreatePlane('intiShadow', { width: 0.42, height: 1 }, scene);
    shadow.position.y = 0.5;
    shadow.bakeCurrentTransformIntoVertices();
    shadow.rotation.x = Math.PI / 2;
    shadow.bakeCurrentTransformIntoVertices();
    shadow.material = sm;
    shadow.position.set(INTI.x, top, INTI.z);
    shadow.isPickable = false;

    // the three marked stones, flush with the platform
    INTI_TARGETS.forEach((t, i) => {
      const sun = sunAt(t.hour, t.season);
      const x = INTI.x + sun.tx;
      const z = INTI.z + sun.tz;
      this.markerPos.push({ x, z });
      const tex = stoneTexture(scene, 'markerTex' + i, 128, 128, (cc) => {
        cc.strokeStyle = 'rgba(50,42,30,0.7)';
        cc.lineWidth = 8;
        cc.beginPath(); cc.arc(64, 64, 58, 0, Math.PI * 2); cc.stroke();
        carve(cc, t.glyph, 64, 64, 86);
      }, '#b5ad99');
      const m = decalMat(scene, 'markerMat' + i, tex);
      this.markerMats.push(m);
      const disc = MeshBuilder.CreateCylinder('intiMarker' + i, { height: 0.1, diameter: 0.5, tessellation: 20 }, scene);
      disc.position.set(x, INTI.top + 0.01, z);
      disc.rotation.y = Math.PI;
      disc.material = m;
      disc.isPickable = false;
    });
    // clue tablet at the top of the stairs (faces south, towards the arriving explorer)
    const tablet = stoneTexture(scene, 'intiTablet', 256, 256, (cc) => {
      INTI_TARGETS.forEach((t, i) => {
        const y = 50 + i * 78;
        carve(cc, t.glyph, 56, y, 62);
        cc.fillStyle = 'rgba(45,38,28,0.9)';
        cc.font = 'bold 26px Georgia, serif';
        cc.fillText(String(i + 1), 106, y + 9);
      });
      cc.strokeStyle = 'rgba(45,38,28,0.6)';
      cc.lineWidth = 6;
      cc.beginPath(); cc.moveTo(160, 30); cc.lineTo(160, 226); cc.stroke();
      // tiny sun path pictogram: rise, noon, set
      cc.beginPath(); cc.arc(208, 150, 34, Math.PI, 0); cc.stroke();
      drawGlyph(cc, 'sun', 208, 110, 30, 'rgba(45,38,28,0.9)');
    }, '#aaa290');
    const tm = decalMat(scene, 'intiTabletMat', tablet);
    const tb = MeshBuilder.CreateBox('intiTabletStone', { width: 0.7, height: 0.75, depth: 0.2 }, scene);
    tb.material = this.adv.d.site.builder.mats.fine;
    tb.position.set(INTI.x + 2.6, INTI.top + 0.37, INTI.z - 3.25);
    tb.isPickable = false;
    this.adv.d.world.addBox(INTI.x + 2.6, INTI.z - 3.25, 0.7, 0.2, INTI.top - 0.2, INTI.top + 0.75, 0);
    facingPlane(scene, 'intiTablet', 0.62, 0.66, tm, INTI.x + 2.6, INTI.top + 0.38, INTI.z - 3.25 - 0.105, 0, -1);

    // the sun: shown in the sky over the platform while the puzzle panel is open
    const sunTex = new DynamicTexture('intiSunTex', 128, scene, false);
    const sc = sunTex.getContext() as unknown as CanvasRenderingContext2D;
    const g2 = sc.createRadialGradient(64, 64, 0, 64, 64, 64);
    g2.addColorStop(0, 'rgba(255,252,230,1)');
    g2.addColorStop(0.3, 'rgba(255,225,140,0.95)');
    g2.addColorStop(1, 'rgba(255,190,60,0)');
    sc.fillStyle = g2;
    sc.fillRect(0, 0, 128, 128);
    sunTex.hasAlpha = true;
    sunTex.update();
    const sunM = new StandardMaterial('intiSunMat', scene);
    sunM.diffuseTexture = sunTex;
    sunM.opacityTexture = sunTex;
    sunM.emissiveColor = new Color3(1, 0.9, 0.6);
    sunM.disableLighting = true;
    sunM.alphaMode = 1;
    sunM.fogEnabled = false;
    const sun = MeshBuilder.CreatePlane('intiSun', { size: 1.6 }, scene);
    sun.billboardMode = Mesh.BILLBOARDMODE_ALL;
    sun.material = sunM;
    sun.isPickable = false;
    sun.setEnabled(false);
    // light beam that falls on the stone when solved
    const beamM = new StandardMaterial('intiBeamMat', scene);
    beamM.diffuseTexture = sunTex;
    beamM.opacityTexture = sunTex;
    beamM.emissiveColor = new Color3(1, 0.85, 0.5);
    beamM.disableLighting = true;
    beamM.alphaMode = 1;
    beamM.backFaceCulling = false;
    const beam = MeshBuilder.CreateCylinder('intiBeam', { height: 14, diameterTop: 2.4, diameterBottom: 0.8, tessellation: 12, cap: Mesh.NO_CAP }, scene);
    beam.position.set(INTI.x, INTI.top + 7, INTI.z);
    beam.material = beamM;
    beam.isPickable = false;
    beam.setEnabled(false);
    return { shadow, sun, beam };
  }

  private setMarkerLit(m: StandardMaterial, on: boolean) {
    m.emissiveColor.set(on ? 0.75 : 0, on ? 0.5 : 0, on ? 0.12 : 0);
  }

  private updateShadow() {
    const sun = sunAt(this.hour, this.season);
    this.shadow.setEnabled(sun.visible);
    this.shadow.rotation.y = Math.atan2(sun.tx, sun.tz);
    this.shadow.scaling.z = Math.max(0.01, sun.len);
    this.shadowTip.set(INTI.x + sun.tx, INTI.top, INTI.z + sun.tz);
    // sun in the sky, 9 m from the stone
    const R = 9;
    this.sunBall.position.set(
      INTI.x + Math.sin(sun.az) * Math.cos(sun.el) * R,
      INTI.top + 1.5 + Math.sin(Math.max(0.02, sun.el)) * R,
      INTI.z + Math.cos(sun.az) * Math.cos(sun.el) * R,
    );
    return sun;
  }

  openInti() {
    const s = this.adv.save;
    if (s.puzzles.includes(P3_ID)) return;
    if (s.objective === 'p3go') this.adv.setObjective('p3');
    this.beginPanel('inti', 'The Shadow of the Sun');
    this.panelPose.target.set(INTI.x, INTI.top + 1.2, INTI.z + 0.2);
    this.panelPose.alpha = -Math.PI / 2 + 0.35;
    this.panelPose.beta = 0.78;
    this.panelPose.radius = 10.5;
    this.sunBall.setEnabled(true);
    this.renderInti();
  }

  private renderInti() {
    $('pz-hint').innerHTML = 'Move the sun through the day and the seasons. The shadow must touch the marked stones in order: '
      + INTI_TARGETS.map((t, i) => `<b>${i < this.lit ? '✓ ' : ''}${esc(t.label)}</b>`).join(' → ');
    const box = $('pz-wheels');
    box.innerHTML = '';
    const mk = (label: string, value: string, onPrev: () => void, onNext: () => void) => {
      const row = document.createElement('div');
      row.className = 'wheel-row';
      const lbl = document.createElement('span');
      lbl.className = 'lbl';
      lbl.textContent = label;
      const prev = document.createElement('button');
      prev.className = 'wheel-btn'; prev.textContent = '◀'; prev.setAttribute('aria-label', `${label}: earlier`);
      const val = document.createElement('span');
      val.className = 'val';
      val.textContent = value;
      const next = document.createElement('button');
      next.className = 'wheel-btn'; next.textContent = '▶'; next.setAttribute('aria-label', `${label}: later`);
      prev.addEventListener('click', onPrev);
      next.addEventListener('click', onNext);
      row.append(lbl, prev, val, next);
      box.appendChild(row);
    };
    const h = HOURS[this.hour];
    const hh = `${Math.floor(h)}:${h % 1 ? '30' : '00'}`;
    mk('Time of day', hh, () => this.setSun(this.hour - 1, this.season), () => this.setSun(this.hour + 1, this.season));
    mk('Season', SEASONS[this.season].name, () => this.setSun(this.hour, this.season - 1), () => this.setSun(this.hour, this.season + 1));
  }

  /** Change the sun (clamped). Exposed for tests. */
  setSun(hour: number, season: number) {
    if (this.active !== 'inti' || this.adv.save.puzzles.includes(P3_ID)) return;
    this.hour = Math.max(0, Math.min(HOURS.length - 1, hour));
    this.season = Math.max(0, Math.min(SEASONS.length - 1, season));
    this.adv.d.audio.click();
    const sun = this.updateShadow();
    let status = sun.visible ? '' : 'The sun is on the horizon: there is no shadow to read.';
    // does the shadow tip rest on a marked stone?
    const hit = this.markerPos.findIndex((m) => Math.hypot(m.x - this.shadowTip.x, m.z - this.shadowTip.z) < 0.25);
    if (sun.visible && hit >= 0) {
      if (hit < this.lit) status = 'This stone is already lit.';
      else if (hit === this.lit) {
        this.lit++;
        this.setMarkerLit(this.markerMats[hit], true);
        this.adv.d.audio.chime();
        status = `The ${GLYPH_NAMES[INTI_TARGETS[hit].glyph].toLowerCase()} stone glows!`;
        if (this.lit === 3) { this.renderInti(); this.solveInti(); return; }
      } else {
        status = this.lit === 0 ? 'The stone stays dark. The day must begin at dawn.' : 'The stone stays dark. Keep the order of the marks.';
      }
    }
    this.renderInti();
    $('pz-status').textContent = status;
  }

  private solveInti() {
    const s = this.adv.save;
    s.puzzles.push(P3_ID);
    s.checkpoint = 'inti';
    $('pz-status').textContent = 'All three stones blaze with light. A beam of sunlight falls on the Intihuatana…';
    this.adv.d.audio.unlock();
    this.beam.setEnabled(true);
    this.sunRise = 0;
    this.sunDisc.setEnabled(true);
    this.adv.persist();
    setTimeout(() => { if (this.active === 'inti') this.closePanel(); this.adv.toast('📖 Journal updated: The Shadow of the Sun solved'); }, 2800);
  }

  // =====================================================================
  // Puzzle 4: the condor's niches, the lid and the hidden chamber
  // =====================================================================

  private buildNiches(): Mesh {
    const scene = this.scene;
    const n = CONDOR.niche;
    const signMats = NICHE_GLYPHS.map((g, i) => decalMat(scene, 'nicheSign' + i, stoneTexture(scene, 'nicheSignTex' + i, 192, 192, (c) => carve(c, g, 96, 96, 150), '#b0a894')));
    n.zs.forEach((z, i) => {
      // carved sign on the lintel above the niche (east face)
      facingPlane(scene, 'nicheSign' + i, 0.6, 0.6, signMats[i], n.x + 0.015, EAST_Y + 2.52, z, 1, 0);
      // a dark recess panel at the back of the niche
      const models: TransformNode[] = [];
      for (const id of PLACEABLE) {
        const m = ARTEFACT_MODELS[id](scene, `niche${i}-${id}`);
        m.position.set(n.x - 0.2, EAST_Y + 0.75, z);
        m.rotation.y = -Math.PI / 2;
        m.scaling.setAll(1.25);
        m.setEnabled(false);
        models.push(m);
      }
      this.nicheModels.push(models);
    });
    const shade = new StandardMaterial('nicheShade', scene);
    shade.diffuseColor = new Color3(0.12, 0.1, 0.08);
    shade.specularColor = Color3.Black();
    for (const z of n.zs) {
      const p = MeshBuilder.CreatePlane('nicheBack', { width: 0.8, height: 1.25 }, scene);
      p.position.set(n.x - 0.38, EAST_Y + 1.4, z);
      p.rotation.y = -Math.PI / 2;
      p.material = shade;
      p.isPickable = false;
    }
    // the lid: a carved slab over the stairwell, with a condor relief
    const W = CONDOR.well;
    const lid = MeshBuilder.CreateBox('condorLid', { width: W.w + 0.36, height: 0.22, depth: W.zBottom - W.zTop + 0.36, wrap: true }, scene);
    lid.material = this.adv.d.site.builder.mats.fine;
    lid.position.set(W.x, EAST_Y + 0.02 + 0.11, (W.zTop + W.zBottom) / 2);
    lid.receiveShadows = true;
    lid.isPickable = false;
    this.adv.d.env.shadows?.addShadowCaster(lid, false);
    const relief = decalMat(scene, 'lidRelief', stoneTexture(scene, 'lidReliefTex', 256, 256, (c) => carve(c, 'condor', 128, 128, 220), '#a39b8b'));
    const plate = MeshBuilder.CreatePlane('lidPlate', { size: 1.4 }, scene);
    plate.parent = lid;
    plate.position.y = 0.115;
    plate.rotation.x = Math.PI / 2;
    plate.material = relief;
    plate.isPickable = false;
    this.lidBox = this.adv.d.world.addBox(W.x, (W.zTop + W.zBottom) / 2, W.w + 0.36, W.zBottom - W.zTop + 0.36, EAST_Y - 0.4, EAST_Y + 0.24, 0);
    return lid;
  }

  private showNiches() {
    const placed = this.adv.save.niches;
    this.nicheModels.forEach((models, i) => models.forEach((m, j) => m.setEnabled(placed[i] === PLACEABLE[j])));
  }

  openNiches() {
    const s = this.adv.save;
    if (s.puzzles.includes(P4_ID)) return;
    const owned = PLACEABLE.filter((id) => s.artefacts.includes(id));
    if (owned.length < 3) {
      this.adv.toast('Three niches, each carved with a sign. You do not yet carry all three treasures.');
      return;
    }
    if (s.objective === 'p4go') this.adv.setObjective('p4');
    this.beginPanel('niches', 'The Condor\'s Niches');
    this.panelPose.target.set(CONDOR.niche.x, EAST_Y + 1.5, -18);
    this.panelPose.alpha = 0;
    this.panelPose.beta = 1.42;
    this.panelPose.radius = 5.6;
    this.adv.d.player.heading = -Math.PI / 2;
    this.renderNiches();
  }

  private renderNiches() {
    $('pz-hint').innerHTML = 'Each niche bears a carved sign. Place each treasure in its own niche.';
    const s = this.adv.save;
    this.rows(3, (i) => `${NICHE_NAMES[i]}: ${s.niches[i] ? ARTEFACTS[s.niches[i]].name : 'empty'}`,
      (i) => NICHE_GLYPHS[i], (i, dir) => this.cycleNiche(i, dir));
  }

  /**
   * Put the next / previous treasure into niche i. Only treasures that are not already standing
   * in another niche are offered, so placing one never removes another (Milestone E defect: the
   * old cycle passed through - and took - treasures placed elsewhere). Every change is saved.
   */
  cycleNiche(i: number, dir: number) {
    const s = this.adv.save;
    if (s.puzzles.includes(P4_ID) || this.active !== 'niches') return;
    const free = PLACEABLE.filter((id) => s.artefacts.includes(id) && (s.niches[i] === id || !s.niches.some((x, j) => j !== i && x === id)));
    const opts = ['', ...free];
    let k = opts.indexOf(s.niches[i]);
    if (k < 0) k = 0;
    k = (k + dir + opts.length) % opts.length;
    s.niches[i] = opts[k];
    this.adv.d.audio.click();
    this.showNiches();
    this.renderNiches();
    this.adv.persist();
    if (NICHE_SOLUTION.every((sol, j) => s.niches[j] === sol)) this.solveNiches();
    else if (s.niches.every((x) => x)) $('pz-status').textContent = 'Nothing happens. Do the treasures match the signs? Take one out to swap it.';
    else if (opts.length === 1) $('pz-status').textContent = 'All your treasures are already in niches. Empty a niche first to move one.';
    else $('pz-status').textContent = '';
  }

  private solveNiches() {
    const s = this.adv.save;
    s.puzzles.push(P4_ID);
    s.checkpoint = 'condor';
    this.adv.setObjective('p4in');
    $('pz-status').textContent = 'The treasures glow in their niches. By the condor\'s head, a great slab begins to move…';
    this.adv.d.audio.unlock();
    this.openLid();
    this.setChamberLit(true);
    this.adv.persist();
    setTimeout(() => { if (this.active === 'niches') this.closePanel(); this.adv.toast('📖 Journal updated: The Condor\'s Niches solved'); }, 2600);
  }

  private openLid() {
    if (this.lidBox) { this.adv.d.world.removeBox(this.lidBox); this.lidBox = null; }
    this.lidAnim = 0;
  }

  private openLidInstant() {
    if (this.lidBox) { this.adv.d.world.removeBox(this.lidBox); this.lidBox = null; }
    this.lid.position.z = (CONDOR.well.zTop + CONDOR.well.zBottom) / 2 + 5.2;
  }

  private buildChamberDecor() {
    const scene = this.scene;
    const R = CONDOR.room;
    // ceiling slab under the lawn: shades the room from the sun (the lawn layer does not cast shadows)
    const ceil = MeshBuilder.CreateBox('condorCeiling', { width: R.x1 - R.x0 + 1.4, height: 0.3, depth: R.z1 - R.z0 + 1.4 }, scene);
    ceil.position.set((R.x0 + R.x1) / 2, R.ceil - 0.15, (R.z0 + R.z1) / 2);
    ceil.material = this.adv.d.site.builder.mats.fine;
    ceil.isPickable = false;
    this.adv.d.env.shadows?.addShadowCaster(ceil, false);
    // condor relief on the back wall
    const relief = decalMat(scene, 'condorMural', stoneTexture(scene, 'condorMuralTex', 512, 256, (c) => {
      carve(c, 'condor', 256, 128, 230);
      for (const x of [70, 442]) carve(c, 'sun', x, 128, 90);
    }, '#a8a08c'));
    relief.emissiveColor = new Color3(0.06, 0.04, 0.02);
    facingPlane(scene, 'condorMural', 3.6, 1.8, relief, 33.75, R.floor + 2.1, R.z1 - 0.01, 0, -1);
    // torches either side of the altar
    const ft = new DynamicTexture('cFlameTex', { width: 64, height: 128 }, scene, false);
    const fc = ft.getContext() as unknown as CanvasRenderingContext2D;
    const grd = fc.createRadialGradient(32, 92, 2, 32, 80, 60);
    grd.addColorStop(0, 'rgba(255,250,210,1)');
    grd.addColorStop(0.25, 'rgba(255,200,80,0.95)');
    grd.addColorStop(0.6, 'rgba(240,110,20,0.6)');
    grd.addColorStop(1, 'rgba(200,60,10,0)');
    fc.fillStyle = grd;
    fc.beginPath(); fc.moveTo(32, 2); fc.quadraticCurveTo(62, 80, 40, 124); fc.lineTo(24, 124); fc.quadraticCurveTo(2, 80, 32, 2); fc.fill();
    ft.hasAlpha = true;
    ft.update();
    const fm = new StandardMaterial('cFlameMat', scene);
    fm.diffuseTexture = ft;
    fm.opacityTexture = ft;
    fm.emissiveColor = new Color3(1, 0.75, 0.4);
    fm.disableLighting = true;
    fm.backFaceCulling = false;
    fm.alphaMode = 1;
    const bronze = new StandardMaterial('cBronze', scene);
    bronze.diffuseColor = new Color3(0.45, 0.3, 0.14);
    for (const x of [31.6, 35.9]) {
      const h = MeshBuilder.CreateCylinder('cTorch', { height: 0.45, diameterTop: 0.15, diameterBottom: 0.06, tessellation: 8 }, scene);
      h.position.set(x, R.floor + 1.5, R.z1 - 0.3);
      h.material = bronze;
      h.isPickable = false;
      const f = MeshBuilder.CreatePlane('cFlame', { width: 0.34, height: 0.58 }, scene);
      f.position.set(x, R.floor + 1.95, R.z1 - 0.32);
      f.billboardMode = Mesh.BILLBOARDMODE_Y;
      f.material = fm;
      f.isPickable = false;
      this.chamberFlames.push(f);
    }
  }

  private setChamberLit(on: boolean) {
    for (const f of this.chamberFlames) f.setEnabled(on);
  }

  // =====================================================================
  // Treasures
  // =====================================================================

  private take(id: string, node: TransformNode, value: number, next: string) {
    const s = this.adv.save;
    if (s.artefacts.includes(id)) return;
    s.artefacts.push(id);
    s.gold += value;
    node.setEnabled(false);
    const p = node.getAbsolutePosition();
    this.adv.burst(p.x, p.y + 0.3, p.z, 50);
    this.adv.d.audio.treasure();
    this.adv.toast(`${ARTEFACTS[id].name}! +${value} gold`, 'gold');
    this.adv.setObjective(next);
    this.adv.refreshHud(true);
    this.adv.persist();
  }

  // =====================================================================
  // Finale: the camera soars out over the city with the condors
  // =====================================================================

  get finaleActive() {
    return this.finale >= 0;
  }

  private startFinale() {
    const s = this.adv.save;
    s.flags.complete = true;
    if (!s.discovered.includes('note:Adventure complete')) s.discovered.push('note:Adventure complete');
    this.adv.setObjective('complete');
    this.adv.persist();
    this.finale = 0;
    this.adv.setModal('cinematic');
    this.adv.d.camera.getPose(this.fromPose);
    this.adv.d.camera.pose = this.outPose;
    this.adv.d.audio.fanfare();
    const els = { title: $('era-title'), year: $('era-year'), name: $('era-name') };
    els.year.textContent = 'Machu Picchu';
    els.name.textContent = 'Adventure complete';
    els.title.style.opacity = '0';
    els.title.hidden = false;
    $('era-skip').hidden = false;
    this.onFinaleStart?.();
  }

  skipFinale() {
    if (this.finale >= 0) this.finale = Math.max(this.finale, FINALE_SECONDS);
  }

  private updateFinale(dt: number) {
    if (this.finale < 0) return;
    this.finale += dt;
    const t = this.finale;
    const to = this.toPose;
    to.target.set(14, 6, -8);
    to.alpha = -2.2 + t * 0.045;
    to.beta = 1.12;
    to.radius = 95 - t * 2;
    lerpPose(this.fromPose, to, smooth(t / 3.2), this.outPose);
    this.adv.shadowFocus = this.outPose.target;
    const title = $('era-title');
    title.style.opacity = (smooth((t - 2.2) / 0.8) * (1 - smooth((t - FINALE_SECONDS + 0.8) / 0.8))).toFixed(2);
    if (t >= FINALE_SECONDS) this.endFinale();
  }

  private endFinale() {
    this.finale = -1;
    $('era-title').hidden = true;
    $('era-skip').hidden = true;
    this.adv.shadowFocus = null;
    this.adv.showCompletion();
  }

  // =====================================================================
  // Shared puzzle panel (reuses the Turning Stones panel markup)
  // =====================================================================

  private beginPanel(kind: Active, title: string) {
    this.active = kind;
    this.adv.setModal('puzzle');
    $('puzzle').hidden = false;
    $('pz-title').textContent = title;
    $('pz-status').textContent = '';
    this.adv.d.camera.getPose(this.fromPose);
    this.camT = 0;
    this.adv.d.camera.pose = this.outPose;
  }
  private camT = 0;

  closePanel() {
    if (this.active === 'none') return;
    this.active = 'none';
    $('puzzle').hidden = true;
    $('pz-title').textContent = 'The Turning Stones';
    this.sunBall.setEnabled(false);
    this.adv.setModal('none');
    this.adv.releaseCamera();
  }

  /** Glyph selector rows (prev / glyph / next). */
  private rows(n: number, label: (i: number) => string, glyph: (i: number) => Glyph, turn: (i: number, dir: number) => void) {
    const box = $('pz-wheels');
    box.innerHTML = '';
    for (let i = 0; i < n; i++) {
      const row = document.createElement('div');
      row.className = 'wheel-row';
      const lbl = document.createElement('span');
      lbl.className = 'lbl';
      lbl.textContent = label(i);
      const prev = document.createElement('button');
      prev.className = 'wheel-btn'; prev.textContent = '◀'; prev.setAttribute('aria-label', `${label(i)}: previous`);
      const next = document.createElement('button');
      next.className = 'wheel-btn'; next.textContent = '▶'; next.setAttribute('aria-label', `${label(i)}: next`);
      const cv = glyphCanvas(glyph(i));
      paintGlyphCanvas(cv, glyph(i));
      prev.addEventListener('click', () => turn(i, -1));
      next.addEventListener('click', () => turn(i, 1));
      row.append(lbl, prev, cv, next);
      box.appendChild(row);
    }
    return box;
  }

  // =====================================================================
  // Per-frame
  // =====================================================================

  update(dt: number, time: number) {
    // camera during a panel: ease into the puzzle view
    if (this.active !== 'none') {
      this.camT += dt;
      lerpPose(this.fromPose, this.panelPose, smooth(this.camT / 0.9), this.outPose);
    }
    this.updateFinale(dt);
    // window stones turn smoothly
    for (let i = 0; i < 3; i++) {
      const n = this.winNodes[i];
      n.rotation.y += (this.winAngle[i] - n.rotation.y) * Math.min(1, dt * 8);
    }
    if (this.solvedGlow >= 0) {
      this.solvedGlow += dt;
      const g = Math.max(0, Math.sin(Math.min(1, this.solvedGlow / 3) * Math.PI));
      for (const m of this.winGlow) m.emissiveColor.set(0.6 * g, 0.42 * g, 0.12 * g);
      if (this.solvedGlow > 3) this.solvedGlow = -1;
    }
    if (this.moonRise >= 0) {
      this.moonRise += dt;
      const k = smooth(this.moonRise / 2.4);
      const raised = this.pedestal.metadata.raisedY as number;
      this.pedestal.position.y = raised - 1.95 * (1 - k);
      if (this.moonRise > 2.4) this.moonRise = -1;
    } else if (this.adv.save.puzzles.includes(P2_ID) && this.pedestal.position.y < -5) {
      this.pedestal.position.y = this.pedestal.metadata.raisedY as number;
    }
    if (this.moon.isEnabled()) {
      this.moon.position.y = this.pedestal.position.y + 0.95 + 0.08 + Math.sin(time * 1.6) * 0.04;
      this.moon.rotation.y = -Math.PI / 2 + Math.sin(time * 0.7) * 0.5;
    }
    // clue stones glow softly while they are still to be found
    const s = this.adv.save;
    const hunting = (s.objective === 'p2go' || s.objective === 'p2') && !s.puzzles.includes(P2_ID);
    for (const id in this.clueMats) {
      const g = hunting && !s.clues.includes(id) ? 0.12 + 0.1 * Math.sin(time * 2.4) : 0;
      this.clueMats[id].emissiveColor.set(g * 1.6, g * 1.2, g * 0.4);
    }
    // golden sun rises from the pillar
    if (this.sunDisc.isEnabled()) {
      if (this.sunRise >= 0) this.sunRise += dt;
      const k = this.sunRise >= 0 ? smooth(this.sunRise / 2.5) : 1;
      this.sunDisc.position.y = INTI.top + 0.4 + 0.9 * k + Math.sin(time * 1.5) * 0.05;
      this.sunDisc.rotation.y = time * 0.8;
    }
    if (this.beam.isEnabled()) {
      if (this.sunRise < 0 || this.sunRise > 5) this.beam.setEnabled(false);
      else this.beam.visibility = Math.sin(Math.min(1, this.sunRise / 5) * Math.PI) * 0.9;
    }
    // lid slides away over the lawn
    if (this.lidAnim >= 0) {
      this.lidAnim += dt;
      const k = smooth(this.lidAnim / 3);
      this.lid.position.z = (CONDOR.well.zTop + CONDOR.well.zBottom) / 2 + 5.2 * k;
      this.lid.position.x = CONDOR.well.x + (k < 1 ? Math.sin(this.lidAnim * 37) * 0.01 : 0);
      if (this.lidAnim > 3) this.lidAnim = -1;
    }
    if (this.condor.isEnabled()) this.condor.rotation.y = Math.PI + Math.sin(time * 0.5) * 0.6;
    for (let i = 0; i < this.chamberFlames.length; i++) {
      const f = this.chamberFlames[i];
      const n = Math.sin(time * 13 + i * 2) * 0.5 + Math.sin(time * 23 + i) * 0.3;
      f.scaling.set(1 + n * 0.08, 1 + n * 0.16, 1);
    }
    s.playSeconds += dt;
  }

  // =====================================================================
  // Interactions (preallocated: the prompt compares by identity)
  // =====================================================================

  private readonly actWindows: Interaction = { label: 'EXAMINE', text: 'Examine the window stones', act: () => this.openWindows() };
  private readonly actClue: Record<string, Interaction> = Object.fromEntries(WINDOW_CLUES.map((c) => [c.id, { label: 'READ', text: 'Read the clue stone', act: () => this.readClue(c.id) }]));
  private readonly actMoon: Interaction = { label: 'TAKE', text: 'Take the silver moon disc', act: () => this.take('silver-moon', this.moon, 50, 'p3go') };
  private readonly actInti: Interaction = { label: 'EXAMINE', text: 'Examine the Intihuatana', act: () => this.openInti() };
  private readonly actSun: Interaction = { label: 'TAKE', text: 'Take the golden sun disc', act: () => this.take('golden-sun', this.sunDisc, 50, 'p4go') };
  private readonly actNiches: Interaction = { label: 'EXAMINE', text: 'Examine the three niches', act: () => this.openNiches() };
  private readonly actCondor: Interaction = {
    label: 'TAKE', text: 'Take the golden condor',
    act: () => { this.take('golden-condor', this.condor, 100, 'complete'); this.startFinale(); },
  };

  findInteraction(px: number, py: number, pz: number): Interaction | null {
    const s = this.adv.save;
    const near = (x: number, z: number, r: number) => Math.hypot(px - x, pz - z) < r;
    const st = s.objective;
    if (!s.flags.treasure) return null; // the later puzzles open up after the first
    // puzzle 2
    if (!s.puzzles.includes(P2_ID)) {
      if (near(WIN.stand.x, WIN.stand.z, 2.3) && py > WEST_Y - 1) return this.actWindows;
      for (const c of WINDOW_CLUES) {
        const sp = CLUE_SPOTS[c.id];
        if (near(sp.x + sp.face[0] * 0.9, sp.z + sp.face[1] * 0.9, 1.5) && Math.abs(py - sp.y) < 2.2) return this.actClue[c.id];
      }
    } else if (!s.artefacts.includes('silver-moon') && near(MOON_SPOT.x, MOON_SPOT.z, 1.9)) return this.actMoon;
    if (!s.artefacts.includes('silver-moon')) return null;
    // puzzle 3
    if (!s.puzzles.includes(P3_ID)) {
      if (near(INTI_STAND.x, INTI_STAND.z, 2.4) && py > INTI.top - 1) return this.actInti;
    } else if (!s.artefacts.includes('golden-sun') && near(INTI.x, INTI.z - 1.25, 2.2) && py > INTI.top - 1) return this.actSun;
    if (!s.artefacts.includes('golden-sun')) return null;
    // puzzle 4
    if (!s.puzzles.includes(P4_ID)) {
      if (near(CONDOR.niche.stand.x, CONDOR.niche.stand.z, 2.3) && Math.abs(py - EAST_Y) < 1.5) return this.actNiches;
    } else if (!s.artefacts.includes('golden-condor') && near(CONDOR_RELIC.x, CONDOR_RELIC.z - 0.9, 1.9) && py < -4) return this.actCondor;
    void st;
    return null;
  }

  // ---- test hooks ----
  debug() {
    return {
      active: this.active, windows: [...this.winState], hour: this.hour, season: this.season, lit: this.lit,
      tip: { x: this.shadowTip.x, z: this.shadowTip.z }, markers: this.markerPos.map((m) => ({ ...m })),
      // which artefact models are really drawn in each niche (enabled, visible, and in the active render list)
      nicheVisible: this.nicheModels.map((models) => PLACEABLE.filter((_, j) => {
        const m = models[j];
        const meshes = [m, ...m.getChildMeshes()].filter((x) => 'isVisible' in x) as unknown as Array<{ isVisible: boolean; isEnabled: (b?: boolean) => boolean; getTotalVertices?: () => number }>;
        const active = this.scene.getActiveMeshes();
        return m.isEnabled(true) && meshes.some((x) => x.isVisible && x.isEnabled(true) && (x.getTotalVertices?.() ?? 0) > 0 && active.indexOf(x as never) >= 0);
      })),
      lidOpen: !this.lidBox, finale: this.finale, moon: this.moon.isEnabled(), sun: this.sunDisc.isEnabled(), condor: this.condor.isEnabled(),
    };
  }
}

const FINALE_SECONDS = 8.5;
