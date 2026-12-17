import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Flame } from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  FISH_SPECIES,
  getSeatLayouts,
  type BulletSnapshot,
  type FishSnapshot,
  type KillEvent,
  type RoomPublicState,
} from '../shared/gameCatalog';
import {
  animateFishRig,
  buildFishRig,
  disposeFishAssets,
  type FishRig,
} from '../three/fishModels';
import { createOceanEnvironment } from '../three/oceanEnvironment';
import {
  ArcadeEffectsManager,
  createTurretRig,
  updateTurretVisuals,
  type TurretRig,
} from '../three/arcadeEffects';
import {
  disposeAllProceduralTextures,
  setTextureMaxAnisotropy,
} from '../three/proceduralTextures';

export const MY_CANNON_X = ARENA_WIDTH / 2;
export const MY_CANNON_Y = ARENA_HEIGHT - 145;

const WORLD_SCALE = 0.02;

function arenaToWorldX(ax: number): number {
  return (ax - ARENA_WIDTH * 0.5) * WORLD_SCALE;
}

function arenaToWorldZ(ay: number): number {
  return (ay - ARENA_HEIGHT * 0.5) * WORLD_SCALE;
}

function worldToArenaX(wx: number): number {
  return wx / WORLD_SCALE + ARENA_WIDTH * 0.5;
}

function worldToArenaY(wz: number): number {
  return wz / WORLD_SCALE + ARENA_HEIGHT * 0.5;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return true;
  }
}

interface FloatingText {
  wx: number;
  wy: number;
  wz: number;
  text: string;
  isBig: boolean;
  life: number;
  maxLife: number;
}

export interface ArenaTelemetryRef {
  fishes: FishSnapshot[];
  bullets: BulletSnapshot[];
  killsQueue: KillEvent[];
  seatAngles: Map<number, { angle: number; lockedFishId: string | null }>;
}

interface OceanArenaCanvasProps {
  room: RoomPublicState;
  mySeatIndex: number | null;
  lockedFishId: string | null;
  autoFire: boolean;
  portraitMode?: boolean;
  telemetryRef: React.MutableRefObject<ArenaTelemetryRef>;
  onAim: (angle: number, lockedFishId: string | null) => void;
  onFire: (
    angle: number,
    lockedFishId: string | null,
    originX: number,
    originY: number
  ) => void;
  onLockFish: (fishId: string | null) => void;
}

const SEAT_BAR_COLORS = ['#eab308', '#2563eb', '#dc2626', '#16a34a', '#7c3aed', '#db2777'];

function getTopEdgePosition(
  seatIndex: number,
  myIdx: number | null,
  capacity: number
): { x: number; y: number } {
  const topSlots = Math.max(1, capacity - 1);
  let rank = 0;
  for (let i = 0; i < capacity; i++) {
    if (i === myIdx) continue;
    if (i === seatIndex) break;
    rank += 1;
  }
  const spacing = ARENA_WIDTH / (topSlots + 1);
  return {
    x: Math.round(spacing * (rank + 1)),
    y: 78,
  };
}

