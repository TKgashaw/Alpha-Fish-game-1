import * as THREE from 'three';
import { getCausticTexture, getSeabedAlbedoTexture } from './proceduralTextures';

export interface OceanEnvironmentController {
  root: THREE.Group;
  update: (timeSec: number, dt: number) => void;
  dispose: () => void;
}

export function createOceanEnvironment(enableShadows: boolean): OceanEnvironmentController {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Portrait 3D Seafloor Reef Terrain (36 x 58 world units — fills 9:16 portrait frustum edge-to-edge)
  const floorGeo = new THREE.PlaneGeometry(36, 58, 40, 60);
  floorGeo.rotateX(-Math.PI / 2);
  const posAttr = floorGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const rCenter = Math.hypot(x, (z + 1.2) * 0.72);
    // Deep sunken emerald rune crater in the center + natural coral reef walls along left/right edges
    const crater = -Math.exp(-(rCenter * rCenter) / 48) * 1.05;
    const sideRidge = Math.max(0, (Math.abs(x) - 8.6) * 0.34);
    const ripple = Math.sin(x * 0.65) * Math.cos(z * 0.55) * 0.14;
    posAttr.setY(i, -2.9 + crater + sideRidge + ripple);
  }
  floorGeo.computeVertexNormals();
  disposables.push(floorGeo);

  const floorMat = new THREE.MeshStandardMaterial({
    map: getSeabedAlbedoTexture(),
    roughness: 0.78,
    metalness: 0.08,
    envMapIntensity: 0.55,
  });
  disposables.push(floorMat);

  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = enableShadows;
  root.add(floorMesh);

  // 2. Dual Counter-Drifting Overhead Water Caustic Layers
  const causticTex = getCausticTexture();
  causticTex.repeat.set(4, 6);
  const causticTex2 = causticTex.clone();
  causticTex2.repeat.set(3, 5);
  causticTex2.needsUpdate = true;
  disposables.push(causticTex2);

  const causticGeo = new THREE.PlaneGeometry(34, 54);
  causticGeo.rotateX(-Math.PI / 2);
  disposables.push(causticGeo);

  const causticMat1 = new THREE.MeshBasicMaterial({
    map: causticTex,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const causticMat2 = new THREE.MeshBasicMaterial({
    map: causticTex2,
    color: 0x99f6e4,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(causticMat1, causticMat2);

  const causticPlane1 = new THREE.Mesh(causticGeo, causticMat1);
  causticPlane1.position.y = -2.25;
  const causticPlane2 = new THREE.Mesh(causticGeo, causticMat2);
  causticPlane2.position.y = -2.05;
  root.add(causticPlane1, causticPlane2);

  // 3. Glowing Emerald & Gold Dragon Altar Rings in Central Crater
  const runeRingGeo = new THREE.RingGeometry(4.0, 4.55, 48);
  runeRingGeo.rotateX(-Math.PI / 2);
  const innerRuneGeo = new THREE.RingGeometry(2.6, 2.86, 40);
  innerRuneGeo.rotateX(-Math.PI / 2);
  const runeRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const goldRuneMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(runeRingGeo, innerRuneGeo, runeRingMat, goldRuneMat);

  const runeRing = new THREE.Mesh(runeRingGeo, runeRingMat);
  runeRing.position.set(0, -3.55, -1.2);
  const innerRuneRing = new THREE.Mesh(innerRuneGeo, goldRuneMat);
  innerRuneRing.position.set(0, -3.52, -1.2);
  root.add(runeRing, innerRuneRing);

  // 4. Twin Golden Imperial Reef Guardians (Composite Multi-Part 3D Flanking Structures)
  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    metalness: 0.88,
    roughness: 0.2,
    clearcoat: 0.9,
  });
  const jadeStoneMat = new THREE.MeshStandardMaterial({
    color: 0x0b4c57,
    roughness: 0.72,
    metalness: 0.14,
  });
  const lanternMat = new THREE.MeshPhysicalMaterial({
    color: 0xa7f3d0,
    emissive: 0x10b981,
    emissiveIntensity: 0.95,
    roughness: 0.15,
    clearcoat: 1.0,
  });
  const pillarBaseGeo = new THREE.CylinderGeometry(1.15, 1.5, 0.7, 8);
  const pillarShaftGeo = new THREE.CylinderGeometry(0.62, 0.88, 2.6, 8);
  const pillarCapGeo = new THREE.TorusGeometry(0.75, 0.14, 10, 20);
  const clawArchGeo = new THREE.TorusGeometry(1.55, 0.24, 10, 22, Math.PI * 0.88);
  const lanternGeo = new THREE.OctahedronGeometry(0.48, 1);
  disposables.push(
    goldTrimMat,
    jadeStoneMat,
    lanternMat,
    pillarBaseGeo,
    pillarShaftGeo,
    pillarCapGeo,
    clawArchGeo,
    lanternGeo
  );

  const guardianLanterns: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    for (const zPos of [-7.5, 4.5]) {
      const shrine = new THREE.Group();
      shrine.position.set(side * 10.6, -2.55, zPos);

      const base = new THREE.Mesh(pillarBaseGeo, jadeStoneMat);
      base.position.y = 0.35;
      base.receiveShadow = enableShadows;

      const shaft = new THREE.Mesh(pillarShaftGeo, jadeStoneMat);
      shaft.position.y = 1.65;
      shaft.castShadow = enableShadows;

      const cap = new THREE.Mesh(pillarCapGeo, goldTrimMat);
      cap.rotation.x = Math.PI * 0.5;
      cap.position.y = 2.95;

      const clawArch = new THREE.Mesh(clawArchGeo, goldTrimMat);
      clawArch.position.set(-side * 0.3, 2.1, 0);
      clawArch.rotation.y = side > 0 ? Math.PI : 0;
      clawArch.rotation.z = 0.35;
      clawArch.castShadow = enableShadows;

      const lantern = new THREE.Mesh(lanternGeo, lanternMat);
      lantern.position.set(-side * 0.45, 3.35, 0);
      guardianLanterns.push(lantern);

      shrine.add(base, shaft, cap, clawArch, lantern);
      root.add(shrine);
    }
  }

  // 5. Instanced Sea Rocks & Colorful Corals framing Left/Right Portrait Reef Walls
  const rockGeo = new THREE.DodecahedronGeometry(0.68, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x0c4454,
    roughness: 0.86,
    metalness: 0.06,
  });
  disposables.push(rockGeo, rockMat);

  const rockCount = 46;
  const rockInstanced = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInstanced.frustumCulled = false;
  rockInstanced.receiveShadow = enableShadows;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i++) {
    const onLeft = i % 2 === 0;
    const x = (onLeft ? -1 : 1) * (9.8 + (i % 4) * 1.15);
    const z = -22 + ((i * 2.8) % 44);
    const scaleXZ = 0.85 + (i % 4) * 0.42;
    const scaleY = 0.6 + (i % 3) * 0.55;
    dummy.position.set(x, -2.25, z);
    dummy.rotation.set((i * 0.4) % 1, i * 0.7, 0);
    dummy.scale.set(scaleXZ, scaleY, scaleXZ * 0.9);
    dummy.updateMatrix();
    rockInstanced.setMatrixAt(i, dummy.matrix);
  }
  rockInstanced.instanceMatrix.needsUpdate = true;
  root.add(rockInstanced);

  const coralGeo = new THREE.ConeGeometry(0.34, 1.45, 7);
  const coralMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.42,
    clearcoat: 0.45,
  });
  disposables.push(coralGeo, coralMat);

  const coralCount = 38;
  const coralInstanced = new THREE.InstancedMesh(coralGeo, coralMat, coralCount);
  coralInstanced.frustumCulled = false;
  const coralPalette = [0xf59e0b, 0x10b981, 0xf43f5e, 0x38bdf8, 0xfde047];
  const tempColor = new THREE.Color();

  for (let i = 0; i < coralCount; i++) {
    const sideX = i % 2 === 0 ? -1 : 1;
    const x = sideX * (9.4 + (i % 3) * 0.95);
    const z = -20 + ((i * 2.6) % 40);
    dummy.position.set(x, -1.9, z);
    dummy.rotation.set((i % 3 - 1) * 0.25, i * 1.1, sideX * -0.22);
    dummy.scale.setScalar(0.78 + (i % 4) * 0.26);
    dummy.updateMatrix();
    coralInstanced.setMatrixAt(i, dummy.matrix);
    tempColor.setHex(coralPalette[i % coralPalette.length]);
    coralInstanced.setColorAt(i, tempColor);
  }
  coralInstanced.instanceMatrix.needsUpdate = true;
  if (coralInstanced.instanceColor) coralInstanced.instanceColor.needsUpdate = true;
  root.add(coralInstanced);

  // 6. Volumetric Sunlit Water God-Rays along Portrait Depth
  const rayGeo = new THREE.ConeGeometry(3.4, 26, 16, 1, true);
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.06,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(rayGeo, rayMat);

  const rays: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const ray = new THREE.Mesh(rayGeo, rayMat);
    ray.position.set(-4.5 + i * 3.0, 9.5, -10 + i * 6.5);
    ray.rotation.z = -0.18;
    ray.rotation.x = 0.14;
    root.add(ray);
    rays.push(ray);
  }

  // 7. Rising 3D Glass Bubbles + Shimmering Gold Plankton Motes (InstancedMesh)
  const bubbleCount = 56;
  const bubbleGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xcffafe,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  disposables.push(bubbleGeo, bubbleMat);

  const bubblesMesh = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
  bubblesMesh.frustumCulled = false;
  const bubbleData = Array.from({ length: bubbleCount }, () => ({
    x: (Math.random() - 0.5) * 20,
    y: -2.4 + Math.random() * 6,
    z: (Math.random() - 0.5) * 35,
    speed: 0.7 + Math.random() * 1.15,
    scale: 0.55 + Math.random() * 1.15,
    wobblePhase: Math.random() * Math.PI * 2,
  }));
  root.add(bubblesMesh);

  const moteCount = 44;
  const moteGeo = new THREE.OctahedronGeometry(0.065, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(moteGeo, moteMat);
  const motesMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motesMesh.frustumCulled = false;
  const moteData = Array.from({ length: moteCount }, () => ({
    x: (Math.random() - 0.5) * 19,
    y: -1.8 + Math.random() * 4.5,
    z: (Math.random() - 0.5) * 34,
    speed: 0.28 + Math.random() * 0.45,
    phase: Math.random() * Math.PI * 2,
  }));
  root.add(motesMesh);

  // 8. Balanced Underwater 3-Point Lighting Rig (Warm Sunlit Key + Cool Ocean Fill + Rim + Emerald Altar)
  const hemi = new THREE.HemisphereLight(0x8ff8ff, 0x042630, 1.25);
  const keyLight = new THREE.DirectionalLight(0xfff0d1, 2.45);
  keyLight.position.set(11, 30, 14);
  if (enableShadows) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 56;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.0005;
  }

  const rimLight = new THREE.DirectionalLight(0x22d3ee, 1.35);
  rimLight.position.set(-12, 16, -20);

  const craterLight = new THREE.PointLight(0x10b981, 3.0, 24, 1.45);
  craterLight.position.set(0, -1.6, -1.2);

  root.add(hemi, keyLight, rimLight, craterLight);

  return {
    root,
    update: (timeSec: number, dt: number) => {
      // Counter-drift dual caustic layers
      causticTex.offset.x = (timeSec * 0.022) % 1;
      causticTex.offset.y = (timeSec * 0.014) % 1;
      causticTex2.offset.x = (-timeSec * 0.017) % 1;
      causticTex2.offset.y = (Math.sin(timeSec * 0.35) * 0.03) % 1;

      // Pulse emerald & gold rune altar
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 2.1);
      runeRingMat.opacity = 0.28 + pulse * 0.22;
      goldRuneMat.opacity = 0.22 + (1 - pulse) * 0.18;
      craterLight.intensity = 2.4 + pulse * 1.4;
      runeRing.rotation.z = timeSec * 0.1;
      innerRuneRing.rotation.z = -timeSec * 0.14;

      for (let i = 0; i < guardianLanterns.length; i++) {
        guardianLanterns[i].rotation.y = timeSec * 1.2 + i;
      }

      // Sway god rays
      for (let i = 0; i < rays.length; i++) {
        rays[i].rotation.z = -0.18 + Math.sin(timeSec * 0.42 + i) * 0.05;
      }

      // Rise & wobble 3D bubbles
      for (let i = 0; i < bubbleCount; i++) {
        const b = bubbleData[i];
        b.y += b.speed * dt;
        if (b.y > 4.2) {
          b.y = -2.4;
          b.x = (Math.random() - 0.5) * 20;
          b.z = (Math.random() - 0.5) * 35;
        }
        const wx = b.x + Math.sin(timeSec * 2.4 + b.wobblePhase) * 0.16;
        dummy.position.set(wx, b.y, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        bubblesMesh.setMatrixAt(i, dummy.matrix);
      }
      bubblesMesh.instanceMatrix.needsUpdate = true;

      // Drift golden plankton motes
      for (let i = 0; i < moteCount; i++) {
        const m = moteData[i];
        m.y += m.speed * dt;
        if (m.y > 3.2) {
          m.y = -1.8;
          m.x = (Math.random() - 0.5) * 19;
          m.z = (Math.random() - 0.5) * 34;
        }
        dummy.position.set(
          m.x + Math.cos(timeSec * 1.1 + m.phase) * 0.25,
          m.y,
          m.z + Math.sin(timeSec * 0.9 + m.phase) * 0.25
        );
        dummy.rotation.set(timeSec + m.phase, timeSec * 0.7, 0);
        dummy.scale.setScalar(0.75 + Math.sin(timeSec * 3 + m.phase) * 0.25);
        dummy.updateMatrix();
        motesMesh.setMatrixAt(i, dummy.matrix);
      }
      motesMesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
