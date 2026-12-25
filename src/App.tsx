import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Crosshair,
  LogOut,
  Minimize2,
  Minus,
  Plus,
  Repeat,
  Settings,
  Sliders,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import { AudioSettingsModal } from './components/AudioSettingsModal';
import { AuthPanel } from './components/AuthPanel';
import { BackgroundMusicPlayer } from './components/BackgroundMusicPlayer';
import { CashierModal } from './components/CashierModal';
import { CloudTrophiesModal } from './components/CloudTrophiesModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OceanArenaCanvas, type ArenaTelemetryRef } from './components/OceanArenaCanvas';
import { OperatorPanelModal } from './components/OperatorPanelModal';
import { PaytableModal } from './components/PaytableModal';
import { SeatSelectionWindow } from './components/SeatSelectionWindow';
import { SuperAdminModal } from './components/SuperAdminModal';
import {
  ensureCloudUserProfile,
  recordTrophyCatchToCloud,
  subscribeFirebaseAuth,
  syncLanguageToCloud,
  type CloudUserProfile,
} from './firebase';
import {
  FISH_SPECIES,
  MAX_SHOT_BIRR,
  MIN_SHOT_BIRR,
  SHOT_STEP_BIRR,
  normalizeBetLevel,
  type BetLevel,
  type BulletSnapshot,
  type FishSnapshot,
  type KillEvent,
  type PlayerPublicProfile,
  type RoomPublicState,
} from './shared/gameCatalog';
import { LanguageProvider, LanguageToggle, TRANSLATIONS, useLanguage } from './i18n/translations';
import { haptics } from './utils/haptics';
import { soundFx, type AudioVolumes } from './utils/soundFx';

const INITIAL_ROOM: RoomPublicState = {
  theme: 'golden_treasure',
  seatCapacity: 6,
  holdPercentage: 35,
  effectiveRtp: 65,
  seats: [],
  bossBanner: null,
};

const SESSION_TOKEN_KEY = 'gt_rt_player_token';
const BACKGROUND_MUSIC_VIDEO_ID = 'b-GMw-YRsMY';

