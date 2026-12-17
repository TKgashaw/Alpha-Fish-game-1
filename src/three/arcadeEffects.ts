import * as THREE from 'three';
import { getGoldCoinTexture } from './proceduralTextures';

export interface TurretRig {
  root: THREE.Group;
  swivelGroup: THREE.Group;
  barrelGroup: THREE.Group;
  singleBarrel: THREE.Mesh;
  doubleBarrels: THREE.Group;
  tripleBarrels: THREE.Group;
  orbMesh: THREE.Mesh;
  orbMat: THREE.MeshPhysicalMaterial;
  muzzleRing: THREE.Mesh;
  chargeRingMat: THREE.MeshBasicMaterial;
}

export function createTurretRig(accentColorHex: string, isMine: boolean): TurretRig {
  const root = new THREE.Group();
  const baseScale = isMine ? 1.28 : 0.92;
  root.scale.setScalar(baseScale);

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    metalness: 0.82,
    roughness: 0.22,
    clearcoat: 0.85,
  });
  const tealArmorMat = new THREE.MeshPhysicalMaterial({
    color: 0x063847,
    metalness: 0.45,
    roughness: 0.35,
    clearcoat: 0.6,
  });
  const orbMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentColorHex),
    emissive: new THREE.Color(accentColorHex),
    emissiveIntensity: 0.85,
    roughness: 0.1,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  // Ornate Octagonal Armored Pedestal
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.32, 0.46, 8), tealArmorMat);
  pedestal.position.y = 0.23;
  root.add(pedestal);

  const goldCollar = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.09, 10, 28), goldMat);
  goldCollar.rotation.x = Math.PI * 0.5;
  goldCollar.position.y = 0.46;
  root.add(goldCollar);

  const chargeRingMat = new THREE.MeshBasicMaterial({
    color: isMine ? 0xfacc15 : new THREE.Color(accentColorHex),
    transparent: true,
    opacity: isMine ? 0.35 : 0.18,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chargeRing = new THREE.Mesh(new THREE.RingGeometry(1.38, 1.56, 36), chargeRingMat);
  chargeRing.rotation.x = -Math.PI * 0.5;
  chargeRing.position.y = 0.04;
  root.add(chargeRing);

  // Rotating Turret Swivel
  const swivelGroup = new THREE.Group();
  swivelGroup.position.y = 0.56;
  root.add(swivelGroup);

  const barrelGroup = new THREE.Group();
  swivelGroup.add(barrelGroup);

  // Turret Dome Housing + Swept Golden Dragon Stabilizer Wings
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    tealArmorMat
  );
  barrelGroup.add(dome);

  const wingGeo = new THREE.ConeGeometry(0.18, 0.85, 5);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, goldMat);
    wing.position.set(-0.18, 0.24, side * 0.66);
    wing.rotation.set(side * 1.15, 0, 0.72);
    barrelGroup.add(wing);
  }

  // Glowing Crystal Core Orb
  const orbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12), orbMat);
  orbMesh.position.set(0, 0.48, 0);
  barrelGroup.add(orbMesh);

  // Barrel Geometry builder (+X is firing forward direction) with gilded muzzle band
  const makeBarrel = (radius: number, len: number, zOff: number, yOff = 0.18) => {
    const holder = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius, len, 12), goldMat);
    b.rotation.z = -Math.PI * 0.5;
    b.position.set(len * 0.5 + 0.32, yOff, zOff);
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.94, radius * 0.2, 8, 16),
      tealArmorMat
    );
    collar.rotation.y = Math.PI * 0.5;
    collar.position.set(len + 0.24, yOff, zOff);
    holder.add(b, collar);
    return holder;
  };

  const singleBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 1.22, 12), goldMat);
  singleBarrel.rotation.z = -Math.PI * 0.5;
  singleBarrel.position.set(0.93, 0.18, 0);
  barrelGroup.add(singleBarrel);

  const doubleBarrels = new THREE.Group();
  doubleBarrels.add(makeBarrel(0.15, 1.22, -0.23, 0.18), makeBarrel(0.15, 1.22, 0.23, 0.18));
  doubleBarrels.visible = false;
  barrelGroup.add(doubleBarrels);

  const tripleBarrels = new THREE.Group();
  tripleBarrels.add(
    makeBarrel(0.14, 1.3, 0, 0.31),
    makeBarrel(0.14, 1.2, -0.29, 0.14),
    makeBarrel(0.14, 1.2, 0.29, 0.14)
  );
  tripleBarrels.visible = false;
  barrelGroup.add(tripleBarrels);

  const muzzleRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.045, 8, 18),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
    })
  );
  muzzleRing.rotation.y = Math.PI * 0.5;
  muzzleRing.position.set(1.58, 0.18, 0);
  muzzleRing.visible = false;
  barrelGroup.add(muzzleRing);

  return {
    root,
    swivelGroup,
    barrelGroup,
    singleBarrel,
    doubleBarrels,
    tripleBarrels,
    orbMesh,
    orbMat,
    muzzleRing,
    chargeRingMat,
  };
}

