import * as THREE from 'three';
import { FISH_SPECIES, type FishSpeciesId } from '../shared/gameCatalog';
import {
  getFishAlbedoTexture,
  getFinTexture,
  getScaleBumpTexture,
} from './proceduralTextures';

export interface FishRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  tailPivot?: THREE.Object3D;
  leftFin?: THREE.Object3D;
  rightFin?: THREE.Object3D;
  backLeftFin?: THREE.Object3D;
  backRightFin?: THREE.Object3D;
  spineSegments?: THREE.Object3D[];
  lureOrb?: THREE.Mesh;
  hitMaterials: THREE.MeshPhysicalMaterial[];
  baseColors: THREE.Color[];
  speciesId: FishSpeciesId;
  depthOffset: number;
  swimFreq: number;
  phaseOffset: number;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();

function cachedGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const existing = geoCache.get(key);
  if (existing) return existing;
  const g = factory();
  geoCache.set(key, g);
  return g;
}

export function disposeFishAssets() {
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

/**
 * Builds a streamlined anatomical fish torso along +X (head at +length/2, peduncle at -length/2).
 * UV.x runs 0 (snout) -> 1 (tail), UV.y wraps 0 (dorsal) -> 0.5 (belly) -> 1 (dorsal)
 * matching our counter-shaded fish skin canvas textures.
 */
function createLoftedBodyGeo(
  key: string,
  length: number,
  maxRadiusY: number,
  maxRadiusZ: number,
  uSegs: number,
  vSegs: number,
  profile: (u: number) => { ry: number; rz: number; yShift?: number }
): THREE.BufferGeometry {
  return cachedGeo(key, () => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      const x = (0.5 - u) * length; // u=0 at +length/2 (snout), u=1 at -length/2 (tail)
      const p = profile(u);
      const ry = Math.max(0.002, p.ry * maxRadiusY);
      const rz = Math.max(0.002, p.rz * maxRadiusZ);
      const yShift = (p.yShift ?? 0) * maxRadiusY;

      for (let j = 0; j <= vSegs; j++) {
        const v = j / vSegs;
        const theta = v * Math.PI * 2; // 0 = top (+Y), PI = bottom (-Y)
        const y = Math.cos(theta) * ry + yShift;
        const z = Math.sin(theta) * rz;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const row = vSegs + 1;
    for (let i = 0; i < uSegs; i++) {
      for (let j = 0; j < vSegs; j++) {
        const a = i * row + j;
        const b = (i + 1) * row + j;
        const c = (i + 1) * row + (j + 1);
        const d = i * row + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Builds a gracefully swept translucent fin (caudal, dorsal, or pectoral).
 * Root attaches at X=0, sweeps outward/backward along -X / +Y.
 */
function createForkedTailGeo(
  key: string,
  length: number,
  height: number,
  forkDepth: number
): THREE.BufferGeometry {
  return cachedGeo(key, () => {
    const segsY = 12;
    const segsX = 4;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let ix = 0; ix <= segsX; ix++) {
      const u = ix / segsX; // 0 at peduncle, 1 at trailing edge
      for (let iy = 0; iy <= segsY; iy++) {
        const v = iy / segsY; // 0 bottom lobe -> 1 top lobe
        const centeredV = (v - 0.5) * 2; // -1..1
        const spread = 0.24 + u * 0.76;
        const y = centeredV * (height * 0.5) * spread;
        const notch = Math.max(0, 1 - Math.abs(centeredV) * 1.45) * forkDepth * u;
        const x = -u * length + notch;
        const z = Math.sin(u * Math.PI * 0.5) * Math.sin(centeredV * 2.2) * (height * 0.04);
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const row = segsY + 1;
    for (let ix = 0; ix < segsX; ix++) {
      for (let iy = 0; iy < segsY; iy++) {
        const a = ix * row + iy;
        const b = (ix + 1) * row + iy;
        const c = (ix + 1) * row + (iy + 1);
        const d = ix * row + (iy + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });
}

function createSweptFinGeo(
  key: string,
  span: number,
  chord: number,
  sweepBack: number
): THREE.BufferGeometry {
  return cachedGeo(key, () => {
    const segsU = 4;
    const segsV = 6;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU; // 0 at root -> 1 at outer tip
      const spanDist = u * span;
      const localChord = chord * (1 - u * 0.55);
      const localSweep = -u * sweepBack;
      const camber = Math.sin(u * Math.PI) * span * 0.12;

      for (let iv = 0; iv <= segsV; iv++) {
        const v = iv / segsV; // 0 leading -> 1 trailing
        const x = localSweep + (0.5 - v) * localChord;
        const y = spanDist;
        const z = camber;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const row = segsV + 1;
    for (let iu = 0; iu < segsU; iu++) {
      for (let iv = 0; iv < segsV; iv++) {
        const a = iu * row + iv;
        const b = (iu + 1) * row + iv;
        const c = (iu + 1) * row + (iv + 1);
        const d = iu * row + (iv + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });
}

function createEyePair(
  xPos: number,
  yPos: number,
  zOffset: number,
  eyeRadius: number,
  irisColor = 0xfde047
): THREE.Group {
  const pair = new THREE.Group();
  const scleraGeo = cachedGeo(`eye_sclera_${eyeRadius.toFixed(3)}`, () =>
    new THREE.SphereGeometry(eyeRadius, 12, 10)
  );
  const pupilGeo = cachedGeo(`eye_pupil_${eyeRadius.toFixed(3)}`, () =>
    new THREE.SphereGeometry(eyeRadius * 0.62, 10, 8)
  );

  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: irisColor,
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: 0x05070c,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(xPos, yPos, side * zOffset);
    const s = new THREE.Mesh(scleraGeo, scleraMat);
    const p = new THREE.Mesh(pupilGeo, pupilMat);
    p.position.set(eyeRadius * 0.25, 0, side * eyeRadius * 0.42);
    eye.add(s, p);
    pair.add(eye);
  }
  return pair;
}

function createFishBodyMaterial(
  speciesId: FishSpeciesId,
  opts?: { metalness?: number; roughness?: number; clearcoat?: number; iridescence?: number }
): THREE.MeshPhysicalMaterial {
  const albedo = getFishAlbedoTexture(speciesId);
  const bump = getScaleBumpTexture();
  return new THREE.MeshPhysicalMaterial({
    map: albedo,
    bumpMap: bump,
    bumpScale: 0.032,
    roughness: opts?.roughness ?? 0.26,
    metalness: opts?.metalness ?? 0.14,
    clearcoat: opts?.clearcoat ?? 0.85,
    clearcoatRoughness: 0.14,
    iridescence: opts?.iridescence ?? 0.48,
    iridescenceIOR: 1.33,
    envMapIntensity: 1.25,
  });
}

function createFishFinMaterial(primaryHex: string, accentHex: string): THREE.MeshPhysicalMaterial {
  const finTex = getFinTexture(primaryHex, accentHex);
  return new THREE.MeshPhysicalMaterial({
    map: finTex,
    transparent: true,
    opacity: 0.9,
    alphaTest: 0.04,
    side: THREE.DoubleSide,
    roughness: 0.22,
    metalness: 0.06,
    clearcoat: 0.65,
    depthWrite: false,
    envMapIntensity: 1.15,
  });
}

export function buildFishRig(speciesId: FishSpeciesId): FishRig {
  const sp = FISH_SPECIES[speciesId];
  // Convert pixel radius (26..96) into bold, crisp 3D world length for mobile portrait clarity
  const worldScale = sp.radius * 0.0235;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hitMaterials: THREE.MeshPhysicalMaterial[] = [];
  const baseColors: THREE.Color[] = [];

  const registerMat = (mat: THREE.MeshPhysicalMaterial) => {
    hitMaterials.push(mat);
    baseColors.push(mat.emissive.clone());
    return mat;
  };

  const depthOffset =
    sp.tier === 'boss'
      ? 0.45
      : sp.tier === 'special'
        ? 0.22
        : sp.tier === 'rare'
          ? 0.1
          : (Math.random() - 0.5) * 0.45;

  // --- SPECIALIZED ANATOMY BY SPECIES ---
  if (speciesId === 'golden_dragon') {
    // Articulated 11-segment serpentine Imperial Golden Dragon
    const bodyMat = registerMat(
      createFishBodyMaterial('golden_dragon', {
        metalness: 0.62,
        roughness: 0.22,
        clearcoat: 0.95,
        iridescence: 0.72,
      })
    );
    const jadeMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x10b981,
        emissive: 0x064e3b,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.2,
        clearcoat: 1.0,
      })
    );
    const finMat = createFishFinMaterial('#f59e0b', '#fef08a');
    const spineGeo = cachedGeo('dragon_spine_cone', () => new THREE.ConeGeometry(0.11, 0.42, 6));
    const clawLegGeo = cachedGeo('dragon_leg', () => new THREE.CylinderGeometry(0.06, 0.09, 0.52, 7));

    const segments: THREE.Object3D[] = [];
    const segCount = 11;
    const segStep = 0.62;

    // Dragon Head (segment 0)
    const headPivot = new THREE.Group();
    headPivot.position.set(1.65, 0, 0);
    const snoutGeo = createLoftedBodyGeo('dragon_head_geo', 1.35, 0.46, 0.44, 14, 14, (u) => ({
      ry: Math.sin(Math.pow(u, 0.7) * Math.PI * 0.85) * (0.45 + (1 - u) * 0.35) + 0.18,
      rz: Math.sin(Math.pow(u, 0.7) * Math.PI * 0.85) * 0.85 + 0.15,
      yShift: u < 0.3 ? 0.08 : 0,
    }));
    const headMesh = new THREE.Mesh(snoutGeo, bodyMat);
    headPivot.add(headMesh);

    // Curved Golden Dragon Horns / Antlers
    const hornGeo = cachedGeo('dragon_horn', () => new THREE.ConeGeometry(0.08, 0.95, 8));
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, bodyMat);
      horn.position.set(-0.22, 0.44, side * 0.24);
      horn.rotation.set(side * 0.34, 0, 1.05);
      headPivot.add(horn);

      // Sweeping golden whiskers
      const whiskerGeo = cachedGeo('dragon_whisker', () => new THREE.ConeGeometry(0.025, 0.9, 6));
      const whisker = new THREE.Mesh(whiskerGeo, finMat);
      whisker.position.set(0.42, -0.05, side * 0.32);
      whisker.rotation.set(side * 0.85, 0, 1.25);
      headPivot.add(whisker);
    }

    // Glowing Emerald Dragon Eyes
    headPivot.add(createEyePair(0.2, 0.2, 0.32, 0.12, 0x34d399));

    // Floating Jade Pearl ahead of snout
    const pearl = new THREE.Mesh(
      cachedGeo('dragon_pearl', () => new THREE.SphereGeometry(0.22, 16, 12)),
      jadeMat
    );
    pearl.position.set(1.05, 0.12, 0);
    headPivot.add(pearl);

    bodyGroup.add(headPivot);
    segments.push(headPivot);

    for (let i = 1; i < segCount; i++) {
      const t = i / (segCount - 1);
      const radius = 0.46 * (1 - t * 0.72);
      const segGroup = new THREE.Group();
      segGroup.position.set(1.65 - i * segStep, 0, 0);

      const segGeo = cachedGeo(`dragon_seg_${i}`, () =>
        new THREE.SphereGeometry(radius, 14, 12).scale(1.45, 0.94, 0.98)
      );
      const segMesh = new THREE.Mesh(segGeo, bodyMat);
      segGroup.add(segMesh);

      // Dorsal golden crest spine on every segment
      const dorsal = new THREE.Mesh(spineGeo, jadeMat);
      dorsal.scale.setScalar(1.1 - t * 0.55);
      dorsal.position.set(0, radius * 1.02, 0);
      dorsal.rotation.z = 0.45;
      segGroup.add(dorsal);

      // 4 Dragon Claw Limbs on segments 2 and 7
      if (i === 2 || i === 7) {
        for (const side of [-1, 1]) {
          const leg = new THREE.Mesh(clawLegGeo, bodyMat);
          leg.position.set(0, -radius * 0.35, side * (radius + 0.24));
          leg.rotation.set(side * 1.15, 0, 0.45);
          segGroup.add(leg);
        }
      }

      if (i === segCount - 1) {
        // Flaming golden tail plume
        const plumeGeo = createForkedTailGeo('dragon_tail_plume', 1.35, 1.35, 0.45);
        const plume = new THREE.Mesh(plumeGeo, finMat);
        plume.position.set(-0.2, 0, 0);
        segGroup.add(plume);
      }

      bodyGroup.add(segGroup);
      segments.push(segGroup);
    }

    root.scale.setScalar(1.52);
    return {
      root,
      bodyGroup,
      spineSegments: segments,
      lureOrb: pearl,
      hitMaterials,
      baseColors,
      speciesId,
      depthOffset,
      swimFreq: 3.6,
      phaseOffset: Math.random() * Math.PI * 2,
    };
  }

  if (speciesId === 'lightning_eel') {
    const bodyMat = registerMat(
      createFishBodyMaterial('lightning_eel', {
        metalness: 0.28,
        roughness: 0.16,
        clearcoat: 1.0,
        iridescence: 0.8,
      })
    );
    const finMat = createFishFinMaterial('#06b6d4', '#fef08a');
    const segments: THREE.Object3D[] = [];
    const segCount = 9;
    const len = worldScale * 2.9;
    const step = len / segCount;

    for (let i = 0; i < segCount; i++) {
      const t = i / (segCount - 1);
      const r = worldScale * 0.36 * (1 - t * 0.72);
      const sg = new THREE.Group();
      sg.position.set(len * 0.42 - i * step, 0, 0);
      const sgGeo = cachedGeo(`eel_seg_${i}`, () =>
        new THREE.SphereGeometry(r, 12, 10).scale(1.5, 1.05, 0.78)
      );
      sg.add(new THREE.Mesh(sgGeo, bodyMat));
      if (i === 0) {
        sg.add(createEyePair(r * 0.55, r * 0.35, r * 0.55, r * 0.26, 0xfef08a));
      }
      if (i >= 1 && i < segCount - 1) {
        const crest = new THREE.Mesh(
          createSweptFinGeo('eel_crest', r * 0.95, step * 1.1, 0.1),
          finMat
        );
        crest.position.set(0, r * 0.85, 0);
        sg.add(crest);
      }
      if (i === segCount - 1) {
        const tail = new THREE.Mesh(
          createForkedTailGeo('eel_tail', worldScale * 0.7, worldScale * 0.6, 0.1),
          finMat
        );
        sg.add(tail);
      }
      bodyGroup.add(sg);
      segments.push(sg);
    }

    return {
      root,
      bodyGroup,
      spineSegments: segments,
      hitMaterials,
      baseColors,
      speciesId,
      depthOffset,
      swimFreq: 6.4,
      phaseOffset: Math.random() * Math.PI * 2,
    };
  }

  if (speciesId === 'sea_turtle') {
    const shellMat = registerMat(
      createFishBodyMaterial('sea_turtle', { metalness: 0.15, roughness: 0.28, clearcoat: 0.9 })
    );
    const skinMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x34d399,
        roughness: 0.38,
        clearcoat: 0.5,
      })
    );
    const s = worldScale * 1.18;

    // Domed Turtle Carapace
    const shellGeo = createLoftedBodyGeo('turtle_shell', s * 1.9, s * 0.58, s * 0.92, 16, 16, (u) => {
      const arch = Math.sin(u * Math.PI);
      return { ry: arch * 0.92 + 0.08, rz: Math.pow(arch, 0.75) * 0.96 + 0.06 };
    });
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.scale.y = 0.72;
    bodyGroup.add(shell);

    // Sculpted Head & Neck
    const headGeo = cachedGeo('turtle_head', () =>
      new THREE.SphereGeometry(s * 0.34, 14, 12).scale(1.32, 0.85, 0.88)
    );
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.set(s * 1.15, s * 0.06, 0);
    head.add(createEyePair(s * 0.16, s * 0.12, s * 0.22, s * 0.09, 0xfbbf24));
    bodyGroup.add(head);

    // 4 Articulated Flippers
    const frontFlipGeo = createSweptFinGeo('turtle_front_flip', s * 1.05, s * 0.44, s * 0.45);
    const backFlipGeo = createSweptFinGeo('turtle_back_flip', s * 0.62, s * 0.34, s * 0.28);

    const leftFin = new THREE.Group();
    leftFin.position.set(s * 0.38, -s * 0.12, -s * 0.62);
    const lfMesh = new THREE.Mesh(frontFlipGeo, skinMat);
    lfMesh.rotation.x = -Math.PI * 0.5;
    leftFin.add(lfMesh);

    const rightFin = new THREE.Group();
    rightFin.position.set(s * 0.38, -s * 0.12, s * 0.62);
    const rfMesh = new THREE.Mesh(frontFlipGeo, skinMat);
    rfMesh.rotation.x = Math.PI * 0.5;
    rightFin.add(rfMesh);

    const backLeftFin = new THREE.Group();
    backLeftFin.position.set(-s * 0.72, -s * 0.12, -s * 0.44);
    const blMesh = new THREE.Mesh(backFlipGeo, skinMat);
    blMesh.rotation.x = -Math.PI * 0.52;
    backLeftFin.add(blMesh);

    const backRightFin = new THREE.Group();
    backRightFin.position.set(-s * 0.72, -s * 0.12, s * 0.44);
    const brMesh = new THREE.Mesh(backFlipGeo, skinMat);
    brMesh.rotation.x = Math.PI * 0.52;
    backRightFin.add(brMesh);

    bodyGroup.add(leftFin, rightFin, backLeftFin, backRightFin);

    return {
      root,
      bodyGroup,
      leftFin,
      rightFin,
      backLeftFin,
      backRightFin,
      hitMaterials,
      baseColors,
      speciesId,
      depthOffset,
      swimFreq: 2.8,
      phaseOffset: Math.random() * Math.PI * 2,
    };
  }

  if (speciesId === 'manta_ray') {
    const bodyMat = registerMat(
      createFishBodyMaterial('manta_ray', { metalness: 0.12, roughness: 0.22, clearcoat: 0.9 })
    );
    const s = worldScale * 1.22;

    const torsoGeo = createLoftedBodyGeo('manta_torso', s * 1.8, s * 0.28, s * 0.58, 16, 14, (u) => ({
      ry: Math.sin(u * Math.PI),
      rz: Math.sin(Math.pow(u, 0.75) * Math.PI),
    }));
    bodyGroup.add(new THREE.Mesh(torsoGeo, bodyMat));
    bodyGroup.add(createEyePair(s * 0.68, s * 0.08, s * 0.42, s * 0.09, 0xbae6fd));

    // Swept flapping manta wings
    const wingGeo = createSweptFinGeo('manta_wing', s * 1.45, s * 1.15, s * 0.55);
    const leftFin = new THREE.Group();
    leftFin.position.set(s * 0.12, 0, -s * 0.25);
    const lw = new THREE.Mesh(wingGeo, bodyMat);
    lw.rotation.x = -Math.PI * 0.5;
    leftFin.add(lw);

    const rightFin = new THREE.Group();
    rightFin.position.set(s * 0.12, 0, s * 0.25);
    const rw = new THREE.Mesh(wingGeo, bodyMat);
    rw.rotation.x = Math.PI * 0.5;
    rightFin.add(rw);

    // Long slender whip tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-s * 0.85, 0, 0);
    const whip = new THREE.Mesh(
      cachedGeo('manta_whip', () => new THREE.ConeGeometry(s * 0.08, s * 1.4, 8)),
      bodyMat
    );
    whip.rotation.z = Math.PI * 0.5;
    whip.position.set(-s * 0.65, 0, 0);
    tailPivot.add(whip);

    bodyGroup.add(leftFin, rightFin, tailPivot);

    return {
      root,
      bodyGroup,
      leftFin,
      rightFin,
      tailPivot,
      hitMaterials,
      baseColors,
      speciesId,
      depthOffset,
      swimFreq: 2.5,
      phaseOffset: Math.random() * Math.PI * 2,
    };
  }

  if (speciesId === 'bomb_crab') {
    const shellMat = registerMat(
      createFishBodyMaterial('bomb_crab', { metalness: 0.25, roughness: 0.26, clearcoat: 0.9 })
    );
    const bombMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1e293b,
        emissive: 0xf97316,
        emissiveIntensity: 0.75,
        metalness: 0.65,
        roughness: 0.25,
      })
    );
    const s = worldScale * 1.1;

    // Armored crab shell
    const carapace = new THREE.Mesh(
      cachedGeo('crab_carapace', () =>
        new THREE.SphereGeometry(s * 0.82, 18, 12).scale(0.88, 0.45, 1.15)
      ),
      shellMat
    );
    bodyGroup.add(carapace);

    // Glowing Bomb Core seated on crab back
    const bombCore = new THREE.Mesh(
      cachedGeo('crab_bomb_core', () => new THREE.SphereGeometry(s * 0.36, 14, 12)),
      bombMat
    );
    bombCore.position.set(-s * 0.05, s * 0.38, 0);
    bodyGroup.add(bombCore);

    // Stalked crab eyes
    bodyGroup.add(createEyePair(s * 0.55, s * 0.25, s * 0.26, s * 0.1, 0xfef08a));

    // 6 Articulated Legs + 2 Big Pincers
    const legGeo = cachedGeo('crab_leg', () => new THREE.CylinderGeometry(s * 0.06, s * 0.04, s * 0.72, 6));
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const leg = new THREE.Mesh(legGeo, shellMat);
        leg.position.set(s * (0.12 - k * 0.26), -s * 0.05, side * s * 1.05);
        leg.rotation.set(side * 1.2, 0, -0.35 + k * 0.25);
        bodyGroup.add(leg);
      }
    }

    const leftFin = new THREE.Group();
    leftFin.position.set(s * 0.62, 0, -s * 0.56);
    const lc = new THREE.Mesh(
      cachedGeo('crab_claw', () => new THREE.SphereGeometry(s * 0.34, 10, 8).scale(1.5, 0.75, 0.9)),
      shellMat
    );
    lc.position.set(s * 0.25, 0, -s * 0.12);
    leftFin.add(lc);

    const rightFin = new THREE.Group();
    rightFin.position.set(s * 0.62, 0, s * 0.56);
    const rc = new THREE.Mesh(
      cachedGeo('crab_claw', () => new THREE.SphereGeometry(s * 0.34, 10, 8).scale(1.5, 0.75, 0.9)),
      shellMat
    );
    rc.position.set(s * 0.25, 0, s * 0.12);
    rightFin.add(rc);

    bodyGroup.add(leftFin, rightFin);

    return {
      root,
      bodyGroup,
      leftFin,
      rightFin,
      lureOrb: bombCore,
      hitMaterials,
      baseColors,
      speciesId,
      depthOffset,
      swimFreq: 4.2,
      phaseOffset: Math.random() * Math.PI * 2,
    };
  }

  if (speciesId === 'treasure_chest') {
    const woodMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x78350f,
        roughness: 0.45,
        metalness: 0.1,
        clearcoat: 0.45,
      })
    );
    const goldMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        emissive: 0x92400e,
        emissiveIntensity: 0.28,
        metalness: 0.85,
        roughness: 0.18,
        clearcoat: 0.9,
      })
    );
    const s = worldScale * 1.15;

    const baseBox = new THREE.Mesh(
      cachedGeo('chest_base', () => new THREE.BoxGeometry(s * 1.25, s * 0.72, s * 1.6)),
      woodMat
    );
    bodyGroup.add(baseBox);

    // Ornate Gold Trim Bands
    for (const zOff of [-s * 0.58, 0, s * 0.58]) {
      const band = new THREE.Mesh(
        cachedGeo('chest_band', () => new THREE.BoxGeometry(s * 1.32, s * 0.78, s * 0.14)),
        goldMat
      );
      band.position.z = zOff;
      bodyGroup.add(band);
    }

    // Cracked-open arched lid revealing shining gold treasure
    const lid = new THREE.Mesh(
      cachedGeo('chest_lid', () =>
        new THREE.CylinderGeometry(s * 0.62, s * 0.62, s * 1.62, 12, 1, false, 0, Math.PI)
      ),
      goldMat
    );
    lid.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.5);
    lid.position.set(-s * 0.18, s * 0.45, 0);
    lid.rotation.y = 0.28;
    bodyGroup.add(lid);

    const gemOrb = new THREE.Mesh(
      cachedGeo('chest_gem', () => new THREE.OctahedronGeometry(s * 0.34, 1)),
      new THREE.MeshPhysicalMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.95,
        roughness: 0.1,
      })
    );
    gemOrb.position.set(s * 0.1, s * 0.36, 0);
    bodyGroup.add(gemOrb);

    return {
      root,
      bodyGroup,
      lureOrb: gemOrb,
      hitMaterials,
      baseColors,
      speciesId,
      depthOffset,
      swimFreq: 2.2,
      phaseOffset: Math.random() * Math.PI * 2,
    };
  }

  if (speciesId === 'golden_toad') {
    const goldMat = registerMat(
      createFishBodyMaterial('golden_toad', {
        metalness: 0.68,
        roughness: 0.18,
        clearcoat: 1.0,
      })
    );
    const s = worldScale * 1.15;

    const torso = new THREE.Mesh(
      cachedGeo('toad_torso', () =>
        new THREE.SphereGeometry(s * 0.85, 16, 14).scale(1.15, 0.78, 1.02)
      ),
      goldMat
    );
    bodyGroup.add(torso);
    bodyGroup.add(createEyePair(s * 0.55, s * 0.46, s * 0.4, s * 0.18, 0xf43f5e));

    // Lucky Gold Coin held in Toad's Mouth
    const coinDisc = new THREE.Mesh(
      cachedGeo('toad_coin', () => new THREE.CylinderGeometry(s * 0.34, s * 0.34, s * 0.08, 16)),
      new THREE.MeshPhysicalMaterial({
        color: 0xfef08a,
        emissive: 0xd97706,
        emissiveIntensity: 0.4,
        metalness: 0.9,
        roughness: 0.15,
      })
    );
    coinDisc.position.set(s * 0.96, -s * 0.04, 0);
    bodyGroup.add(coinDisc);

    const legGeo = cachedGeo('toad_leg', () =>
      new THREE.SphereGeometry(s * 0.34, 10, 8).scale(1.3, 0.65, 0.75)
    );
    const leftFin = new THREE.Mesh(legGeo, goldMat);
    leftFin.position.set(-s * 0.38, -s * 0.2, -s * 0.78);
    const rightFin = new THREE.Mesh(legGeo, goldMat);
    rightFin.position.set(-s * 0.38, -s * 0.2, s * 0.78);
    bodyGroup.add(leftFin, rightFin);

    return {
      root,
      bodyGroup,
      leftFin,
      rightFin,
      lureOrb: coinDisc,
      hitMaterials,
      baseColors,
      speciesId,
      depthOffset,
      swimFreq: 3.1,
      phaseOffset: Math.random() * Math.PI * 2,
    };
  }

  // --- REALISTIC FUSIFORM FISHES (Clownfish, Damselfish, Butterfly, Puffer, Lionfish, Angler, Hammerhead) ---
  const isHammerhead = speciesId === 'hammerhead';
  const isPuffer = speciesId === 'puffer';
  const isButterfly = speciesId === 'butterfly';
  const isLionfish = speciesId === 'lionfish';
  const isAngler = speciesId === 'angler';

  const bodyLen = worldScale * (isHammerhead ? 3.25 : isPuffer ? 1.85 : isButterfly ? 2.05 : 2.35);
  const maxRY = worldScale * (isPuffer ? 0.78 : isButterfly ? 0.85 : isHammerhead ? 0.56 : 0.62);
  const maxRZ = worldScale * (isPuffer ? 0.74 : isButterfly ? 0.28 : isHammerhead ? 0.48 : 0.38);

  const bodyMat = registerMat(
    createFishBodyMaterial(speciesId, {
      metalness: isHammerhead ? 0.28 : 0.16,
      roughness: isHammerhead ? 0.28 : 0.22,
      clearcoat: 0.9,
      iridescence: isHammerhead ? 0.2 : 0.6,
    })
  );
  const finMat = createFishFinMaterial(sp.finColor, sp.secondaryColor);

  const bodyGeo = createLoftedBodyGeo(
    `body_${speciesId}`,
    bodyLen,
    maxRY,
    maxRZ,
    18,
    16,
    (u) => {
      // Anatomical streamlined curve: rounded snout, deep chest around u=0.3, slim peduncle toward u=1
      const snout = Math.pow(Math.sin(Math.min(1, u * 1.45) * Math.PI * 0.5), 0.62);
      const taper = 1 - Math.pow(Math.max(0, (u - 0.26) / 0.74), 1.45) * 0.86;
      const profile = Math.max(0.11, snout * taper);
      return {
        ry: profile * (isPuffer ? 1.05 : 1.0),
        rz: profile * (isPuffer ? 1.02 : 0.92),
        yShift: Math.sin(u * Math.PI) * 0.06,
      };
    }
  );
  bodyGroup.add(new THREE.Mesh(bodyGeo, bodyMat));

  // Tail Pivot + Forked Caudal Fin
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-bodyLen * 0.46, 0, 0);
  const tailGeo = createForkedTailGeo(
    `tail_${speciesId}`,
    worldScale * (isHammerhead ? 1.25 : 0.82),
    worldScale * (isHammerhead ? 1.38 : 0.92),
    worldScale * (isHammerhead ? 0.55 : 0.28)
  );
  const tailMesh = new THREE.Mesh(tailGeo, finMat);
  tailPivot.add(tailMesh);
  bodyGroup.add(tailPivot);

  // Dorsal Fin(s)
  const dorsalGeo = createSweptFinGeo(
    `dorsal_${speciesId}`,
    worldScale * (isHammerhead ? 0.95 : isLionfish ? 1.1 : 0.62),
    bodyLen * 0.46,
    worldScale * 0.45
  );
  const dorsal = new THREE.Mesh(dorsalGeo, finMat);
  dorsal.position.set(bodyLen * 0.04, maxRY * 0.72, 0);
  bodyGroup.add(dorsal);

  // Pectoral Fins
  const pecGeo = createSweptFinGeo(
    `pec_${speciesId}`,
    worldScale * (isHammerhead ? 1.08 : isLionfish ? 0.95 : 0.52),
    worldScale * 0.42,
    worldScale * 0.34
  );
  const leftFin = new THREE.Group();
  leftFin.position.set(bodyLen * 0.16, -maxRY * 0.2, -maxRZ * 0.78);
  const lfMesh = new THREE.Mesh(pecGeo, finMat);
  lfMesh.rotation.set(-Math.PI * 0.55, 0, -0.25);
  leftFin.add(lfMesh);

  const rightFin = new THREE.Group();
  rightFin.position.set(bodyLen * 0.16, -maxRY * 0.2, maxRZ * 0.78);
  const rfMesh = new THREE.Mesh(pecGeo, finMat);
  rfMesh.rotation.set(Math.PI * 0.55, 0, -0.25);
  rightFin.add(rfMesh);
  bodyGroup.add(leftFin, rightFin);

  // Species-specific anatomical highlights
  let lureOrb: THREE.Mesh | undefined;

  if (isHammerhead) {
    // Wide Cephalofoil T-Hammer Head with outer eyes
    const hammerHead = new THREE.Mesh(
      cachedGeo('hammer_bar', () =>
        new THREE.CylinderGeometry(worldScale * 0.2, worldScale * 0.24, worldScale * 1.55, 12)
      ),
      bodyMat
    );
    hammerHead.rotation.x = Math.PI * 0.5;
    hammerHead.scale.set(1.25, 1, 0.58);
    hammerHead.position.set(bodyLen * 0.44, 0.04, 0);
    bodyGroup.add(hammerHead);
    bodyGroup.add(createEyePair(bodyLen * 0.46, 0.06, worldScale * 0.76, worldScale * 0.1, 0xfef08a));
  } else {
    bodyGroup.add(
      createEyePair(bodyLen * 0.32, maxRY * 0.24, maxRZ * 0.78, worldScale * 0.13, 0xfef08a)
    );
  }

  if (isPuffer) {
    // Sculpted radiating puffer spines
    const spikeGeo = cachedGeo('puffer_spike', () =>
      new THREE.ConeGeometry(worldScale * 0.06, worldScale * 0.28, 5)
    );
    for (let i = 0; i < 16; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 16);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.sin(phi) * Math.sin(theta);
      const nz = Math.cos(phi);
      const spMesh = new THREE.Mesh(spikeGeo, finMat);
      spMesh.position.set(nx * bodyLen * 0.38, ny * maxRY * 0.9, nz * maxRZ * 0.9);
      spMesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(nx, ny, nz).normalize()
      );
      bodyGroup.add(spMesh);
    }
  }

  if (isLionfish) {
    // Fan of flamboyant dorsal spine plumes
    const plumeGeo = cachedGeo('lion_plume', () =>
      new THREE.ConeGeometry(worldScale * 0.04, worldScale * 0.95, 5)
    );
    for (let k = -3; k <= 3; k++) {
      const pMesh = new THREE.Mesh(plumeGeo, finMat);
      pMesh.position.set(bodyLen * (0.14 - k * 0.07), maxRY * 0.92, 0);
      pMesh.rotation.z = 0.28 + k * 0.12;
      bodyGroup.add(pMesh);
    }
  }

  if (isAngler) {
    // Curved bioluminescent fishing stalk + glowing lantern orb
    const stalk = new THREE.Mesh(
      cachedGeo('angler_stalk', () => new THREE.CylinderGeometry(0.025, 0.04, worldScale * 0.95, 6)),
      bodyMat
    );
    stalk.position.set(bodyLen * 0.36, maxRY * 0.85, 0);
    stalk.rotation.z = -0.78;
    bodyGroup.add(stalk);

    lureOrb = new THREE.Mesh(
      cachedGeo('angler_orb', () => new THREE.SphereGeometry(worldScale * 0.16, 12, 10)),
      new THREE.MeshPhysicalMaterial({
        color: 0xfef08a,
        emissive: 0xfde047,
        emissiveIntensity: 1.4,
        roughness: 0.1,
      })
    );
    lureOrb.position.set(bodyLen * 0.64, maxRY * 1.15, 0);
    bodyGroup.add(lureOrb);
  }

  return {
    root,
    bodyGroup,
    tailPivot,
    leftFin,
    rightFin,
    lureOrb,
    hitMaterials,
    baseColors,
    speciesId,
    depthOffset,
    swimFreq: isHammerhead ? 5.2 : isPuffer ? 6.5 : 7.4,
    phaseOffset: Math.random() * Math.PI * 2,
  };
}

