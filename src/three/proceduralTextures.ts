import * as THREE from 'three';
import { FISH_SPECIES, type FishSpeciesId } from '../shared/gameCatalog';

let globalAnisotropy = 4;
const textureCache = new Map<string, THREE.CanvasTexture>();

export function setTextureMaxAnisotropy(maxAniso: number) {
  globalAnisotropy = Math.max(1, Math.min(8, maxAniso));
  for (const tex of textureCache.values()) {
    tex.anisotropy = globalAnisotropy;
    tex.needsUpdate = true;
  }
}

function registerTexture(key: string, canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = globalAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function disposeAllProceduralTextures() {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}

export function getScaleBumpTexture(): THREE.CanvasTexture {
  const key = 'scale_bump';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 16;
  const dx = size / cols;
  const dy = size / rows;

  for (let r = -1; r <= rows + 1; r++) {
    for (let c = -1; c <= cols + 1; c++) {
      const cx = (c + (r % 2 === 0 ? 0.5 : 0)) * dx;
      const cy = r * dy;
      const grad = ctx.createRadialGradient(cx, cy - dy * 0.15, 1, cx, cy, dx * 0.72);
      grad.addColorStop(0, '#f2f2f2');
      grad.addColorStop(0.65, '#9b9b9b');
      grad.addColorStop(1, '#3b3b3b');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, dx * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return registerTexture(key, canvas, false);
}

export function getFishAlbedoTexture(speciesId: FishSpeciesId): THREE.CanvasTexture {
  const key = `albedo_${speciesId}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const sp = FISH_SPECIES[speciesId];
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Counter-shaded organic fish skin: dorsal rich tint (v=0 & v=1) -> lateral shimmer -> pearl belly (v=0.5)
  // Using cylindrical U = head(0)->tail(1), V wraps around circumference with dorsal at 0/1 and belly at 0.5
  const skinGrad = ctx.createLinearGradient(0, 0, 0, h);
  skinGrad.addColorStop(0, sp.primaryColor);
  skinGrad.addColorStop(0.24, sp.primaryColor);
  skinGrad.addColorStop(0.42, sp.secondaryColor);
  skinGrad.addColorStop(0.58, sp.secondaryColor);
  skinGrad.addColorStop(0.76, sp.primaryColor);
  skinGrad.addColorStop(1, sp.primaryColor);
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle dorsal dark counter-shading
  const dorsalShade = ctx.createLinearGradient(0, 0, 0, h);
  dorsalShade.addColorStop(0, 'rgba(6, 18, 28, 0.36)');
  dorsalShade.addColorStop(0.2, 'rgba(6, 18, 28, 0.05)');
  dorsalShade.addColorStop(0.5, 'rgba(255, 255, 255, 0.25)');
  dorsalShade.addColorStop(0.8, 'rgba(6, 18, 28, 0.05)');
  dorsalShade.addColorStop(1, 'rgba(6, 18, 28, 0.36)');
  ctx.fillStyle = dorsalShade;
  ctx.fillRect(0, 0, w, h);

  // Species-specific realistic organic markings
  if (speciesId === 'clownfish') {
    const bands = [0.22, 0.52, 0.82];
    for (const bx of bands) {
      const x = bx * w;
      const bw = bx === 0.52 ? 44 : 32;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - bw * 0.6, 0, bw * 1.2, h);
      ctx.fillStyle = '#fff7ed';
      ctx.fillRect(x - bw * 0.45, 0, bw * 0.9, h);
    }
  } else if (speciesId === 'butterfly') {
    // Eye stripe + fine diagonal chevrons
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(w * 0.12, 0, 26, h);
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 10; i++) {
      const sx = w * 0.25 + i * 32;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + 18, h * 0.5);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }
  } else if (speciesId === 'lionfish') {
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 241, 242, 0.86)' : 'rgba(136, 19, 55, 0.72)';
      ctx.fillRect((i / 14) * w, 0, w / 28, h);
    }
  } else if (speciesId === 'puffer') {
    ctx.fillStyle = 'rgba(6, 78, 59, 0.45)';
    for (let i = 0; i < 42; i++) {
      const px = ((i * 67) % (w - 40)) + 20;
      const py = ((i * 53) % (h - 24)) + 12;
      ctx.beginPath();
      ctx.arc(px, py, 4 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (speciesId === 'sea_turtle') {
    // Hexagonal scute plates
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 8; c++) {
        const cx = (c + (r % 2) * 0.5) * 64;
        const cy = r * 54;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const vx = cx + Math.cos(a) * 28;
          const vy = cy + Math.sin(a) * 24;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(4, 120, 87, 0.65)' : 'rgba(6, 95, 70, 0.8)';
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (speciesId === 'lightning_eel') {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    for (let x = 0; x <= w; x += 24) {
      ctx.lineTo(x, h * 0.28 + Math.sin(x * 0.08) * 14);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    for (let x = 0; x <= w; x += 24) {
      ctx.lineTo(x, h * 0.72 + Math.cos(x * 0.08) * 14);
    }
    ctx.stroke();
  } else if (speciesId === 'golden_dragon') {
    // Rich imperial hammered gold with jade dorsal inlays & diamond dragon scales
    const dGrad = ctx.createLinearGradient(0, 0, 0, h);
    dGrad.addColorStop(0, '#b45309');
    dGrad.addColorStop(0.18, '#f59e0b');
    dGrad.addColorStop(0.5, '#fef08a');
    dGrad.addColorStop(0.82, '#f59e0b');
    dGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = dGrad;
    ctx.fillRect(0, 0, w, h);

    // Emerald belly ridge
    ctx.fillStyle = 'rgba(16, 185, 129, 0.55)';
    ctx.fillRect(0, h * 0.43, w, h * 0.14);

    // Embossed gold scale scallops
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 20; c++) {
        const sx = (c + (r % 2) * 0.5) * 26;
        const sy = r * 26;
        ctx.beginPath();
        ctx.arc(sx, sy, 14, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      }
    }
  } else if (speciesId === 'hammerhead' || speciesId === 'manta_ray') {
    // Subtle gill slits near head + mottled ocean highlights
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 3;
    for (let g = 0; g < 4; g++) {
      const gx = w * (0.18 + g * 0.032);
      ctx.beginPath();
      ctx.moveTo(gx, h * 0.25);
      ctx.lineTo(gx - 6, h * 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, h * 0.75);
      ctx.lineTo(gx - 6, h * 0.58);
      ctx.stroke();
    }
  }

  // Universal shimmering fine scale lattice overlay for natural wet fish glint
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.25;
  for (let r = 0; r < 14; r++) {
    for (let c = 0; c < 28; c++) {
      const sx = (c + (r % 2) * 0.5) * 19;
      const sy = r * 19;
      ctx.beginPath();
      ctx.arc(sx, sy, 10, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.stroke();
    }
  }

  return registerTexture(key, canvas, true);
}

export function getFinTexture(primaryHex: string, accentHex: string): THREE.CanvasTexture {
  const key = `fin_${primaryHex}_${accentHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(0.65, accentHex);
  grad.addColorStop(1, 'rgba(255,255,255,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Radial organic fin rays
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 14; i++) {
    const yEnd = (i / 14) * h;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5 + (yEnd - h * 0.5) * 0.35);
    ctx.lineTo(w, yEnd);
    ctx.stroke();
  }

  // Soft feathered edge alpha mask
  ctx.globalCompositeOperation = 'destination-in';
  const alphaGrad = ctx.createLinearGradient(0, 0, w, 0);
  alphaGrad.addColorStop(0, 'rgba(255,255,255,0.96)');
  alphaGrad.addColorStop(0.7, 'rgba(255,255,255,0.72)');
  alphaGrad.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = alphaGrad;
  ctx.fillRect(0, 0, w, h);

  const tex = registerTexture(key, canvas, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function getSeabedAlbedoTexture(): THREE.CanvasTexture {
  const key = 'seabed_albedo_portrait';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createRadialGradient(w / 2, h * 0.46, 28, w / 2, h * 0.46, h * 0.56);
  bg.addColorStop(0, '#0f6a66');
  bg.addColorStop(0.28, '#0b5160');
  bg.addColorStop(0.65, '#052b3b');
  bg.addColorStop(1, '#02151f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Rippled seabed sand waves
  ctx.strokeStyle = 'rgba(125, 249, 255, 0.085)';
  ctx.lineWidth = 3.5;
  for (let y = 14; y < h; y += 22) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 20) {
      const yy = y + Math.sin(x * 0.032 + y * 0.04) * 5;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Scattered sunken gold flecks across the sandbar
  for (let i = 0; i < 90; i++) {
    const gx = ((i * 173 + 29) % (w - 40)) + 20;
    const gy = ((i * 293 + 47) % (h - 60)) + 30;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(253, 224, 71, 0.24)' : 'rgba(52, 211, 153, 0.18)';
    ctx.beginPath();
    ctx.arc(gx, gy, 1.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  // Central Golden Dragon Emerald Rune Crater
  ctx.save();
  ctx.translate(w / 2, h * 0.46);
  const craterGlow = ctx.createRadialGradient(0, 0, 12, 0, 0, 175);
  craterGlow.addColorStop(0, 'rgba(52, 211, 153, 0.48)');
  craterGlow.addColorStop(0.48, 'rgba(16, 185, 129, 0.24)');
  craterGlow.addColorStop(1, 'rgba(6, 78, 59, 0)');
  ctx.fillStyle = craterGlow;
  ctx.beginPath();
  ctx.arc(0, 0, 175, 0, Math.PI * 2);
  ctx.fill();

  // Outer emerald & gold concentric dragon rune rings
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 134, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.46)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([18, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, 102, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(253, 224, 71, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(253, 224, 71, 0.55)' : 'rgba(167, 243, 208, 0.48)';
    ctx.fillRect(108, -3, 18, 6);
    ctx.restore();
  }
  ctx.restore();

  const tex = registerTexture(key, canvas, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function getCausticTexture(): THREE.CanvasTexture {
  const key = 'caustic_light_hd';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const pts = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 157 + 31) % size,
    y: (i * 113 + 67) % size,
  }));

  ctx.strokeStyle = 'rgba(125, 249, 255, 0.28)';
  ctx.lineWidth = 3.5;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d < 138) {
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.quadraticCurveTo(
          (pts[i].x + pts[j].x) * 0.5 + 14,
          (pts[i].y + pts[j].y) * 0.5 - 14,
          pts[j].x,
          pts[j].y
        );
        ctx.stroke();
      }
    }
  }

  return registerTexture(key, canvas, true);
}

export function getGoldCoinTexture(): THREE.CanvasTexture {
  const key = 'gold_coin';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(44, 40, 6, 64, 64, 62);
  grad.addColorStop(0, '#fef9c3');
  grad.addColorStop(0.55, '#facc15');
  grad.addColorStop(1, '#b45309');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();

  // Traditional square coin center emblem
  ctx.fillStyle = '#92400e';
  ctx.fillRect(50, 50, 28, 28);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(54, 54, 20, 20);

  const tex = registerTexture(key, canvas, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