export function OceanArenaCanvas({
  room,
  mySeatIndex,
  lockedFishId,
  autoFire,
  portraitMode = false,
  telemetryRef,
  onAim,
  onFire,
  onLockFish,
}: OceanArenaCanvasProps) {
  const webglMountRef = useRef<HTMLDivElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const aimAngleRef = useRef<number>(-Math.PI / 2);
  const fireHeldRef = useRef<boolean>(false);
  const firePointerIdRef = useRef<number | null>(null);
  const lastShotAtRef = useRef<number>(0);
  const [fireActiveUi, setFireActiveUi] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const analogBaseRef = useRef<HTMLDivElement | null>(null);
  const analogKnobRef = useRef<HTMLDivElement | null>(null);
  const analogPointerIdRef = useRef<number | null>(null);
  const [analogActiveUi, setAnalogActiveUi] = useState(false);

  const keysHeldRef = useRef<{ left: boolean; right: boolean; space: boolean }>({
    left: false,
    right: false,
    space: false,
  });

  const canvasDraggingRef = useRef<boolean>(false);
  const lastTouchTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });

  const smoothFishRef = useRef<Map<string, FishSnapshot>>(new Map());
  const smoothBulletRef = useRef<Map<string, BulletSnapshot>>(new Map());
  const recoilRef = useRef<Map<number, number>>(new Map());
  const textsRef = useRef<FloatingText[]>([]);

  // Three.js camera/raycaster refs exposed for pointer interaction
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const swimPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const pointerNdcRef = useRef<THREE.Vector2>(new THREE.Vector2());
  const planeHitRef = useRef<THREE.Vector3>(new THREE.Vector3());

  const { t } = useLanguage();

  const propsRef = useRef({
    room,
    mySeatIndex,
    lockedFishId,
    autoFire,
    portraitMode,
    onAim,
    onFire,
    onLockFish,
    seatWord: t.seatWord,
    seatUpper: t.seatUpper,
    birrUnit: t.birrUnit,
  });
  propsRef.current = {
    room,
    mySeatIndex,
    lockedFishId,
    autoFire,
    portraitMode,
    onAim,
    onFire,
    onLockFish,
    seatWord: t.seatWord,
    seatUpper: t.seatUpper,
    birrUnit: t.birrUnit,
  };

  const getEffectiveAimAngle = (): number => {
    const { lockedFishId: lockId } = propsRef.current;
    if (lockId) {
      const lockedFish = smoothFishRef.current.get(lockId);
      if (lockedFish) {
        const dx = lockedFish.x - MY_CANNON_X;
        const dy = Math.min(-24, lockedFish.y - MY_CANNON_Y);
        return Math.max(-Math.PI + 0.08, Math.min(-0.08, Math.atan2(dy, dx)));
      }
    }
    return aimAngleRef.current;
  };

  const triggerCannonShot = () => {
    const { room: curRoom, mySeatIndex: seatIdx, lockedFishId: lockId } = propsRef.current;
    if (seatIdx === null) return;
    const seat = curRoom.seats[seatIdx];
    const isOverdrive = seat ? seat.overdriveUntil > Date.now() : false;
    const fireCooldown = isOverdrive ? 120 : 190;
    const now = performance.now();
    if (now - lastShotAtRef.current < fireCooldown) return;
    lastShotAtRef.current = now;

    const angle = getEffectiveAimAngle();
    recoilRef.current.set(seatIdx, 1.0);
    propsRef.current.onFire(angle, lockId, MY_CANNON_X, MY_CANNON_Y);
  };

  // Continuous fire loop for Fire Button hold, Spacebar, and Auto-Fire
  useEffect(() => {
    const interval = setInterval(() => {
      const { mySeatIndex: seatIdx, autoFire: auto } = propsRef.current;
      if (seatIdx === null) return;
      if (!auto && !fireHeldRef.current && !keysHeldRef.current.space) return;
      triggerCannonShot();
    }, 45);
    return () => clearInterval(interval);
  }, []);

  // Reset held inputs on seat change / blur / tab switch / global pointer release
  useEffect(() => {
    const clearHeldInputs = () => {
      fireHeldRef.current = false;
      firePointerIdRef.current = null;
      setFireActiveUi(false);
      canvasDraggingRef.current = false;
      keysHeldRef.current = { left: false, right: false, space: false };
      analogPointerIdRef.current = null;
      setAnalogActiveUi(false);
      if (analogKnobRef.current) {
        analogKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      }
    };

    const onGlobalPointerEnd = (e: PointerEvent) => {
      if (firePointerIdRef.current === e.pointerId) {
        fireHeldRef.current = false;
        firePointerIdRef.current = null;
        setFireActiveUi(false);
      }
      if (analogPointerIdRef.current === e.pointerId) {
        analogPointerIdRef.current = null;
        setAnalogActiveUi(false);
        if (analogKnobRef.current) {
          analogKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
        }
      }
    };

    if (mySeatIndex === null) {
      clearHeldInputs();
    }

    const onVisibility = () => {
      if (document.hidden) clearHeldInputs();
    };
    window.addEventListener('blur', clearHeldInputs);
    window.addEventListener('pointerup', onGlobalPointerEnd);
    window.addEventListener('pointercancel', onGlobalPointerEnd);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', clearHeldInputs);
      window.removeEventListener('pointerup', onGlobalPointerEnd);
      window.removeEventListener('pointercancel', onGlobalPointerEnd);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mySeatIndex]);

  // Desktop keyboard support (ArrowLeft/A, ArrowRight/D, Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysHeldRef.current.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysHeldRef.current.right = true;
      } else if (e.code === 'Space' && propsRef.current.mySeatIndex !== null) {
        e.preventDefault();
        if (!keysHeldRef.current.space) {
          keysHeldRef.current.space = true;
          triggerCannonShot();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysHeldRef.current.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysHeldRef.current.right = false;
      } else if (e.code === 'Space') {
        keysHeldRef.current.space = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main Three.js WebGL 3D Ocean Arena Initialization (runs once)
  useEffect(() => {
    const mountEl = webglMountRef.current;
    if (!mountEl) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError('3D WebGL display is unavailable on this browser.');
      return;
    }
    setWebglError(null);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    setTextureMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x042833);
    scene.fog = new THREE.FogExp2(0x042833, 0.0135);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 160);
    camera.position.set(0, 29.5, 13.5);
    camera.lookAt(0, -0.5, 0.4);
    cameraRef.current = camera;

    const oceanEnv = createOceanEnvironment(!isSoftwareGl);
    scene.add(oceanEnv.root);

    const fxMgr = new ArcadeEffectsManager();
    scene.add(fxMgr.root);

    // 3D Aim Sight Laser Line
    const aimPts = [new THREE.Vector3(0, 0.4, 0), new THREE.Vector3(0, 0.4, -10)];
    const aimLineGeo = new THREE.BufferGeometry().setFromPoints(aimPts);
    const aimLineMat = new THREE.LineDashedMaterial({
      color: 0xfde047,
      dashSize: 0.45,
      gapSize: 0.35,
      transparent: true,
      opacity: 0.72,
    });
    const aimLine = new THREE.Line(aimLineGeo, aimLineMat);
    aimLine.visible = false;
    scene.add(aimLine);

    // Maps for live 3D fish rigs, 3D bullet shells, and 3D turrets
    const fishRigs = new Map<string, FishRig>();
    const bulletMeshes = new Map<string, THREE.Mesh>();
    const turretRigs = new Map<number, TurretRig>();

    // Shared 3D Torpedo Bullet Geometry
    const bulletGeo = new THREE.CapsuleGeometry(0.18, 0.48, 8, 12);
    bulletGeo.rotateZ(Math.PI * 0.5);

    // Pre-allocated vectors for HUD projection (zero GC in loop)
    const projVec = new THREE.Vector3();
    const aimStartVec = new THREE.Vector3();
    const aimEndVec = new THREE.Vector3();

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let lastSizeW = 0;
    let lastSizeH = 0;
    const syncRendererSize = () => {
      const w = Math.max(1, mountEl.clientWidth);
      const h = Math.max(1, mountEl.clientHeight);
      if (w !== lastSizeW || h !== lastSizeH) {
        lastSizeW = w;
        lastSizeH = h;
        renderer.setSize(w, h, false);
        const aspect = w / h;
        camera.aspect = aspect;

        // True 9:16 Portrait Camera Framing: fills 1080x1920 ocean edge-to-edge with natural depth tilt
        camera.fov = 44;
        const vFovRad = THREE.MathUtils.degToRad(camera.fov);
        const tanHalfV = Math.tan(vFovRad * 0.5);
        const needDistForWidth = 10.8 / (tanHalfV * Math.max(0.42, aspect));
        const needDistForHeight = 19.2 / tanHalfV;
        const dist = Math.max(needDistForWidth, needDistForHeight * 0.96);
        camera.position.set(0, dist * 0.93, dist * 0.36);
        camera.lookAt(0, -0.5, 0.4);
        camera.updateProjectionMatrix();
      }

      const hud = hudCanvasRef.current;
      if (hud) {
        const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
        const tw = Math.max(1, Math.round(w * dpr));
        const th = Math.max(1, Math.round(h * dpr));
        if (hud.width !== tw || hud.height !== th) {
          hud.width = tw;
          hud.height = th;
        }
      }
    };

    syncRendererSize();
    const resizeObs = new ResizeObserver(syncRendererSize);
    resizeObs.observe(mountEl);

    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;
    let lastPerf = performance.now();

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (sync) {
            gl.flush();
            const poll = () => {
              if (disposed) {
                try {
                  gl.deleteSync(sync);
                } catch {
                  // ignore
                }
                return;
              }
              try {
                const status = gl.clientWaitSync(sync, 0, 0);
                if (status === gl.TIMEOUT_EXPIRED) {
                  timeoutId = window.setTimeout(poll, 4);
                } else {
                  gl.deleteSync(sync);
                  timeoutId = window.setTimeout(cb, 80);
                }
              } catch {
                timeoutId = window.setTimeout(cb, 80);
              }
            };
            poll();
            return;
          }
        }
      } catch {
        // Fallback to timer if WebGL fenceSync is unsupported
      }
      timeoutId = window.setTimeout(cb, 80);
    };

    const drawHudOverlay = (w: number, h: number, nowMs: number, dt: number) => {
      const hud = hudCanvasRef.current;
      if (!hud) return;
      const ctx = hud.getContext('2d');
      if (!ctx) return;

      const scaleX = hud.width / Math.max(1, w);
      const scaleY = hud.height / Math.max(1, h);
      ctx.save();
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const compact = w < 640;

      // 1. Project Floating Embossed Gold Payout Numbers ("1500")
      textsRef.current = textsRef.current.filter((ft) => {
        ft.life -= dt;
        ft.wy += 1.45 * dt;
        if (ft.life <= 0) return false;

        projVec.set(ft.wx, ft.wy, ft.wz).project(camera);
        if (projVec.z > 1) return true;
        const sx = (projVec.x * 0.5 + 0.5) * w;
        const sy = (-projVec.y * 0.5 + 0.5) * h;

        const age = ft.maxLife - ft.life;
        const popScale = 1 + Math.sin(Math.min(1, age * 4.5) * Math.PI) * 0.32;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = Math.min(1, ft.life / 0.42);
        const fontSize = (ft.isBig ? 34 : 24) * (compact ? 0.84 : 1);
        ctx.font = `900 ${Math.round(fontSize)}px "Cinzel", "JetBrains Mono", serif`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = ft.isBig ? 7 : 5;
        ctx.strokeText(ft.text, 0, 0);
        const grad = ctx.createLinearGradient(0, -fontSize * 0.8, 0, 4);
        grad.addColorStop(0, '#fef9c3');
        grad.addColorStop(0.5, '#facc15');
        grad.addColorStop(1, '#ca8a04');
        ctx.fillStyle = grad;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
        return true;
      });

      // 2. Project Crisp Arcade Station Badges right beside each 3D turret
      const activeSeats = propsRef.current.room.seats;
      const myIdx = propsRef.current.mySeatIndex;
      const cap = propsRef.current.room.seatCapacity;
      const layouts = getSeatLayouts(cap);
      const occupiedOthers = activeSeats.filter(
        (s, idx) => idx !== myIdx && s.occupied
      ).length;
      const otherPlateW = compact
        ? Math.max(66, Math.min(92, Math.floor((w - 16) / Math.max(1, occupiedOthers)) - 4))
        : 122;

      for (let i = 0; i < activeSeats.length; i++) {
        const s = activeSeats[i];
        const isMine = i === myIdx;
        if (!isMine && compact && !s.occupied) continue;

        const pos = isMine
          ? { x: MY_CANNON_X, y: MY_CANNON_Y }
          : getTopEdgePosition(i, myIdx, cap);
        const wx = arenaToWorldX(pos.x);
        const wz = arenaToWorldZ(pos.y);

        projVec.set(wx, 0.2, wz + (isMine ? 1.15 : -1.0)).project(camera);
        if (projVec.z > 1) continue;
        const sx = (projVec.x * 0.5 + 0.5) * w;
        const sy = (-projVec.y * 0.5 + 0.5) * h;

        const barColor = isMine
          ? '#eab308'
          : layouts[i]?.color ?? SEAT_BAR_COLORS[(i + 1) % SEAT_BAR_COLORS.length];
        const plateW = isMine ? (compact ? 142 : 176) : otherPlateW;
        const plateH = isMine ? (compact ? 26 : 30) : compact ? 20 : 24;
        const px = Math.max(6, Math.min(w - plateW - 6, sx - plateW / 2));
        const py = isMine
          ? Math.min(h - plateH - 6, sy)
          : Math.max(6, sy - plateH * 0.5);

        ctx.save();
        ctx.fillStyle = 'rgba(4, 21, 27, 0.88)';
        ctx.strokeStyle = isMine ? '#fde047' : 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = isMine ? 1.8 : 1.1;
        ctx.beginPath();
        drawRoundedRect(ctx, px, py, plateW, plateH, 6);
        ctx.fill();
        ctx.stroke();

        // Colored accent pill bar on left
        ctx.fillStyle = barColor;
        ctx.beginPath();
        drawRoundedRect(ctx, px + 2, py + 2, 5, plateH - 4, 3);
        ctx.fill();

        if (s.occupied) {
          const isOd = s.overdriveUntil > nowMs;
          ctx.fillStyle = '#f8fafc';
          ctx.font = `700 ${isMine ? (compact ? 10 : 12) : compact ? 9 : 10}px "Plus Jakarta Sans", "Noto Sans Ethiopic", sans-serif`;
          ctx.textAlign = 'left';
          const nameTxt = (s.displayName ?? `${propsRef.current.seatWord} ${i + 1}`).slice(
            0,
            isMine ? 10 : 7
          );
          ctx.fillText(nameTxt, px + 10, py + (isMine ? 12 : 10));

          ctx.fillStyle = isOd ? '#fde047' : '#34d399';
          ctx.font = `700 ${isMine ? (compact ? 11 : 12) : compact ? 9 : 10}px "JetBrains Mono", "Noto Sans Ethiopic", monospace`;
          ctx.fillText(`${s.balanceBirr.toLocaleString()} ${propsRef.current.birrUnit}`, px + 10, py + plateH - 5);

          ctx.fillStyle = '#fde047';
          ctx.textAlign = 'right';
          ctx.font = `700 ${isMine ? (compact ? 10 : 11) : 9}px "JetBrains Mono", "Noto Sans Ethiopic", monospace`;
          ctx.fillText(`${s.betLevel}`, px + plateW - 6, py + (isMine ? 12 : 10));
        } else {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
          ctx.font = `700 ${compact ? 9 : 10}px "JetBrains Mono", "Noto Sans Ethiopic", monospace`;
          ctx.textAlign = 'center';
          ctx.fillText(`${propsRef.current.seatUpper} ${i + 1}`, px + plateW / 2 + 2, py + plateH / 2 + 3.5);
        }
        ctx.restore();
      }

      ctx.restore();
    };

    const tickFrame = () => {
      if (disposed) return;
      try {
        const nowPerf = performance.now();
        const dt = Math.min(0.05, (nowPerf - lastPerf) / 1000);
        lastPerf = nowPerf;
        const nowMs = Date.now();
        const timeSec = nowPerf / 1000;

        // Apply desktop keyboard aiming
        if (propsRef.current.mySeatIndex !== null) {
          let moved = false;
          if (keysHeldRef.current.left) {
            aimAngleRef.current = Math.max(-Math.PI + 0.08, aimAngleRef.current - 2.3 * dt);
            moved = true;
          }
          if (keysHeldRef.current.right) {
            aimAngleRef.current = Math.min(-0.08, aimAngleRef.current + 2.3 * dt);
            moved = true;
          }
          if (moved) {
            if (propsRef.current.lockedFishId) {
              propsRef.current.onLockFish(null);
            }
            propsRef.current.onAim(aimAngleRef.current, null);
          }
        }

        syncRendererSize();
        oceanEnv.update(timeSec, dt);

        // Sync & Animate 3D Fishes
        const serverFishes = telemetryRef.current.fishes;
        const seenFishIds = new Set<string>();
        for (const sf of serverFishes) {
          seenFishIds.add(sf.id);
          let existing = smoothFishRef.current.get(sf.id);
          if (!existing) {
            existing = { ...sf };
            smoothFishRef.current.set(sf.id, existing);
          } else {
            existing.x += (sf.x - existing.x) * 0.36;
            existing.y += (sf.y - existing.y) * 0.36;
            existing.angle = sf.angle;
            existing.hitFlashUntil = sf.hitFlashUntil;
          }

          let rig = fishRigs.get(sf.id);
          if (!rig) {
            rig = buildFishRig(sf.speciesId);
            fishRigs.set(sf.id, rig);
            scene.add(rig.root);
          }
          const wx = arenaToWorldX(existing.x);
          const wz = arenaToWorldZ(existing.y);
          animateFishRig(rig, timeSec, wx, wz, existing.angle, existing.hitFlashUntil > nowMs);
        }
        for (const [id, rig] of fishRigs.entries()) {
          if (!seenFishIds.has(id)) {
            scene.remove(rig.root);
            rig.root.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                if (Array.isArray(child.material)) {
                  for (const mat of child.material) mat.dispose();
                } else if (child.material instanceof THREE.Material) {
                  child.material.dispose();
                }
              }
            });
            fishRigs.delete(id);
            smoothFishRef.current.delete(id);
          }
        }

        // Target lock 3D reticle
        const lockId = propsRef.current.lockedFishId;
        const lockedFish = lockId ? smoothFishRef.current.get(lockId) : null;
        if (lockedFish) {
          fxMgr.lockReticle.visible = true;
          fxMgr.lockReticle.position.set(
            arenaToWorldX(lockedFish.x),
            0.35,
            arenaToWorldZ(lockedFish.y)
          );
          fxMgr.lockReticle.rotation.y = timeSec * 2.8;
        } else {
          fxMgr.lockReticle.visible = false;
        }

        // Sync & Animate 3D Bullets
        const serverBullets = telemetryRef.current.bullets;
        const seenBulletIds = new Set<string>();
        for (const sb of serverBullets) {
          seenBulletIds.add(sb.id);
          let existing = smoothBulletRef.current.get(sb.id);
          if (!existing) {
            existing = { ...sb };
            smoothBulletRef.current.set(sb.id, existing);
            if (sb.seatIndex !== propsRef.current.mySeatIndex) {
              recoilRef.current.set(sb.seatIndex, 1.0);
            }
          } else {
            existing.x += (sb.x - existing.x) * 0.55;
            existing.y += (sb.y - existing.y) * 0.55;
            existing.vx = sb.vx;
            existing.vy = sb.vy;
          }
          existing.x += existing.vx * dt;
          existing.y += existing.vy * dt;

          let bMesh = bulletMeshes.get(sb.id);
          if (!bMesh) {
            const bMat = new THREE.MeshPhysicalMaterial({
              color: sb.isOverdrive ? 0xfde047 : new THREE.Color(sb.color || '#38bdf8'),
              emissive: sb.isOverdrive ? 0xf59e0b : new THREE.Color(sb.color || '#38bdf8'),
              emissiveIntensity: 1.15,
              roughness: 0.15,
              clearcoat: 1.0,
            });
            bMesh = new THREE.Mesh(bulletGeo, bMat);
            bMesh.scale.setScalar(sb.betLevel >= 25 ? 1.35 : 1.0);
            bulletMeshes.set(sb.id, bMesh);
            scene.add(bMesh);
          }
          bMesh.position.set(arenaToWorldX(existing.x), 0.35, arenaToWorldZ(existing.y));
          bMesh.rotation.y = -Math.atan2(existing.vy, existing.vx);
        }
        for (const [id, bMesh] of bulletMeshes.entries()) {
          if (!seenBulletIds.has(id)) {
            const old = smoothBulletRef.current.get(id);
            if (old) {
              fxMgr.spawnNetBurst(
                arenaToWorldX(old.x),
                arenaToWorldZ(old.y),
                old.isOverdrive ? '#fde047' : old.color
              );
            }
            scene.remove(bMesh);
            (bMesh.material as THREE.Material).dispose();
            bulletMeshes.delete(id);
            smoothBulletRef.current.delete(id);
          }
        }

        // Consume queued kill events for 3D coins, shockwaves, lightning, and payout numbers
        while (telemetryRef.current.killsQueue.length > 0) {
          const kill = telemetryRef.current.killsQueue.shift()!;
          const kx = arenaToWorldX(kill.x);
          const kz = arenaToWorldZ(kill.y);
          const isMyKill = kill.seatIndex === propsRef.current.mySeatIndex;
          const target2D = isMyKill
            ? { x: MY_CANNON_X, y: MY_CANNON_Y }
            : getTopEdgePosition(
                kill.seatIndex,
                propsRef.current.mySeatIndex,
                propsRef.current.room.seatCapacity
              );

          fxMgr.spawnCoins(
            kx,
            kz,
            arenaToWorldX(target2D.x),
            arenaToWorldZ(target2D.y),
            kill.multiplier >= 40 ? 18 : 8
          );

          textsRef.current.push({
            wx: kx,
            wy: 0.85,
            wz: kz,
            text: `${kill.payout.toLocaleString()}`,
            isBig: kill.multiplier >= 20 || kill.payout >= 100,
            life: 1.45,
            maxLife: 1.45,
          });

          if (kill.effectType === 'bomb' || kill.effectType === 'boss') {
            fxMgr.spawnShockwave(kx, kz, kill.effectType === 'boss' ? 8.5 : 6.2);
          }
          if (kill.chainTargets) {
            for (const ct of kill.chainTargets) {
              fxMgr.spawnLightning(kx, kz, arenaToWorldX(ct.x), arenaToWorldZ(ct.y));
            }
          }
        }

        fxMgr.update(dt, timeSec);

        // Sync & Animate 3D Turret Stations
        const activeSeats = propsRef.current.room.seats;
        const myIdx = propsRef.current.mySeatIndex;
        const cap = propsRef.current.room.seatCapacity;
        const seenSeats = new Set<number>();

        for (let i = 0; i < activeSeats.length; i++) {
          const s = activeSeats[i];
          const isMine = i === myIdx;
          if (!isMine && propsRef.current.portraitMode && !s.occupied) continue;

          seenSeats.add(i);
          let rig = turretRigs.get(i);
          if (!rig) {
            const color = isMine ? '#eab308' : SEAT_BAR_COLORS[(i + 1) % SEAT_BAR_COLORS.length];
            rig = createTurretRig(color, isMine);
            turretRigs.set(i, rig);
            scene.add(rig.root);
          }

          const pos = isMine
            ? { x: MY_CANNON_X, y: MY_CANNON_Y }
            : getTopEdgePosition(i, myIdx, cap);
          rig.root.position.set(arenaToWorldX(pos.x), -0.35, arenaToWorldZ(pos.y));

          const recoil = recoilRef.current.get(i) ?? 0;
          if (recoil > 0) recoilRef.current.set(i, Math.max(0, recoil - 5.5 * dt));

          const angleInfo = telemetryRef.current.seatAngles.get(i);
          const angle = isMine
            ? getEffectiveAimAngle()
            : angleInfo
              ? angleInfo.angle
              : Math.PI * 0.5;

          updateTurretVisuals(
            rig,
            angle,
            s.betLevel,
            recoil,
            s.overdriveUntil > nowMs,
            timeSec,
            s.bonusEnergy
          );
        }
        for (const [seatIdx, rig] of turretRigs.entries()) {
          if (!seenSeats.has(seatIdx)) {
            scene.remove(rig.root);
            rig.root.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                child.geometry.dispose();
                if (Array.isArray(child.material)) {
                  for (const mat of child.material) mat.dispose();
                } else if (child.material instanceof THREE.Material) {
                  child.material.dispose();
                }
              }
            });
            turretRigs.delete(seatIdx);
          }
        }

        // 3D Aim Sight Laser
        if (myIdx !== null) {
          const myAngle = getEffectiveAimAngle();
          const cx = arenaToWorldX(MY_CANNON_X);
          const cz = arenaToWorldZ(MY_CANNON_Y);
          const sightDist = 18.5;
          aimStartVec.set(cx + Math.cos(myAngle) * 1.4, 0.35, cz + Math.sin(myAngle) * 1.4);
          aimEndVec.set(
            cx + Math.cos(myAngle) * sightDist,
            0.35,
            cz + Math.sin(myAngle) * sightDist
          );
          const posAttr = aimLine.geometry.attributes.position as THREE.BufferAttribute;
          posAttr.setXYZ(0, aimStartVec.x, aimStartVec.y, aimStartVec.z);
          posAttr.setXYZ(1, aimEndVec.x, aimEndVec.y, aimEndVec.z);
          posAttr.needsUpdate = true;
          aimLine.computeLineDistances();
          aimLine.visible = true;
        } else {
          aimLine.visible = false;
        }

        if (!contextLost) {
          renderer.render(scene, camera);
        }
        drawHudOverlay(lastSizeW, lastSizeH, nowMs, dt);
      } catch (err) {
        if (import.meta.env.DEV) {
          console.warn('Arena render frame skipped:', err);
        }
      }

      if (isSoftwareGl) {
        afterDraw(tickFrame);
      } else {
        rafId = requestAnimationFrame(tickFrame);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tickFrame);
    } else {
      rafId = requestAnimationFrame(tickFrame);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      for (const rig of fishRigs.values()) {
        rig.root.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            if (Array.isArray(child.material)) {
              for (const mat of child.material) mat.dispose();
            } else if (child.material instanceof THREE.Material) {
              child.material.dispose();
            }
          }
        });
      }
      for (const bMesh of bulletMeshes.values()) {
        (bMesh.material as THREE.Material).dispose();
      }
      for (const rig of turretRigs.values()) {
        rig.root.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            if (child.material instanceof THREE.Material) child.material.dispose();
          }
        });
      }
      bulletGeo.dispose();
      aimLineGeo.dispose();
      aimLineMat.dispose();
      oceanEnv.dispose();
      fxMgr.dispose();
      disposeFishAssets();
      disposeAllProceduralTextures();
      envRT.dispose();
      renderer.dispose();
    };
  }, [telemetryRef]);

  const toArenaCoords = (clientX: number, clientY: number) => {
    const mountEl = webglMountRef.current;
    const camera = cameraRef.current;
    if (!mountEl || !camera) return { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 };
    const rect = mountEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 };
    }
    pointerNdcRef.current.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdcRef.current.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycasterRef.current.setFromCamera(pointerNdcRef.current, camera);
    const hit = raycasterRef.current.ray.intersectPlane(swimPlaneRef.current, planeHitRef.current);
    if (!hit) return { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 };
    return {
      x: Math.max(0, Math.min(ARENA_WIDTH, worldToArenaX(hit.x))),
      y: Math.max(0, Math.min(ARENA_HEIGHT, worldToArenaY(hit.z))),
    };
  };

  const findFishAt = (x: number, y: number, extraPad: number): FishSnapshot | null => {
    for (const f of smoothFishRef.current.values()) {
      const sp = FISH_SPECIES[f.speciesId];
      if (!sp) continue;
      if (Math.hypot(x - f.x, y - f.y) <= sp.radius + extraPad) {
        return f;
      }
    }
    return null;
  };

  const aimCanvasToward = (posX: number, posY: number) => {
    if (mySeatIndex === null) return;
    const dy = Math.min(-24, posY - MY_CANNON_Y);
    const angle = Math.atan2(dy, posX - MY_CANNON_X);
    aimAngleRef.current = angle;
    onAim(angle, lockedFishId);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mySeatIndex === null) return;
    const pos = toArenaCoords(e.clientX, e.clientY);
    const isTouch = e.pointerType === 'touch';

    if (e.button === 2) {
      const clickedFish = findFishAt(pos.x, pos.y, 30);
      onLockFish(clickedFish ? (clickedFish.id === lockedFishId ? null : clickedFish.id) : null);
      return;
    }

    if (isTouch) {
      const now = performance.now();
      const prevTap = lastTouchTapRef.current;
      const isDoubleTap =
        now - prevTap.time < 320 && Math.hypot(pos.x - prevTap.x, pos.y - prevTap.y) < 95;
      lastTouchTapRef.current = { time: now, x: pos.x, y: pos.y };
      if (isDoubleTap) {
        const tappedFish = findFishAt(pos.x, pos.y, 60);
        if (tappedFish) {
          onLockFish(tappedFish.id === lockedFishId ? null : tappedFish.id);
          return;
        }
      }
    }

    canvasDraggingRef.current = true;
    aimCanvasToward(pos.x, pos.y);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canvasDraggingRef.current || mySeatIndex === null) return;
    const pos = toArenaCoords(e.clientX, e.clientY);
    aimCanvasToward(pos.x, pos.y);
  };

  const handleCanvasPointerUp = () => {
    canvasDraggingRef.current = false;
  };

  const updateAnalogStick = (clientX: number, clientY: number) => {
    const baseEl = analogBaseRef.current;
    if (!baseEl) return;
    const rect = baseEl.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.34;

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    if (analogKnobRef.current) {
      analogKnobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }

    const normMag = dist / Math.max(1, maxRadius);
    if (normMag > 0.14) {
      const nx = dx / Math.max(1, maxRadius);
      const ny = dy / Math.max(1, maxRadius);
      if (lockedFishId && normMag > 0.35) {
        onLockFish(null);
      }
      const effectiveY = Math.min(-0.12, ny);
      const nextAngle = Math.atan2(effectiveY, nx);
      aimAngleRef.current = nextAngle;
      onAim(nextAngle, null);
    }
  };

  const resetAnalogStick = () => {
    analogPointerIdRef.current = null;
    setAnalogActiveUi(false);
    if (analogKnobRef.current) {
      analogKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  };

  const mySeat = mySeatIndex !== null ? room.seats[mySeatIndex] : null;
  const isOverdrive = mySeat ? mySeat.overdriveUntil > Date.now() : false;

  return (
    <div
      className="relative w-full h-full select-none overflow-hidden cursor-crosshair touch-none"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerUp}
    >
      {/* Isolated WebGL Three.js Mount (zero React children, zero backdrop-blur) */}
      <div ref={webglMountRef} className="absolute inset-0 w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#03151b]/95 p-6 text-center">
          <div className="max-w-xs rounded-xl border border-amber-500/35 bg-[#091426] p-4 text-xs text-amber-200">
            {webglError}
          </div>
        </div>
      )}

      {/* Crisp Projected 2D HUD Overlay for Turret Badges & Gold Payout Numbers */}
      <canvas
        ref={hudCanvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full z-10"
      />

      {/* Dual Arcade Cabinet Controls: Left Red-Gold Ball-Top Analog + Right Crimson-Gold Fire Button */}
      {mySeatIndex !== null && (
        <>
          {/* Left Side Red-Ball Arcade Analog Stick */}
          <div className="absolute bottom-2.5 left-2.5 z-20 flex flex-col items-center gap-1 pointer-events-none">
            <div
              ref={analogBaseRef}
              role="slider"
              aria-label={t.cannonAnalogAria}
              aria-valuetext={t.aimCannonAria}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore if pointer capture is rejected by browser
                }
                analogPointerIdRef.current = e.pointerId;
                setAnalogActiveUi(true);
                updateAnalogStick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (analogPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                updateAnalogStick(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (analogPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                resetAnalogStick();
              }}
              onPointerCancel={(e) => {
                if (analogPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                resetAnalogStick();
              }}
              className={`pointer-events-auto relative w-[84px] h-[84px] rounded-full border-[3px] touch-none flex items-center justify-center transition-colors shadow-[0_8px_28px_rgba(0,0,0,0.65)] ${
                analogActiveUi
                  ? 'border-amber-300 bg-gradient-to-b from-[#0a2f36]/95 to-[#04151a]/95'
                  : 'border-amber-500/85 bg-gradient-to-b from-[#07262c]/90 to-[#031217]/95'
              }`}
            >
              <div className="pointer-events-none absolute inset-1.5 rounded-full border border-amber-400/40" />
              <span className="pointer-events-none absolute top-1.5 text-[10px] font-bold text-amber-300/75">
                ▲
              </span>
              <span className="pointer-events-none absolute left-2 text-[10px] font-bold text-amber-300/75">
                ◀
              </span>
              <span className="pointer-events-none absolute right-2 text-[10px] font-bold text-amber-300/75">
                ▶
              </span>
              <div className="pointer-events-none w-11 h-11 rounded-full border border-amber-500/35 bg-black/40" />

              {/* Classic Red Ball-Top Arcade Joystick Knob */}
              <div
                ref={analogKnobRef}
                className="pointer-events-none absolute w-10 h-10 rounded-full border-2 border-amber-300 bg-[radial-gradient(circle_at_30%_30%,#fca5a5,#dc2626_55%,#7f1d1d)] shadow-[0_4px_14px_rgba(0,0,0,0.75)] flex items-center justify-center"
              >
                <div className="w-3 h-3 rounded-full bg-white/40 -translate-x-1.5 -translate-y-1.5" />
              </div>
            </div>
            <span className="rounded bg-[#04181e]/90 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-200 shadow">
              {mySeat && mySeat.betLevel >= 10 ? t.doubleCannon : t.moveCannon}
            </span>
          </div>

          {/* Right Side Crimson & Gold Arcade Fire Button */}
          <div className="absolute bottom-2.5 right-2.5 z-20 flex flex-col items-center gap-1 pointer-events-none">
            <button
              type="button"
              aria-label={t.fireCannonAria}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore if pointer capture is rejected by browser
                }
                firePointerIdRef.current = e.pointerId;
                fireHeldRef.current = true;
                setFireActiveUi(true);
                triggerCannonShot();
              }}
              onPointerUp={(e) => {
                if (firePointerIdRef.current !== null && firePointerIdRef.current !== e.pointerId) {
                  return;
                }
                e.stopPropagation();
                firePointerIdRef.current = null;
                fireHeldRef.current = false;
                setFireActiveUi(false);
              }}
              onPointerCancel={(e) => {
                if (firePointerIdRef.current !== null && firePointerIdRef.current !== e.pointerId) {
                  return;
                }
                e.stopPropagation();
                firePointerIdRef.current = null;
                fireHeldRef.current = false;
                setFireActiveUi(false);
              }}
              className={`pointer-events-auto w-[84px] h-[84px] rounded-full border-4 touch-none flex flex-col items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.7)] transition-transform ${
                fireActiveUi
                  ? 'scale-95 border-amber-200 bg-gradient-to-b from-amber-400 via-rose-600 to-rose-900 text-white'
                  : isOverdrive
                    ? 'border-amber-300 bg-gradient-to-b from-yellow-300 via-amber-500 to-rose-600 text-slate-950'
                    : 'border-amber-400 bg-gradient-to-b from-rose-500 via-red-600 to-rose-900 text-white hover:from-rose-400 hover:to-red-800'
              }`}
            >
              <Flame className="w-6 h-6 mb-0.5 drop-shadow" />
              <span className="font-display text-xs font-extrabold tracking-wider drop-shadow">
                {t.fireLabel}
              </span>
              {mySeat && (
                <span className="font-mono-tabular text-[10px] font-bold opacity-95">
                  {mySeat.betLevel} {t.birrUnit}
                </span>
              )}
            </button>
            <span className="rounded bg-[#04181e]/90 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-200 shadow">
              {t.holdToShoot}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