export function updateTurretVisuals(
  rig: TurretRig,
  angle: number,
  betLevel: number,
  recoil: number,
  isOverdrive: boolean,
  timeSec: number,
  bonusEnergy = 0
) {
  // Align +X barrel to backend aim angle (rotation.y = -angle)
  rig.swivelGroup.rotation.y = -angle;
  rig.barrelGroup.position.x = -recoil * 0.34;

  rig.singleBarrel.visible = betLevel < 10;
  rig.doubleBarrels.visible = betLevel >= 10 && betLevel < 50;
  rig.tripleBarrels.visible = betLevel >= 50;
  rig.muzzleRing.visible = recoil > 0.35;

  const energyRatio = Math.max(0, Math.min(1, bonusEnergy / 100));
  if (isOverdrive) {
    rig.orbMat.emissive.setHex(0xfde047);
    rig.orbMat.emissiveIntensity = 1.2 + Math.sin(timeSec * 12) * 0.35;
    rig.chargeRingMat.opacity = 0.72 + Math.sin(timeSec * 10) * 0.2;
  } else {
    rig.orbMat.emissiveIntensity = 0.75 + energyRatio * 0.45;
    rig.chargeRingMat.opacity = 0.24 + energyRatio * 0.5;
  }
}

export interface CoinFlightItem {
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  progress: number;
  speed: number;
  spinOffset: number;
}

export interface NetBurstItem {
  mesh: THREE.Group;
  life: number;
  maxLife: number;
}

export interface ShockwaveItem {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface LightningItem {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

export class ArcadeEffectsManager {
  public root = new THREE.Group();
  private coinsMesh: THREE.InstancedMesh;
  private coins: CoinFlightItem[] = [];
  private nets: NetBurstItem[] = [];
  private rings: ShockwaveItem[] = [];
  private bolts: LightningItem[] = [];

  private coinGeo: THREE.CylinderGeometry;
  private coinMat: THREE.MeshPhysicalMaterial;
  private netRingGeo: THREE.TorusGeometry;
  private shockRingGeo: THREE.RingGeometry;
  private dummy = new THREE.Object3D();

  // Shared lock reticle
  public lockReticle: THREE.Group;

  constructor() {
    this.coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.06, 16);
    this.coinGeo.rotateX(Math.PI * 0.5);
    this.coinMat = new THREE.MeshPhysicalMaterial({
      map: getGoldCoinTexture(),
      color: 0xfde047,
      emissive: 0x92400e,
      emissiveIntensity: 0.3,
      metalness: 0.88,
      roughness: 0.16,
      clearcoat: 0.9,
    });
    this.coinsMesh = new THREE.InstancedMesh(this.coinGeo, this.coinMat, 140);
    this.coinsMesh.frustumCulled = false;
    this.coinsMesh.count = 0;
    this.root.add(this.coinsMesh);

    this.netRingGeo = new THREE.TorusGeometry(0.65, 0.04, 8, 24);
    this.netRingGeo.rotateX(Math.PI * 0.5);

    this.shockRingGeo = new THREE.RingGeometry(0.82, 1.0, 32);
    this.shockRingGeo.rotateX(-Math.PI * 0.5);

    // 3D Gold Target Lock Reticle
    this.lockReticle = new THREE.Group();
    const outerReticle = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.32, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    outerReticle.rotation.x = -Math.PI * 0.5;
    const innerReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.86, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    innerReticle.rotation.x = -Math.PI * 0.5;
    this.lockReticle.add(outerReticle, innerReticle);
    this.lockReticle.visible = false;
    this.root.add(this.lockReticle);
  }