export function animateFishRig(
  rig: FishRig,
  timeSec: number,
  worldX: number,
  worldZ: number,
  angle: number,
  isHit: boolean
) {
  const t = timeSec * rig.swimFreq + rig.phaseOffset;

  // Position & gentle vertical bob in 3D water column
  const bob = Math.sin(timeSec * 2.1 + rig.phaseOffset) * 0.14;
  rig.root.position.set(worldX, rig.depthOffset + bob, worldZ);

  // Align +X snout to backend movement angle
  rig.root.rotation.y = -angle;

  // Multi-segment serpentine spine animation (Golden Dragon & Storm Eel)
  if (rig.spineSegments) {
    const isDragon = rig.speciesId === 'golden_dragon';
    const amp = isDragon ? 0.32 : 0.24;
    for (let i = 0; i < rig.spineSegments.length; i++) {
      const seg = rig.spineSegments[i];
      const wavePhase = t - i * 0.56;
      const swayZ = Math.sin(wavePhase) * amp * (0.35 + (i / rig.spineSegments.length) * 0.85);
      const swayY = Math.cos(wavePhase * 0.7) * (isDragon ? 0.12 : 0.04);
      seg.position.z = swayZ;
      seg.position.y = swayY;
      seg.rotation.y = -Math.cos(wavePhase) * 0.24;
    }
    if (rig.lureOrb) {
      rig.lureOrb.rotation.y = timeSec * 2.5;
    }
  } else if (rig.speciesId === 'manta_ray' || rig.speciesId === 'sea_turtle') {
    // Graceful wing / flipper rowing
    const flap = Math.sin(t);
    if (rig.leftFin) rig.leftFin.rotation.x = flap * 0.42;
    if (rig.rightFin) rig.rightFin.rotation.x = -flap * 0.42;
    if (rig.backLeftFin) rig.backLeftFin.rotation.x = -flap * 0.28;
    if (rig.backRightFin) rig.backRightFin.rotation.x = flap * 0.28;
    if (rig.tailPivot) rig.tailPivot.rotation.y = Math.sin(t * 1.2) * 0.15;
    rig.bodyGroup.rotation.z = Math.cos(t) * 0.06;
  } else {
    // Standard streamlined fish caudal tail beat + subtle counter-yaw & pectoral flutter
    const tailBeat = Math.sin(t);
    if (rig.tailPivot) {
      rig.tailPivot.rotation.y = tailBeat * 0.44;
    }
    rig.bodyGroup.rotation.y = -tailBeat * 0.075;
    rig.bodyGroup.rotation.x = Math.sin(t * 0.5) * 0.05;
    if (rig.leftFin) {
      rig.leftFin.rotation.y = 0.18 + Math.sin(t * 1.3) * 0.32;
    }
    if (rig.rightFin) {
      rig.rightFin.rotation.y = -0.18 - Math.sin(t * 1.3) * 0.32;
    }
    if (rig.lureOrb) {
      rig.lureOrb.scale.setScalar(1 + Math.sin(timeSec * 8) * 0.18);
    }
  }

  // Hit flash emissive pulse
  for (let i = 0; i < rig.hitMaterials.length; i++) {
    const m = rig.hitMaterials[i];
    if (isHit) {
      m.emissive.setHex(0xffffff);
      m.emissiveIntensity = 0.85;
    } else {
      m.emissive.copy(rig.baseColors[i]);
      m.emissiveIntensity =
        rig.speciesId === 'treasure_chest' || rig.speciesId === 'bomb_crab' ? 0.5 : 0.15;
    }
  }
}