function AppContent() {
  const { t, lang } = useLanguage();

  const [user, setUser] = useState<PlayerPublicProfile | null>(null);
  const [playerToken, setPlayerToken] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [operatorToken, setOperatorToken] = useState<string | null>(null);

  const [room, setRoom] = useState<RoomPublicState>(INITIAL_ROOM);
  const [mySeatIndex, setMySeatIndex] = useState<number | null>(null);
  const [lockedFishId, setLockedFishId] = useState<string | null>(null);
  const [autoFire, setAutoFire] = useState(false);
  const [muted, setMuted] = useState(() => soundFx.getSettings().muted);
  const [audioVolumes, setAudioVolumes] = useState<AudioVolumes>(() => soundFx.getSettings().volumes);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [musicStarted, setMusicStarted] = useState(false);

  // Separate seat selection window before entering gameplay
  const [hasEnteredArena, setHasEnteredArena] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [showSeatModal, setShowSeatModal] = useState(false);
  const [selectedBet, setSelectedBet] = useState<BetLevel>(2);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [cashierTab, setCashierTab] = useState<'deposit' | 'withdraw' | 'history' | null>(null);
  const [showOperator, setShowOperator] = useState(false);
  const [showSuperAdmin, setShowSuperAdmin] = useState(false);
  const [superAdminToken, setSuperAdminToken] = useState<string | null>(null);
  const [showPaytable, setShowPaytable] = useState(false);
  const [showCloudTrophies, setShowCloudTrophies] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudProfile, setCloudProfile] = useState<CloudUserProfile | null>(null);
  const [arenaNotice, setArenaNotice] = useState<{
    kind: 'funds' | 'info' | 'err';
    text: string;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const wsAuthedRef = useRef<boolean>(false);
  const arenaContainerRef = useRef<HTMLDivElement | null>(null);
  const lastAimSentRef = useRef<number>(0);
  const pendingSeatRef = useRef<number | null>(null);
  const desiredSeatRef = useRef<number | null>(null);
  const lastFundsNoticeAtRef = useRef<number>(0);
  const lastCloudTrophyWriteRef = useRef<number>(0);

  // Refs synced on render so the persistent WebSocket handler never reads stale state or reconnects on seat change
  const playerTokenRef = useRef<string | null>(playerToken);
  playerTokenRef.current = playerToken;
  const userRef = useRef<PlayerPublicProfile | null>(user);
  userRef.current = user;
  const mySeatIndexRef = useRef<number | null>(mySeatIndex);
  mySeatIndexRef.current = mySeatIndex;
  const lockedFishIdRef = useRef<string | null>(lockedFishId);
  lockedFishIdRef.current = lockedFishId;
  const selectedBetRef = useRef<BetLevel>(selectedBet);
  selectedBetRef.current = selectedBet;
  const firebaseUserRef = useRef<FirebaseUser | null>(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const cloudProfileRef = useRef<CloudUserProfile | null>(cloudProfile);
  cloudProfileRef.current = cloudProfile;
  const langRef = useRef<'en' | 'am'>(lang);
  langRef.current = lang;

  const telemetryRef = useRef<ArenaTelemetryRef>({
    fishes: [],
    bullets: [],
    killsQueue: [],
    seatAngles: new Map(),
  });

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // Ignore transient send error on closing socket
      }
    }
  }, []);

  // Hydrate room state over HTTP immediately so seat availability renders even before WS opens
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/room')
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { room?: RoomPublicState };
      })
      .then((data) => {
        if (!cancelled && data?.room && Array.isArray(data.room.seats) && data.room.seats.length > 0) {
          setRoom((prev) => (prev.seats.length === 0 ? data.room! : prev));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Hydrate player profile if a per-tab session token exists on initial load
  useEffect(() => {
    const token = playerTokenRef.current;
    if (!token) return;
    let cancelled = false;
    void fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Invalid session');
        const data = (await res.json()) as { user?: PlayerPublicProfile };
        if (!cancelled && data.user) {
          userRef.current = data.user;
          setUser(data.user);
          if (!wsAuthedRef.current) {
            sendWs({ type: 'auth', token });
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          try {
            window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
          } catch {
            // ignore
          }
          setPlayerToken(null);
          setUser(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sendWs]);

  // Subscribe to Firebase Google Auth state and sync cloud player profile
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeFirebaseAuth((fbUser) => {
      if (cancelled) return;
      setFirebaseUser(fbUser);
      if (fbUser && fbUser.emailVerified) {
        void ensureCloudUserProfile(fbUser, langRef.current)
          .then((profile) => {
            if (!cancelled) setCloudProfile(profile);
          })
          .catch((err) => {
            console.error('Failed to sync cloud profile:', err);
          });
      } else {
        setCloudProfile(null);
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Keep cloud preferredLang in sync when switching between EN / አማ while signed in
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !cloudProfile) return;
    if (cloudProfile.preferredLang === lang) return;
    let cancelled = false;
    void syncLanguageToCloud(firebaseUser, lang)
      .then((ok) => {
        if (!cancelled && ok) {
          setCloudProfile((prev) => (prev ? { ...prev, preferredLang: lang } : prev));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, cloudProfile, lang]);

  // Persistent single WebSocket connection (never disconnects when seat or auth changes)
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      let ws: WebSocket;
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      } catch {
        if (!closedByUnmount) {
          reconnectTimer = setTimeout(connect, 2000);
        }
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        wsAuthedRef.current = false;
        if (playerTokenRef.current) {
          try {
            ws.send(JSON.stringify({ type: 'auth', token: playerTokenRef.current }));
          } catch {
            // ignore
          }
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as Record<string, unknown>;
          if (msg.type === 'room:init') {
            if (msg.room) setRoom(msg.room as RoomPublicState);
            if (Array.isArray(msg.fishes)) {
              telemetryRef.current.fishes = msg.fishes as FishSnapshot[];
            }
            if (Array.isArray(msg.bullets)) {
              telemetryRef.current.bullets = msg.bullets as BulletSnapshot[];
            }
          } else if (msg.type === 'room:state') {
            const nextRoom = msg.room as RoomPublicState;
            setRoom(nextRoom);
            const curUser = userRef.current;
            if (curUser) {
              const seated = nextRoom.seats.find((s) => s.occupied && s.userId === curUser.id);
              const nextSeatIdx = seated ? seated.seatIndex : null;
              setMySeatIndex(nextSeatIdx);
              if (seated) {
                desiredSeatRef.current = seated.seatIndex;
                pendingSeatRef.current = null;
                selectedBetRef.current = seated.betLevel;
                setSelectedBet(seated.betLevel);
                setUser((prev) => {
                  if (!prev || prev.balanceBirr === seated.balanceBirr) return prev;
                  const updated = { ...prev, balanceBirr: seated.balanceBirr };
                  userRef.current = updated;
                  return updated;
                });
                setArenaNotice((prev) => {
                  if (!prev) return null;
                  if (prev.kind === 'info') return null;
                  if (prev.kind === 'funds' && seated.balanceBirr >= seated.betLevel) return null;
                  return prev;
                });
              } else {
                setAutoFire(false);
                setLockedFishId(null);
              }
            }
          } else if (msg.type === 'tick') {
            const nextFishes = (msg.fishes as FishSnapshot[]) ?? [];
            telemetryRef.current.fishes = nextFishes;
            telemetryRef.current.bullets = (msg.bullets as BulletSnapshot[]) ?? [];

            const activeLock = lockedFishIdRef.current;
            if (activeLock && !nextFishes.some((f) => f.id === activeLock)) {
              setLockedFishId(null);
            }

            if (Array.isArray(msg.seatAngles)) {
              const angleUpdates = msg.seatAngles as Array<{
                seatIndex: number;
                angle: number;
                lockedFishId: string | null;
                bonusEnergy: number;
                overdriveUntil: number;
                balanceBirr?: number;
              }>;
              for (const item of angleUpdates) {
                telemetryRef.current.seatAngles.set(item.seatIndex, {
                  angle: item.angle,
                  lockedFishId: item.lockedFishId,
                });
              }
              const myIdxNow = mySeatIndexRef.current;
              const myUpd =
                myIdxNow !== null ? angleUpdates.find((u) => u.seatIndex === myIdxNow) : undefined;
              if (myUpd && typeof myUpd.balanceBirr === 'number') {
                const nextBal = myUpd.balanceBirr;
                setUser((prev) => {
                  if (!prev || prev.balanceBirr === nextBal) return prev;
                  const updated = { ...prev, balanceBirr: nextBal };
                  userRef.current = updated;
                  return updated;
                });
              }
              setRoom((prev) => {
                if (!prev.seats.length) return prev;
                let changed = false;
                for (const s of prev.seats) {
                  const upd = angleUpdates.find((u) => u.seatIndex === s.seatIndex);
                  if (
                    upd &&
                    (upd.bonusEnergy !== s.bonusEnergy ||
                      upd.overdriveUntil !== s.overdriveUntil ||
                      (typeof upd.balanceBirr === 'number' && upd.balanceBirr !== s.balanceBirr))
                  ) {
                    changed = true;
                    break;
                  }
                }
                if (!changed) return prev;
                return {
                  ...prev,
                  seats: prev.seats.map((s) => {
                    const upd = angleUpdates.find((u) => u.seatIndex === s.seatIndex);
                    return upd
                      ? {
                          ...s,
                          bonusEnergy: upd.bonusEnergy,
                          overdriveUntil: upd.overdriveUntil,
                          balanceBirr:
                            typeof upd.balanceBirr === 'number' ? upd.balanceBirr : s.balanceBirr,
                        }
                      : s;
                  }),
                };
              });
            }

            if (Array.isArray(msg.kills) && msg.kills.length > 0) {
              const kills = msg.kills as KillEvent[];
              telemetryRef.current.killsQueue.push(...kills);
              for (const k of kills) {
                const isMyKill = k.seatIndex === mySeatIndexRef.current;
                const isBoss = k.effectType === 'boss' || k.speciesId === 'golden_dragon';
                const isSpecial =
                  k.effectType === 'bomb' ||
                  k.effectType === 'lightning' ||
                  k.speciesId === 'treasure_chest' ||
                  k.speciesId === 'golden_toad';
                if (isMyKill || k.multiplier >= 40) {
                  soundFx.playCoinBurst(k.multiplier >= 40);
                }
                if (isMyKill && (k.multiplier >= 20 || isBoss || isSpecial)) {
                  haptics.onBigFishKill({ multiplier: k.multiplier, isBoss, isSpecial });
                  const fbUser = firebaseUserRef.current;
                  if (fbUser && fbUser.emailVerified && k.multiplier >= 20 && k.payout >= 10) {
                    const now = Date.now();
                    if (now - lastCloudTrophyWriteRef.current >= 1500) {
                      lastCloudTrophyWriteRef.current = now;
                      void recordTrophyCatchToCloud({
                        user: fbUser,
                        speciesId: k.speciesId,
                        multiplier: k.multiplier,
                        payout: k.payout,
                        currentProfile: cloudProfileRef.current,
                      })
                        .then((updated) => {
                          if (updated) setCloudProfile(updated);
                        })
                        .catch((err) => {
                          console.error('Failed to persist trophy catch:', err);
                        });
                    }
                  }
                } else if (isBoss) {
                  haptics.onBigFishKill({ multiplier: k.multiplier, isBoss: true });
                }
              }
            }
          } else if (msg.type === 'auth:ok') {
            wsAuthedRef.current = true;
            if (msg.user) {
              const authedUser = msg.user as PlayerPublicProfile;
              userRef.current = authedUser;
              setUser(authedUser);
            }
            if (msg.room) setRoom(msg.room as RoomPublicState);
            const serverSeat = typeof msg.seatIndex === 'number' ? msg.seatIndex : null;
            setMySeatIndex(serverSeat);
            if (serverSeat !== null) {
              desiredSeatRef.current = serverSeat;
              pendingSeatRef.current = null;
              setArenaNotice((prev) => (prev?.kind === 'info' ? null : prev));
            } else {
              const targetSeat = pendingSeatRef.current ?? desiredSeatRef.current;
              if (targetSeat !== null && ws.readyState === WebSocket.OPEN) {
                pendingSeatRef.current = null;
                ws.send(
                  JSON.stringify({
                    type: 'seat:claim',
                    seatIndex: targetSeat,
                    betLevel: selectedBetRef.current,
                  })
                );
              }
            }
          } else if (msg.type === 'auth:error') {
            wsAuthedRef.current = false;
            desiredSeatRef.current = null;
            pendingSeatRef.current = null;
            try {
              window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
            } catch {
              // ignore
            }
            playerTokenRef.current = null;
            userRef.current = null;
            setPlayerToken(null);
            setUser(null);
            setMySeatIndex(null);
          } else if (msg.type === 'wallet:sync') {
            const syncedUser = msg.user as PlayerPublicProfile | undefined;
            const balanceBirr = syncedUser
              ? Number(syncedUser.balanceBirr)
              : Number(msg.balanceBirr);
            if (syncedUser && typeof syncedUser.id === 'string') {
              userRef.current = syncedUser;
              setUser(syncedUser);
            } else if (Number.isFinite(balanceBirr)) {
              setUser((prev) => {
                if (!prev) return prev;
                const updated = { ...prev, balanceBirr };
                userRef.current = updated;
                return updated;
              });
            }
            if (Number.isFinite(balanceBirr) && balanceBirr >= selectedBetRef.current) {
              setArenaNotice((prev) => (prev?.kind === 'funds' ? null : prev));
            }
          } else if (msg.type === 'action:error') {
            const errText = typeof msg.error === 'string' ? msg.error : '';
            if (errText.includes('Insufficient funds')) {
              setAutoFire(false);
              const now = Date.now();
              if (now - lastFundsNoticeAtRef.current >= 1800) {
                lastFundsNoticeAtRef.current = now;
                const bal = userRef.current?.balanceBirr ?? 0;
                setArenaNotice({
                  kind: 'funds',
                  text: TRANSLATIONS[langRef.current].insufficientBirrBanner(
                    selectedBetRef.current,
                    bal
                  ),
                });
              }
            } else if (errText.includes('Seat is already occupied')) {
              desiredSeatRef.current = null;
              pendingSeatRef.current = null;
              setArenaNotice({
                kind: 'err',
                text: TRANSLATIONS[langRef.current].seatOccupiedErr,
              });
            } else if (errText.includes('Please sign in')) {
              wsAuthedRef.current = false;
              setShowAuthModal(true);
            } else if (errText) {
              setArenaNotice({ kind: 'err', text: errText });
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        wsAuthedRef.current = false;
        if (!closedByUnmount) {
          reconnectTimer = setTimeout(connect, 1500);
        }
      };
    };

    connect();
    return () => {
      closedByUnmount = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const tryLockPortraitOrientation = useCallback(() => {
    try {
      const orient = window.screen?.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      if (orient && typeof orient.lock === 'function') {
        void orient.lock('portrait').catch(() => {});
      }
    } catch {
      // Orientation lock not supported on all mobile browsers
    }
  }, []);

  const exitNativeFullscreenIfNeeded = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    try {
      window.screen?.orientation?.unlock?.();
    } catch {
      // ignore
    }
  }, []);

  // Ensure native fullscreen is never blocking modals or OS file/auth pickers
  useEffect(() => {
    if (
      showAuthModal ||
      cashierTab !== null ||
      showSeatModal ||
      showOperator ||
      showPaytable ||
      showCloudTrophies
    ) {
      exitNativeFullscreenIfNeeded();
    }
  }, [
    showAuthModal,
    cashierTab,
    showSeatModal,
    showOperator,
    showPaytable,
    showCloudTrophies,
    exitNativeFullscreenIfNeeded,
  ]);

  const handleAuthSuccess = (loggedUser: PlayerPublicProfile, token: string) => {
    try {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } catch {
      // ignore
    }
    playerTokenRef.current = token;
    userRef.current = loggedUser;
    wsAuthedRef.current = false;
    setUser(loggedUser);
    setPlayerToken(token);
    setShowAuthModal(false);
    setArenaNotice(null);
    sendWs({ type: 'auth', token });
  };

  const handleLogout = () => {
    haptics.cancel();
    exitNativeFullscreenIfNeeded();
    try {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    } catch {
      // ignore
    }
    playerTokenRef.current = null;
    userRef.current = null;
    wsAuthedRef.current = false;
    desiredSeatRef.current = null;
    pendingSeatRef.current = null;
    sendWs({ type: 'logout' });
    setAutoFire(false);
    setLockedFishId(null);
    setMySeatIndex(null);
    setHasEnteredArena(false);
    setShowSeatModal(false);
    setArenaNotice(null);
    setUser(null);
    setPlayerToken(null);
  };

  const handleClaimSeat = (seatIndex: number) => {
    desiredSeatRef.current = seatIndex;
    if (!user || !playerToken) {
      pendingSeatRef.current = seatIndex;
      setShowAuthModal(true);
      return;
    }
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !wsAuthedRef.current) {
      pendingSeatRef.current = seatIndex;
      setArenaNotice({ kind: 'info', text: t.connectingSeatMsg });
      if (ws && ws.readyState === WebSocket.OPEN && playerTokenRef.current) {
        sendWs({ type: 'auth', token: playerTokenRef.current });
      }
      return;
    }
    pendingSeatRef.current = null;
    setArenaNotice(null);
    sendWs({ type: 'seat:claim', seatIndex, betLevel: selectedBet });
  };

  const handleSelectPreGameBet = (bet: BetLevel) => {
    const cleanBet = normalizeBetLevel(bet);
    selectedBetRef.current = cleanBet;
    setSelectedBet(cleanBet);
    if (mySeatIndex !== null) {
      setRoom((prev) => ({
        ...prev,
        seats: prev.seats.map((s) =>
          s.seatIndex === mySeatIndex ? { ...s, betLevel: cleanBet } : s
        ),
      }));
      sendWs({ type: 'cannon:bet', betLevel: cleanBet });
    }
  };

  const enterPortraitArena = useCallback(() => {
    setMusicStarted(true);
    soundFx.startAmbient();
    setHasEnteredArena(true);
    setShowSeatModal(false);
    tryLockPortraitOrientation();
    // Skip browser fullscreen API inside cross-origin preview iframes so modals & file pickers stay topmost
    if (window.self === window.top && window.innerWidth <= 540) {
      setTimeout(() => {
        const el = arenaContainerRef.current;
        if (el && typeof el.requestFullscreen === 'function') {
          void el
            .requestFullscreen()
            .then(() => {
              tryLockPortraitOrientation();
            })
            .catch(() => {
              // Fixed full-viewport fallback already covers the screen
            });
        }
      }, 30);
    }
  }, [tryLockPortraitOrientation]);

  const handleStartPlay = () => {
    if (!user || mySeatIndex === null) {
      return;
    }
    sendWs({ type: 'cannon:bet', betLevel: normalizeBetLevel(selectedBetRef.current) });
    enterPortraitArena();
  };

  const handleExitArena = () => {
    haptics.cancel();
    exitNativeFullscreenIfNeeded();
    setAutoFire(false);
    setLockedFishId(null);
    setHasEnteredArena(false);
  };

  const handleAim = useCallback(
    (angle: number, lockId: string | null) => {
      const now = performance.now();
      if (now - lastAimSentRef.current < 45) return;
      lastAimSentRef.current = now;
      sendWs({ type: 'cannon:aim', angle, lockedFishId: lockId });
    },
    [sendWs]
  );

  const handleFire = useCallback(
    (angle: number, lockId: string | null, originX: number, originY: number) => {
      if (mySeatIndex === null) return;
      const mySeat = room.seats[mySeatIndex];
      if (!mySeat) return;
      const isOverdrive = mySeat.overdriveUntil > Date.now();
      if (mySeat.balanceBirr < mySeat.betLevel) {
        setAutoFire(false);
        const now = Date.now();
        if (now - lastFundsNoticeAtRef.current >= 2000) {
          lastFundsNoticeAtRef.current = now;
          setArenaNotice({
            kind: 'funds',
            text: TRANSLATIONS[langRef.current].insufficientBirrBanner(
              mySeat.betLevel,
              mySeat.balanceBirr
            ),
          });
        }
        return;
      }
      soundFx.playShot(mySeat.betLevel);
      haptics.onCannonFire(mySeat.betLevel, isOverdrive);
      sendWs({ type: 'cannon:fire', angle, lockedFishId: lockId, originX, originY });
    },
    [mySeatIndex, room.seats, sendWs]
  );

  const handleChangeBet = (dir: -1 | 1) => {
    if (mySeatIndex === null) return;
    const baseBet = normalizeBetLevel(selectedBetRef.current);
    const nextBet = normalizeBetLevel(baseBet + dir * SHOT_STEP_BIRR);
    if (nextBet === baseBet) return;
    selectedBetRef.current = nextBet;
    setSelectedBet(nextBet);
    soundFx.playUpgrade();
    setRoom((prev) => ({
      ...prev,
      seats: prev.seats.map((s) =>
        s.seatIndex === mySeatIndex ? { ...s, betLevel: nextBet } : s
      ),
    }));
    sendWs({ type: 'cannon:bet', betLevel: nextBet });
  };

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundFx.setMuted(next);
      return next;
    });
  }, []);

  const handleChangeAudioVolume = useCallback((channel: keyof AudioVolumes, value: number) => {
    if (channel === 'music' && value > 0) {
      setMusicStarted(true);
    }
    soundFx.setVolumes({ [channel]: value });
    setAudioVolumes(soundFx.getVolumes());
  }, []);

  const handleResetAudio = useCallback(() => {
    const next = soundFx.resetSettings();
    setMuted(next.muted);
    setAudioVolumes(next.volumes);
    soundFx.playClick();
  }, []);

  const handleMusicFallbackChange = useCallback((usingFallback: boolean) => {
    soundFx.setExternalMusicActive(!usingFallback);
  }, []);

  const handleToggleLockBoss = () => {
    if (lockedFishId) {
      setLockedFishId(null);
      sendWs({ type: 'cannon:aim', lockedFishId: null });
      return;
    }
    let best: FishSnapshot | null = null;
    let bestMult = 0;
    for (const f of telemetryRef.current.fishes) {
      const mult = FISH_SPECIES[f.speciesId]?.multiplier ?? 0;
      if (mult > bestMult) {
        bestMult = mult;
        best = f;
      }
    }
    if (best) {
      setLockedFishId(best.id);
      sendWs({ type: 'cannon:aim', lockedFishId: best.id });
    }
  };

  const openCashier = useCallback(
    (tab: 'deposit' | 'withdraw' | 'history') => {
      exitNativeFullscreenIfNeeded();
      if (!user) {
        setShowAuthModal(true);
      } else {
        setCashierTab(tab);
      }
    },
    [exitNativeFullscreenIfNeeded, user]
  );

  const mySeat = mySeatIndex !== null ? room.seats[mySeatIndex] : null;

  return (
    <div className="min-h-dvh bg-[#03151b] text-slate-100 flex flex-col">
      {showSplash && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#020d14] p-4 select-none">
          <div className="relative w-full max-w-sm max-h-[90dvh] rounded-2xl overflow-hidden border border-amber-500/50 shadow-[0_0_60px_rgba(245,158,11,0.4)] bg-black flex flex-col items-center justify-center">
            {/* Top Logo Badge */}
            <div className="absolute top-3 z-10 flex items-center gap-2 rounded-full border border-amber-400/60 bg-[#041d24]/90 px-3 py-1 shadow-lg backdrop-blur-sm">
              <img
                src="/assets/aistudio/Alpah_fish_game_logo_283e47b3.png"
                alt="Alpha Fish Game Logo"
                className="w-7 h-7 rounded-full object-cover border border-amber-400 shrink-0"
              />
              <span className="font-display text-xs font-bold text-amber-300 tracking-wider">
                {t.brandName}
              </span>
            </div>

            <video
              src="/assets/aistudio/Alpaha_fish_game_splash_screen_b9761571.mp4"
              autoPlay
              playsInline
              muted={muted}
              onEnded={() => {
                setMusicStarted(true);
                soundFx.startAmbient();
                setShowSplash(false);
              }}
              className="w-full h-full object-cover max-h-[75dvh]"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#030e16] via-[#030e16]/85 to-transparent p-5 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMusicStarted(true);
                  soundFx.startAmbient();
                  soundFx.playClick();
                  setShowSplash(false);
                }}
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-2xl hover:from-amber-400 hover:to-yellow-300 transition-all uppercase tracking-wider flex items-center justify-center gap-2.5"
              >
                <img
                  src="/assets/aistudio/Alpah_fish_game_logo_283e47b3.png"
                  alt=""
                  className="w-6 h-6 rounded-full object-cover border border-amber-900 shadow-sm shrink-0"
                />
                <span>Tap to Start Game</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Mobile-Only Lobby Header (Hidden when Arena Fullscreen is active) */}
      {!hasEnteredArena && (
        <header className="h-[52px] shrink-0 border-b border-amber-500/30 bg-[#041d24] px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/aistudio/Alpah_fish_game_logo_283e47b3.png"
              alt={t.brandName}
              className="w-9 h-9 rounded-full border border-amber-400/70 shadow-md object-cover shrink-0"
            />
            <div className="font-display text-sm font-bold tracking-wide text-amber-300 truncate min-w-0">
              {t.brandName}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <LanguageToggle compact />
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setShowAudioSettings(true);
              }}
              aria-label={t.audioSettingsBtn}
              title={t.audioSettingsBtn}
              className="rounded-lg border border-amber-500/40 bg-[#050c18] min-w-[36px] min-h-[36px] flex items-center justify-center text-amber-300 hover:border-amber-400 hover:bg-slate-900 transition-colors shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>
            {user ? (
              <>
                <span className="font-mono-tabular text-xs font-bold text-emerald-300 whitespace-nowrap">
                  {user.balanceBirr.toLocaleString()} {t.birrUnit}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 min-h-[38px] text-xs font-semibold text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.signOut}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="rounded-lg bg-amber-500 px-2.5 min-h-[38px] text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
              >
                {t.signInRegister}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Pre-Game Seat Selection Window OR Full-Screen Portrait Mobile Arena */}
      {!hasEnteredArena ? (
        <div className="flex-1 flex flex-col">
          {arenaNotice && (
            <div className="mx-3 mt-2.5 rounded-xl border border-amber-500/40 bg-[#091426] px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs text-amber-100 leading-snug">{arenaNotice.text}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {arenaNotice.kind === 'funds' && (
                  <button
                    type="button"
                    onClick={() => openCashier('deposit')}
                    className="rounded-lg bg-emerald-500 px-2.5 min-h-[34px] text-[11px] font-bold text-slate-950 whitespace-nowrap"
                  >
                    {t.depositNowBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setArenaNotice(null)}
                  aria-label={t.dismissBtn}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          <SeatSelectionWindow
            room={room}
            user={user}
            mySeatIndex={mySeatIndex}
            selectedBet={mySeat?.betLevel ?? selectedBet}
            onSelectSeat={handleClaimSeat}
            onSelectBet={handleSelectPreGameBet}
            onStartPlay={handleStartPlay}
            onSpectate={enterPortraitArena}
            onOpenAuth={() => {
              pendingSeatRef.current = null;
              setShowAuthModal(true);
            }}
            onOpenCashier={(tab) => openCashier(tab)}
            onOpenPaytable={() => setShowPaytable(true)}
            onOpenOperator={() => setShowOperator(true)}
            onOpenSuperAdmin={() => setShowSuperAdmin(true)}
            onOpenCloudTrophies={() => setShowCloudTrophies(true)}
          />
        </div>
      ) : (
        <div
          ref={arenaContainerRef}
          className="fixed inset-0 z-40 flex flex-col bg-[#020f14]"
        >
          {/* Ultra-Compact Portrait Top HUD Strip (44px) */}
          <div className="h-[44px] shrink-0 flex items-center justify-between gap-1.5 border-b border-amber-400/50 bg-gradient-to-b from-[#072c36] to-[#041d24] px-2.5 z-30 shadow-[0_2px_12px_rgba(0,0,0,0.45)]">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/Alpah_fish_game_logo_283e47b3.png"
                alt="Logo"
                className="w-7 h-7 rounded-full border border-amber-400/60 object-cover shadow-sm shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-amber-300 truncate leading-tight">
                  {mySeat ? `${t.seatWord} #${mySeat.seatIndex + 1} · ${mySeat.displayName}` : t.spectating}
                </div>
                <div className="font-mono-tabular text-[11px] text-emerald-300 leading-tight truncate">
                  {user
                    ? `${user.balanceBirr.toLocaleString()} ${t.birrUnit}`
                    : t.signInToPlay}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  exitNativeFullscreenIfNeeded();
                  setShowSeatModal(true);
                }}
                className="rounded-md border border-amber-500/45 bg-slate-900/90 px-2.5 min-h-[36px] text-[11px] font-semibold text-amber-300 whitespace-nowrap"
              >
                {t.seatsBtn}
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? t.unmuteAudio : t.muteAudio}
                className="rounded-md border border-slate-700 bg-slate-900/90 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-300 hover:border-slate-500 hover:text-white transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setShowAudioSettings(true);
                }}
                aria-label={t.audioSettingsBtn}
                title={t.audioSettingsBtn}
                className="rounded-md border border-slate-700 bg-slate-900/90 min-w-[36px] min-h-[36px] flex items-center justify-center text-amber-300 hover:border-amber-400 hover:text-amber-200 transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleExitArena}
                aria-label={t.exitArenaAria}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900/90 px-2.5 min-h-[36px] text-[11px] font-semibold text-slate-200 whitespace-nowrap"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>{t.exitBtn}</span>
              </button>
            </div>
          </div>

          {/* 3D Ocean Canvas Viewport (Strictly Portrait 9:16 Display) */}
          <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-[#021218]">
            <div className="relative w-full h-full max-w-[calc((100dvh-92px)*0.5625)] border-x border-amber-400/35 overflow-hidden shadow-[0_0_32px_rgba(245,158,11,0.18)]">
              <OceanArenaCanvas
                room={room}
                mySeatIndex={mySeatIndex}
                lockedFishId={lockedFishId}
                autoFire={autoFire}
                portraitMode={true}
                telemetryRef={telemetryRef}
                onAim={handleAim}
                onFire={handleFire}
                onLockFish={setLockedFishId}
              />

              {/* Non-blocking In-Arena Balance / Action Notice */}
              {arenaNotice && (
                <div className="absolute inset-x-3 top-3 z-[25] flex justify-center pointer-events-none">
                  <div className="pointer-events-auto w-full max-w-sm rounded-xl border border-amber-400/55 bg-[#091426]/95 px-3 py-2 flex items-center justify-between gap-2 shadow-2xl">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
                      <span className="text-[11px] font-medium text-amber-100 leading-snug">
                        {arenaNotice.text}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {arenaNotice.kind === 'funds' && (
                        <button
                          type="button"
                          onClick={() => openCashier('deposit')}
                          className="rounded-lg bg-emerald-500 px-2.5 min-h-[32px] text-[11px] font-bold text-slate-950 whitespace-nowrap"
                        >
                          {t.depositNowBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setArenaNotice(null)}
                        aria-label={t.dismissBtn}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Spectator Quick Prompt when not seated */}
              {!user ? (
                <div className="absolute inset-x-0 bottom-4 z-20 flex justify-center pointer-events-none px-3">
                  <button
                    type="button"
                    onClick={() => {
                      exitNativeFullscreenIfNeeded();
                      pendingSeatRef.current = null;
                      setShowAuthModal(true);
                    }}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-amber-300/60 bg-[#091426]/95 px-4 min-h-[44px] text-xs font-bold text-amber-300 shadow-xl"
                  >
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>{t.signInToClaimSeat}</span>
                  </button>
                </div>
              ) : !mySeat ? (
                <div className="absolute inset-x-0 bottom-4 z-20 flex justify-center pointer-events-none px-3">
                  <button
                    type="button"
                    onClick={() => {
                      exitNativeFullscreenIfNeeded();
                      setShowSeatModal(true);
                    }}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-amber-300/60 bg-[#091426]/95 px-4 min-h-[44px] text-xs font-bold text-amber-300 shadow-xl"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>{t.pickSeatToFire}</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* Compact Single-Row Mobile Bottom Bar (48px) */}
          <div className="h-[48px] shrink-0 border-t border-amber-400/50 bg-gradient-to-t from-[#072c36] to-[#041d24] px-2 pb-safe z-30 flex items-center justify-between gap-1.5 shadow-[0_-2px_12px_rgba(0,0,0,0.45)]">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={!mySeat || selectedBet <= MIN_SHOT_BIRR}
                onClick={() => handleChangeBet(-1)}
                aria-label={t.decreaseBetAria}
                className="rounded-lg border border-slate-700 bg-slate-900 min-w-[40px] min-h-[38px] flex items-center justify-center text-slate-200 disabled:opacity-40"
              >
                <Minus className="w-4 h-4" />
              </button>
              <div className="px-1.5 font-mono-tabular text-xs font-bold text-amber-300 whitespace-nowrap">
                {mySeat ? `${mySeat.betLevel} ${t.birrUnit}` : '--'}
              </div>
              <button
                type="button"
                disabled={!mySeat || selectedBet >= MAX_SHOT_BIRR}
                onClick={() => handleChangeBet(1)}
                aria-label={t.increaseBetAria}
                className="rounded-lg border border-slate-700 bg-slate-900 min-w-[40px] min-h-[38px] flex items-center justify-center text-slate-200 disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                disabled={!mySeat}
                onClick={() => setAutoFire((v) => !v)}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 min-h-[38px] text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap ${
                  autoFire
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                <Repeat className="w-3.5 h-3.5 shrink-0" />
                <span>{autoFire ? t.autoOn : t.auto}</span>
              </button>

              <button
                type="button"
                disabled={!mySeat}
                onClick={handleToggleLockBoss}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 min-h-[38px] text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap ${
                  lockedFishId
                    ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                <span>{lockedFishId ? t.unlock : t.lock}</span>
              </button>

              <button
                type="button"
                onClick={() => openCashier('deposit')}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500 px-2.5 min-h-[38px] text-[11px] font-bold text-slate-950 whitespace-nowrap"
              >
                <Banknote className="w-3.5 h-3.5 shrink-0" />
                <span>{t.cashBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showSeatModal && (
        <SeatSelectionWindow
          isModal
          room={room}
          user={user}
          mySeatIndex={mySeatIndex}
          selectedBet={mySeat?.betLevel ?? selectedBet}
          onSelectSeat={handleClaimSeat}
          onSelectBet={handleSelectPreGameBet}
          onStartPlay={handleStartPlay}
          onSpectate={() => setShowSeatModal(false)}
          onOpenAuth={() => {
            setShowSeatModal(false);
            setShowAuthModal(true);
          }}
          onOpenCashier={(tab) => {
            setShowSeatModal(false);
            openCashier(tab);
          }}
          onOpenPaytable={() => {
            setShowSeatModal(false);
            setShowPaytable(true);
          }}
          onOpenOperator={() => {
            setShowSeatModal(false);
            setShowOperator(true);
          }}
          onOpenSuperAdmin={() => {
            setShowSeatModal(false);
            setShowSuperAdmin(true);
          }}
          onOpenCloudTrophies={() => {
            setShowSeatModal(false);
            setShowCloudTrophies(true);
          }}
          onClose={() => setShowSeatModal(false)}
        />
      )}

      {showAuthModal && (
        <AuthPanel
          isModal
          onSuccess={handleAuthSuccess}
          onClose={() => {
            pendingSeatRef.current = null;
            setShowAuthModal(false);
          }}
        />
      )}

      {cashierTab && user && playerToken && (
        <CashierModal
          token={playerToken}
          user={user}
          initialTab={cashierTab}
          onUserUpdated={(updated) => {
            userRef.current = updated;
            setUser(updated);
          }}
          onSessionExpired={() => {
            setCashierTab(null);
            handleLogout();
            setShowAuthModal(true);
          }}
          onClose={() => setCashierTab(null)}
        />
      )}

      {showOperator && (
        <OperatorPanelModal
          operatorToken={operatorToken}
          onTokenAcquired={(tok) => setOperatorToken(tok)}
          onClose={() => setShowOperator(false)}
          onOpenSuperAdmin={() => {
            setShowOperator(false);
            setShowSuperAdmin(true);
          }}
        />
      )}

      {showSuperAdmin && (
        <SuperAdminModal
          superAdminToken={superAdminToken}
          onTokenAcquired={(tok) => setSuperAdminToken(tok)}
          onClose={() => setShowSuperAdmin(false)}
          onOpenOperatorPanel={() => {
            setShowSuperAdmin(false);
            setShowOperator(true);
          }}
        />
      )}

      {showPaytable && <PaytableModal onClose={() => setShowPaytable(false)} />}

      {showCloudTrophies && (
        <CloudTrophiesModal
          firebaseUser={firebaseUser}
          cloudProfile={cloudProfile}
          onClose={() => setShowCloudTrophies(false)}
        />
      )}

      {showAudioSettings && (
        <AudioSettingsModal
          muted={muted}
          volumes={audioVolumes}
          onToggleMute={handleToggleMute}
          onChangeVolume={handleChangeAudioVolume}
          onReset={handleResetAudio}
          onClose={() => setShowAudioSettings(false)}
        />
      )}

      <BackgroundMusicPlayer
        videoId={BACKGROUND_MUSIC_VIDEO_ID}
        enabled={musicStarted}
        muted={muted}
        volume={audioVolumes.music}
        onFallbackChange={handleMusicFallbackChange}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AppContent />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