  public spawnCoins(
    startX: number,
    startZ: number,
    targetX: number,
    targetZ: number,
    count: number
  ) {
    for (let i = 0; i < count; i++) {
      if (this.coins.length >= 140) break;
      this.coins.push({
        startX: startX + (Math.random() - 0.5) * 1.1,
        startZ: startZ + (Math.random() - 0.5) * 1.1,
        targetX,
        targetZ,
        progress: -i * 0.03,
        speed: 1.35 + Math.random() * 0.55,
        spinOffset: Math.random() * Math.PI * 2,
      });
    }
  }

  public spawnNetBurst(x: number, z: number, colorHex: string) {
    const group = new THREE.Group();
    group.position.set(x, 0.2, z);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex || '#fde047'),
      transparent: true,
      opacity: 0.85,
    });
    const m1 = new THREE.Mesh(this.netRingGeo, mat);
    const m2 = new THREE.Mesh(this.netRingGeo, mat);
    m2.scale.setScalar(0.55);
    group.add(m1, m2);
    this.root.add(group);
    this.nets.push({ mesh: group, life: 0.3, maxLife: 0.3 });
  }

  public spawnShockwave(x: number, z: number, maxScale = 6.5) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.shockRingGeo, mat);
    mesh.position.set(x, 0.15, z);
    this.root.add(mesh);
    this.rings.push({ mesh, life: 0.55, maxLife: 0.55, maxScale });
  }

  public spawnLightning(x1: number, z1: number, x2: number, z2: number) {
    const pts: THREE.Vector3[] = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jitter = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 0.85;
      pts.push(
        new THREE.Vector3(
          x1 + (x2 - x1) * t + jitter,
          0.35 + (i > 0 && i < steps ? Math.random() * 0.35 : 0),
          z1 + (z2 - z1) * t + jitter
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 1,
    });
    const line = new THREE.Line(geo, mat);
    this.root.add(line);
    this.bolts.push({ line, life: 0.42, maxLife: 0.42 });
  }

  public update(dt: number, timeSec: number) {
    // Update flying coins
    const aliveCoins: CoinFlightItem[] = [];
    let coinIdx = 0;
    for (const c of this.coins) {
      c.progress += c.speed * dt;
      if (c.progress >= 1) continue;
      aliveCoins.push(c);
      if (c.progress < 0) continue;

      const t = c.progress;
      const x = c.startX + (c.targetX - c.startX) * t;
      const z = c.startZ + (c.targetZ - c.startZ) * t;
      const arcY = 0.4 + Math.sin(t * Math.PI) * 2.4;
      this.dummy.position.set(x, arcY, z);
      this.dummy.rotation.set(t * 6, timeSec * 8 + c.spinOffset, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.coinsMesh.setMatrixAt(coinIdx, this.dummy.matrix);
      coinIdx += 1;
    }
    this.coins = aliveCoins;
    this.coinsMesh.count = coinIdx;
    this.coinsMesh.instanceMatrix.needsUpdate = true;

    // Update net bursts
    this.nets = this.nets.filter((n) => {
      n.life -= dt;
      if (n.life <= 0) {
        this.root.remove(n.mesh);
        n.mesh.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.Material) {
            child.material.dispose();
          }
        });
        return false;
      }
      const p = 1 - n.life / n.maxLife;
      n.mesh.scale.setScalar(0.65 + p * 1.45);
      n.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
          child.material.opacity = (1 - p) * 0.85;
        }
      });
      return true;
    });

    // Update shockwaves
    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      if (r.life <= 0) {
        this.root.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        return false;
      }
      const p = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(0.3 + p * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
      return true;
    });

    // Update lightning bolts
    this.bolts = this.bolts.filter((b) => {
      b.life -= dt;
      if (b.life <= 0) {
        this.root.remove(b.line);
        b.line.geometry.dispose();
        (b.line.material as THREE.Material).dispose();
        return false;
      }
      (b.line.material as THREE.LineBasicMaterial).opacity = b.life / b.maxLife;
      return true;
    });
  }

  public dispose() {
    this.coinGeo.dispose();
    this.coinMat.dispose();
    this.netRingGeo.dispose();
    this.shockRingGeo.dispose();
    this.lockReticle.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) child.material.dispose();
      }
    });
  }
}
