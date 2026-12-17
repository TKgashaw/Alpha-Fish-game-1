import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  FISH_SPECIES,
  MIN_SHOT_BIRR,
  getSeatLayouts,
  isValidBetLevel,
  type BetLevel,
  type BonusGameType,
  type BonusOffer,
  type BonusResult,
  type BulletSnapshot,
  type FishSnapshot,
  type FishSpeciesId,
  type KillEvent,
  type OperatorMetrics,
  type RoomPublicState,
  type RoomTheme,
  type SeatCapacity,
  type SeatState,
} from '../src/shared/gameCatalog.ts';
import type { ArcadeStore } from './store.ts';

interface InternalFish {
  id: string;
  speciesId: FishSpeciesId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseSpeed: number;
  angle: number;
  waveAmp: number;
  waveFreq: number;
  phase: number;
  hitFlashUntil: number;
  spawnTime: number;
}

interface InternalBullet {
  id: string;
  seatIndex: number;
  userId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  betLevel: BetLevel;
  lockedFishId: string | null;
  color: string;
  isOverdrive: boolean;
  bounces: number;
}

interface ConnectedClient {
  ws: WebSocket;
  userId: string | null;
  seatIndex: number | null;
}

const BULLET_SPEED = 1280; // px/sec on 1080x1920 portrait arena
const TICK_MS = 50; // 20Hz authoritative tick
const MAX_ACTIVE_FISH = 28;

export class GameEngine {
  private store: ArcadeStore;
  private clients = new Set<ConnectedClient>();
  private seats: SeatState[] = [];
  private fishes: InternalFish[] = [];
  private bullets: InternalBullet[] = [];
  private pendingBonuses = new Map<string, BonusOffer>();
  private bossBanner: RoomPublicState['bossBanner'] = null;
  private lastTickAt = Date.now();
  private lastBossSpawnAt = Date.now() - 28_000;
  private lastWaveSpawnAt = Date.now() - 19_000;
  private tickInterval: NodeJS.Timeout | null = null;
  private recentKills: KillEvent[] = [];

  constructor(store: ArcadeStore) {
    this.store = store;
    this.initSeats(this.store.getRoomConfig().seatCapacity);
    this.seedInitialFish();
  }

  public start() {
    if (this.tickInterval) return;
    this.lastTickAt = Date.now();
    this.tickInterval = setInterval(() => {
      try {
        this.tick();
      } catch (err) {
        console.error('GameEngine tick error:', err);
      }
    }, TICK_MS);
  }

  public stop() {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  private initSeats(capacity: SeatCapacity) {
    const layouts = getSeatLayouts(capacity);
    const oldSeated = this.seats.filter((s) => s.occupied && s.userId);
    this.seats = layouts.map((layout) => ({
      seatIndex: layout.seatIndex,
      occupied: false,
      userId: null,
      username: null,
      displayName: null,
      balanceBirr: 0,
      sessionScore: 0,
      betLevel: 2,
      angle: layout.defaultAngle,
      lockedFishId: null,
      overdriveUntil: 0,
      bonusEnergy: 0,
    }));

    // Reassign previously seated players if capacity changed
    for (const prev of oldSeated) {
      const target =
        prev.seatIndex < this.seats.length && !this.seats[prev.seatIndex].occupied
          ? this.seats[prev.seatIndex]
          : this.seats.find((s) => !s.occupied);
      if (target && prev.userId) {
        target.occupied = true;
        target.userId = prev.userId;
        target.username = prev.username;
        target.displayName = prev.displayName;
        target.balanceBirr = this.store.getPlayerBalance(prev.userId);
        target.sessionScore = prev.sessionScore;
        target.betLevel = prev.betLevel;
        target.overdriveUntil = prev.overdriveUntil;
        target.bonusEnergy = prev.bonusEnergy;
        for (const client of this.clients) {
          if (client.userId === prev.userId) {
            client.seatIndex = target.seatIndex;
          }
        }
      } else if (prev.userId) {
        for (const client of this.clients) {
          if (client.userId === prev.userId) {
            client.seatIndex = null;
          }
        }
      }
    }
  }

  private seedInitialFish() {
    for (let i = 0; i < 18; i++) {
      this.spawnRandomFish(true);
    }
  }

  private pickWeightedSpecies(): FishSpeciesId {
    const candidates = Object.values(FISH_SPECIES).filter((s) => s.spawnWeight > 0);
    const total = candidates.reduce((acc, s) => acc + s.spawnWeight, 0);
    let roll = Math.random() * total;
    for (const s of candidates) {
      roll -= s.spawnWeight;
      if (roll <= 0) return s.id;
    }
    return 'clownfish';
  }

  private spawnRandomFish(insideArena = false) {
    if (this.fishes.length >= MAX_ACTIVE_FISH) return;
    const speciesId = this.pickWeightedSpecies();
    const species = FISH_SPECIES[speciesId];
    const fromLeft = Math.random() < 0.5;
    const margin = species.radius + 70;
    const x = insideArena
      ? 140 + Math.random() * (ARENA_WIDTH - 280)
      : fromLeft
        ? -margin
        : ARENA_WIDTH + margin;
    const y = 230 + Math.random() * (ARENA_HEIGHT - 540);
    const baseAngle = fromLeft ? (Math.random() - 0.5) * 0.62 : Math.PI + (Math.random() - 0.5) * 0.62;
    const speed = species.speed * (0.9 + Math.random() * 0.25);

    this.fishes.push({
      id: `f_${crypto.randomUUID().slice(0, 8)}`,
      speciesId,
      x,
      y,
      vx: Math.cos(baseAngle) * speed,
      vy: Math.sin(baseAngle) * speed,
      baseSpeed: speed,
      angle: baseAngle,
      waveAmp: species.tier === 'boss' ? 24 : 26 + Math.random() * 38,
      waveFreq: 1.1 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      hitFlashUntil: 0,
      spawnTime: Date.now(),
    });
  }

  private spawnTideSchool() {
    const schoolSpecies: FishSpeciesId[] = ['clownfish', 'damselfish', 'butterfly', 'puffer'];
    const speciesId = schoolSpecies[Math.floor(Math.random() * schoolSpecies.length)];
    const species = FISH_SPECIES[speciesId];
    const fromLeft = Math.random() < 0.5;
    const startY = 300 + Math.random() * (ARENA_HEIGHT - 720);
    const count = 6;
    for (let i = 0; i < count; i++) {
      if (this.fishes.length >= MAX_ACTIVE_FISH + 4) break;
      const offsetX = (fromLeft ? -1 : 1) * (80 + i * 74);
      const offsetY = (i % 2 === 0 ? -1 : 1) * (26 + (i % 3) * 20);
      const baseAngle = fromLeft ? 0 : Math.PI;
      this.fishes.push({
        id: `f_${crypto.randomUUID().slice(0, 8)}`,
        speciesId,
        x: (fromLeft ? 0 : ARENA_WIDTH) + offsetX,
        y: Math.max(220, Math.min(ARENA_HEIGHT - 300, startY + offsetY)),
        vx: Math.cos(baseAngle) * species.speed,
        vy: 0,
        baseSpeed: species.speed,
        angle: baseAngle,
        waveAmp: 42,
        waveFreq: 1.8,
        phase: i * 0.45,
        hitFlashUntil: 0,
        spawnTime: Date.now(),
      });
    }
  }

  private spawnBoss() {
    const hasBoss = this.fishes.some((f) => FISH_SPECIES[f.speciesId].tier === 'boss');
    if (hasBoss) return;
    const speciesId: FishSpeciesId = 'golden_dragon';
    const species = FISH_SPECIES[speciesId];
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? -180 : ARENA_WIDTH + 180;
    const y = ARENA_HEIGHT * 0.45 + (Math.random() - 0.5) * 340;
    const angle = fromLeft ? 0 : Math.PI;

    this.fishes.push({
      id: `boss_${crypto.randomUUID().slice(0, 8)}`,
      speciesId,
      x,
      y,
      vx: Math.cos(angle) * species.speed,
      vy: 0,
      baseSpeed: species.speed,
      angle,
      waveAmp: 82,
      waveFreq: 0.78,
      phase: 0,
      hitFlashUntil: 0,
      spawnTime: Date.now(),
    });
  }

  public addClient(ws: WebSocket) {
    const client: ConnectedClient = { ws, userId: null, seatIndex: null };
    this.clients.add(client);

    this.sendToClient(ws, {
      type: 'room:init',
      room: this.getPublicRoomState(),
      fishes: this.getFishSnapshots(),
      bullets: this.getBulletSnapshots(),
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (!msg || typeof msg !== 'object') return;
        this.handleClientMessage(client, msg);
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('error', () => {
      this.handleDisconnect(client);
    });

    ws.on('close', () => {
      this.handleDisconnect(client);
    });
  }

  private handleDisconnect(client: ConnectedClient) {
    if (client.seatIndex !== null && client.userId) {
      // Only vacate if no other socket holds this seat for this user
      let otherActive = false;
      for (const c of this.clients) {
        if (c !== client && c.userId === client.userId && c.seatIndex === client.seatIndex) {
          otherActive = true;
          break;
        }
      }
      if (!otherActive) {
        this.vacateSeat(client.seatIndex, client.userId);
      }
    }
    this.clients.delete(client);
  }

  private sendToClient(ws: WebSocket, payload: unknown) {
    if (ws.readyState === ws.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // Socket closed mid-send
      }
    }
  }

  private broadcast(payload: unknown) {
    const text = JSON.stringify(payload);
    for (const c of this.clients) {
      if (c.ws.readyState === c.ws.OPEN) {
        try {
          c.ws.send(text);
        } catch {
          // Socket closed mid-broadcast
        }
      }
    }
  }

  public broadcastRoomState() {
    this.broadcast({
      type: 'room:state',
      room: this.getPublicRoomState(),
    });
  }

  public syncPlayerBalance(userId: string) {
    const balanceBirr = this.store.getPlayerBalance(userId);
    let updated = false;
    for (const seat of this.seats) {
      if (seat.occupied && seat.userId === userId) {
        seat.balanceBirr = balanceBirr;
        updated = true;
      }
    }
    if (updated) {
      this.broadcastRoomState();
    }
    const profile = this.store.getPlayer(userId);
    for (const c of this.clients) {
      if (c.userId === userId) {
        this.sendToClient(c.ws, { type: 'wallet:sync', balanceBirr, user: profile });
      }
    }
  }

  public applyConfigChange(update: {
    holdPercentage?: number;
    seatCapacity?: SeatCapacity;
    theme?: RoomTheme;
  }) {
    const prevCap = this.store.getRoomConfig().seatCapacity;
    const nextConfig = this.store.updateRoomConfig(update);
    if (nextConfig.seatCapacity !== prevCap) {
      this.initSeats(nextConfig.seatCapacity);
    }
    this.broadcastRoomState();
  }

  public getOperatorMetrics(): OperatorMetrics {
    const cfg = this.store.getRoomConfig();
    const activePlayers = this.seats.filter((s) => s.occupied).length;
    const onlineSet = new Set<string>();
    for (const c of this.clients) {
      if (c.userId) onlineSet.add(c.userId);
    }
    const netHouseProfit = cfg.totalWagered - cfg.totalPaidOut;
    const actualHoldPercentage =
      cfg.totalWagered > 0
        ? Number(((netHouseProfit / cfg.totalWagered) * 100).toFixed(2))
        : cfg.holdPercentage;
    return {
      holdPercentage: cfg.holdPercentage,
      effectiveRtp: 100 - cfg.holdPercentage,
      seatCapacity: cfg.seatCapacity,
      theme: cfg.theme,
      totalWagered: cfg.totalWagered,
      totalPaidOut: cfg.totalPaidOut,
      netHouseProfit,
      actualHoldPercentage,
      activePlayers,
      onlinePlayers: onlineSet.size,
      totalRegisteredPlayers: this.store.getTotalRegisteredPlayers(),
      pendingDepositsCount: this.store.getPendingDepositsCount(),
      pendingWithdrawalsCount: this.store.getPendingWithdrawalsCount(),
    };
  }

  public getPublicRoomState(): RoomPublicState {
    const cfg = this.store.getRoomConfig();
    return {
      theme: 'golden_treasure',
      seatCapacity: cfg.seatCapacity,
      holdPercentage: cfg.holdPercentage,
      effectiveRtp: 100 - cfg.holdPercentage,
      seats: this.seats.map((s) => ({ ...s })),
      bossBanner: null,
    };
  }

  private getFishSnapshots(): FishSnapshot[] {
    return this.fishes.map((f) => ({
      id: f.id,
      speciesId: f.speciesId,
      x: Math.round(f.x * 10) / 10,
      y: Math.round(f.y * 10) / 10,
      angle: Math.round(f.angle * 1000) / 1000,
      hitFlashUntil: f.hitFlashUntil,
    }));
  }

  private getBulletSnapshots(): BulletSnapshot[] {
    return this.bullets.map((b) => ({
      id: b.id,
      seatIndex: b.seatIndex,
      x: Math.round(b.x * 10) / 10,
      y: Math.round(b.y * 10) / 10,
      vx: Math.round(b.vx * 10) / 10,
      vy: Math.round(b.vy * 10) / 10,
      betLevel: b.betLevel,
      color: b.color,
      isOverdrive: b.isOverdrive,
    }));
  }

  private vacateSeat(seatIndex: number, userId: string) {
    const seat = this.seats[seatIndex];
    if (!seat || seat.userId !== userId) return;
    const layout = getSeatLayouts(this.store.getRoomConfig().seatCapacity)[seatIndex];
    seat.occupied = false;
    seat.userId = null;
    seat.username = null;
    seat.displayName = null;
    seat.balanceBirr = 0;
    seat.sessionScore = 0;
    seat.betLevel = 2;
    seat.angle = layout ? layout.defaultAngle : -Math.PI / 2;
    seat.lockedFishId = null;
    seat.overdriveUntil = 0;
    seat.bonusEnergy = 0;
    this.broadcastRoomState();
  }

  private handleClientMessage(client: ConnectedClient, msg: Record<string, unknown>) {
    const type = msg.type;
    if (type === 'auth') {
      const token = typeof msg.token === 'string' ? msg.token : '';
      const payload = this.store.verifyToken(token);
      if (!payload || payload.role !== 'player') {
        this.sendToClient(client.ws, { type: 'auth:error', error: 'Invalid player session.' });
        return;
      }
      const profile = this.store.getPlayer(payload.sub);
      if (!profile) {
        this.sendToClient(client.ws, { type: 'auth:error', error: 'Player account not found.' });
        return;
      }
      client.userId = profile.id;
      const existingSeat = this.seats.find((s) => s.occupied && s.userId === profile.id);
      if (existingSeat) {
        client.seatIndex = existingSeat.seatIndex;
      }
      this.sendToClient(client.ws, {
        type: 'auth:ok',
        user: profile,
        seatIndex: client.seatIndex,
        room: this.getPublicRoomState(),
      });
      return;
    }

    if (type === 'logout') {
      if (client.seatIndex !== null && client.userId) {
        this.vacateSeat(client.seatIndex, client.userId);
      }
      client.userId = null;
      client.seatIndex = null;
      return;
    }

    if (!client.userId) {
      this.sendToClient(client.ws, { type: 'action:error', error: 'Please sign in first.' });
      return;
    }

    if (type === 'seat:claim') {
      const requested = Number(msg.seatIndex);
      if (!Number.isInteger(requested) || requested < 0 || requested >= this.seats.length) {
        return;
      }
      const seat = this.seats[requested];
      if (seat.occupied && seat.userId !== client.userId) {
        this.sendToClient(client.ws, { type: 'action:error', error: 'Seat is already occupied.' });
        return;
      }
      // Leave previous seat if seated elsewhere
      if (client.seatIndex !== null && client.seatIndex !== requested) {
        this.vacateSeat(client.seatIndex, client.userId);
      }
      const profile = this.store.getPlayer(client.userId);
      if (!profile) return;

      const requestedBet = Number(msg.betLevel);
      const initialBet: BetLevel = isValidBetLevel(requestedBet) ? requestedBet : MIN_SHOT_BIRR;

      seat.occupied = true;
      seat.userId = profile.id;
      seat.username = profile.username;
      seat.displayName = profile.displayName;
      seat.balanceBirr = profile.balanceBirr;
      seat.sessionScore = 0;
      seat.betLevel = initialBet;
      seat.bonusEnergy = 0;
      client.seatIndex = requested;
      this.broadcastRoomState();
      return;
    }

    if (type === 'seat:leave') {
      if (client.seatIndex !== null) {
        this.vacateSeat(client.seatIndex, client.userId);
        client.seatIndex = null;
      }
      return;
    }

    if (client.seatIndex === null) return;
    const seat = this.seats[client.seatIndex];
    if (!seat || !seat.occupied || seat.userId !== client.userId) return;

    if (type === 'cannon:aim') {
      const angle = Number(msg.angle);
      if (Number.isFinite(angle)) {
        seat.angle = angle;
      }
      if (msg.lockedFishId === null || typeof msg.lockedFishId === 'string') {
        seat.lockedFishId = msg.lockedFishId;
      }
      return;
    }

    if (type === 'cannon:bet') {
      const bet = Number(msg.betLevel);
      if (isValidBetLevel(bet)) {
        seat.betLevel = bet;
        this.broadcastRoomState();
      }
      return;
    }

    if (type === 'cannon:fire') {
      const angle = Number(msg.angle);
      if (!Number.isFinite(angle)) return;
      seat.angle = angle;

      // Limit active bullets per player to prevent spam
      const activeOwnBullets = this.bullets.filter((b) => b.seatIndex === seat.seatIndex).length;
      if (activeOwnBullets >= 16) return;

      const isOverdrive = seat.overdriveUntil > Date.now();
      const shotCost = seat.betLevel; // 2 Birr min .. 100 Birr max from player fund

      const deducted = this.store.recordShotWager(client.userId, shotCost);
      if (!deducted) {
        this.sendToClient(client.ws, {
          type: 'action:error',
          error: 'Insufficient funds. Deposit Birr in the Cashier to play.',
        });
        return;
      }

      seat.balanceBirr = this.store.getPlayerBalance(client.userId);
      seat.bonusEnergy = Math.min(100, seat.bonusEnergy + 3);
      this.sendToClient(client.ws, { type: 'wallet:sync', balanceBirr: seat.balanceBirr });

      const layouts = getSeatLayouts(this.store.getRoomConfig().seatCapacity);
      const layout = layouts[seat.seatIndex];
      const rawOriginX = Number(msg.originX);
      const rawOriginY = Number(msg.originY);
      const baseX =
        Number.isFinite(rawOriginX) && rawOriginX >= 60 && rawOriginX <= ARENA_WIDTH - 60
          ? rawOriginX
          : ARENA_WIDTH / 2;
      const baseY =
        Number.isFinite(rawOriginY) && rawOriginY >= 40 && rawOriginY <= ARENA_HEIGHT - 20
          ? rawOriginY
          : ARENA_HEIGHT - 125;
      const muzzleDist = 66;
      const startX = baseX + Math.cos(angle) * muzzleDist;
      const startY = baseY + Math.sin(angle) * muzzleDist;

      this.bullets.push({
        id: `b_${crypto.randomUUID().slice(0, 8)}`,
        seatIndex: seat.seatIndex,
        userId: client.userId,
        x: startX,
        y: startY,
        vx: Math.cos(angle) * BULLET_SPEED,
        vy: Math.sin(angle) * BULLET_SPEED,
        betLevel: seat.betLevel,
        lockedFishId: typeof msg.lockedFishId === 'string' ? msg.lockedFishId : seat.lockedFishId,
        color: layout.color,
        isOverdrive,
        bounces: 0,
      });

      // When bonusEnergy reaches 100, auto-award Golden Dragon Vault payout in-arena with zero popup
      if (seat.bonusEnergy >= 100) {
        seat.bonusEnergy = 0;
        const vaultBonus = this.awardInstantVaultBonus(seat, seat.betLevel);
        if (vaultBonus > 0) {
          this.recentKills.push({
            fishId: `vault_${crypto.randomUUID().slice(0, 6)}`,
            speciesId: 'golden_dragon',
            x: startX,
            y: Math.max(180, startY - 140),
            seatIndex: seat.seatIndex,
            displayName: seat.displayName ?? 'Player',
            payout: vaultBonus,
            multiplier: Math.max(2, Math.round(vaultBonus / Math.max(1, seat.betLevel))),
            effectType: 'boss',
          });
        }
        this.sendToClient(client.ws, { type: 'wallet:sync', balanceBirr: seat.balanceBirr });
        this.broadcastRoomState();
      }
      return;
    }

    if (type === 'bonus:launch_energy') {
      if (seat.bonusEnergy < 100) return;
      seat.bonusEnergy = 0;
      const vaultBonus = this.awardInstantVaultBonus(seat, seat.betLevel);
      if (vaultBonus > 0) {
        this.broadcast({
          type: 'tick',
          t: Date.now(),
          fishes: this.getFishSnapshots(),
          bullets: this.getBulletSnapshots(),
          kills: [
            {
              fishId: `vault_${crypto.randomUUID().slice(0, 6)}`,
              speciesId: 'golden_dragon',
              x: ARENA_WIDTH / 2,
              y: ARENA_HEIGHT / 2,
              seatIndex: seat.seatIndex,
              displayName: seat.displayName ?? 'Player',
              payout: vaultBonus,
              multiplier: Math.max(2, Math.round(vaultBonus / Math.max(1, seat.betLevel))),
              effectType: 'boss',
            },
          ],
        });
      }
      this.broadcastRoomState();
      return;
    }

    if (type === 'bonus:play') {
      const offerId = typeof msg.offerId === 'string' ? msg.offerId : '';
      const gameType = msg.gameType as BonusGameType;
      const pickIndex = Number(msg.pickIndex ?? 0);
      this.resolveBonusPlay(client, seat, offerId, gameType, pickIndex);
      return;
    }
  }

  private awardInstantVaultBonus(seat: SeatState, baseStake: number): number {
    if (!seat.userId) return 0;
    const hold = this.store.getRoomConfig().holdPercentage;
    if (hold >= 100) return 0;
    const rtpFactor = Math.max(0.08, (100 - hold) / 80);
    const segments = [3, 5, 8, 12, 20, 35];
    const weights = segments.map((_, idx) => {
      const baseW = Math.pow(0.56, idx);
      return idx >= 3 ? baseW * (0.45 + rtpFactor * 0.9) : baseW;
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * totalW;
    let multiplier = segments[0];
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        multiplier = segments[i];
        break;
      }
    }
    const payout = Math.round(baseStake * multiplier);
    if (payout > 0) {
      this.store.recordWinPayout(seat.userId, payout);
      seat.balanceBirr = this.store.getPlayerBalance(seat.userId);
      seat.sessionScore += payout;
    }
    return payout;
  }

  private issueBonusOffer(
    client: ConnectedClient,
    seat: SeatState,
    triggerLabel: string,
    baseStake: number
  ) {
    const offerId = `bon_${crypto.randomUUID().slice(0, 8)}`;
    const offer: BonusOffer = {
      offerId,
      userId: seat.userId!,
      seatIndex: seat.seatIndex,
      triggerLabel,
      baseStake,
      availableChoices: ['wheel', 'chest_pick', 'dragon_dice'],
      expiresAt: Date.now() + 90_000,
    };
    this.pendingBonuses.set(offerId, offer);
    this.sendToClient(client.ws, {
      type: 'bonus:offer',
      offer,
    });
  }

  private resolveBonusPlay(
    client: ConnectedClient,
    seat: SeatState,
    offerId: string,
    gameType: BonusGameType,
    pickIndex: number
  ) {
    const offer = this.pendingBonuses.get(offerId);
    if (!offer || offer.userId !== seat.userId) return;
    if (!offer.availableChoices.includes(gameType)) return;
    this.pendingBonuses.delete(offerId);

    const hold = this.store.getRoomConfig().holdPercentage;
    const rtpFactor = hold >= 100 ? 0 : Math.max(0.05, (100 - hold) / 80);

    let multiplier = 0;
    let detailText = '';
    let extraPayload: Record<string, unknown> = {};

    if (gameType === 'wheel') {
      const segments = [2, 3, 5, 8, 12, 20, 35, 50];
      // Lower hold = higher chance at higher segments
      const weights = segments.map((_, idx) => {
        const baseW = Math.pow(0.58, idx);
        return idx >= 4 ? baseW * (0.4 + rtpFactor * 0.9) : baseW;
      });
      const totalW = weights.reduce((a, b) => a + b, 0);
      let roll = Math.random() * totalW;
      let chosenIdx = 0;
      for (let i = 0; i < weights.length; i++) {
        roll -= weights[i];
        if (roll <= 0) {
          chosenIdx = i;
          break;
        }
      }
      multiplier = hold >= 100 ? 0 : segments[chosenIdx];
      detailText = `Royal Wheel landed on ${multiplier}x`;
      extraPayload = { wheelSegments: segments, landedIndex: chosenIdx };
    } else if (gameType === 'chest_pick') {
      const pool = hold >= 100 ? [0, 0, 0, 0, 0] : [3, 5, 10, 20, 45];
      // Shuffle pool
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const safeIdx = Math.max(0, Math.min(4, Math.floor(pickIndex)));
      // Apply hold bias: if hold is high, nudge highest chest away occasionally
      if (hold > 65 && shuffled[safeIdx] >= 20 && Math.random() < (hold - 55) / 50) {
        const swapIdx = shuffled.findIndex((v) => v <= 5);
        if (swapIdx !== -1) {
          const tmp = shuffled[safeIdx];
          shuffled[safeIdx] = shuffled[swapIdx];
          shuffled[swapIdx] = tmp;
        }
      }
      multiplier = shuffled[safeIdx];
      detailText = `Opened Chest #${safeIdx + 1} for ${multiplier}x Treasure`;
      extraPayload = { chestValues: shuffled, pickedIndex: safeIdx };
    } else {
      // dragon_dice
      const d1 = 1 + Math.floor(Math.random() * 6);
      const d2 = 1 + Math.floor(Math.random() * 6);
      const d3 = 1 + Math.floor(Math.random() * 6);
      const sum = d1 + d2 + d3;
      const isTriple = d1 === d2 && d2 === d3;
      if (hold >= 100) {
        multiplier = 0;
      } else if (isTriple) {
        multiplier = Math.round(35 * Math.max(0.5, rtpFactor));
      } else {
        multiplier = Math.max(2, Math.round((sum / 2) * Math.max(0.4, rtpFactor)));
      }
      detailText = isTriple
        ? `Triple ${d1}s! Imperial Vault ${multiplier}x`
        : `Rolled ${d1} + ${d2} + ${d3} (${sum}) -> ${multiplier}x`;
      extraPayload = { dice: [d1, d2, d3], isTriple };
    }

    const payout = Math.round(offer.baseStake * multiplier);
    if (payout > 0) {
      this.store.recordWinPayout(seat.userId!, payout);
      seat.balanceBirr = this.store.getPlayerBalance(seat.userId!);
      seat.sessionScore += payout;
    }

    const result: BonusResult = {
      offerId,
      userId: seat.userId!,
      seatIndex: seat.seatIndex,
      displayName: seat.displayName ?? 'Player',
      gameType,
      multiplier,
      payout,
      detailText,
    };

    this.sendToClient(client.ws, {
      type: 'bonus:resolved',
      result,
      ...extraPayload,
    });
    this.broadcast({
      type: 'bonus:announcement',
      result,
    });
    this.broadcastRoomState();
  }

  private tick() {
    const now = Date.now();
    const dt = Math.min(0.1, (now - this.lastTickAt) / 1000);
    this.lastTickAt = now;

    // 1. Spawn fish / schools / bosses
    if (this.fishes.length < MAX_ACTIVE_FISH && Math.random() < 0.36) {
      this.spawnRandomFish(false);
    }
    if (now - this.lastWaveSpawnAt > 24_000) {
      this.lastWaveSpawnAt = now;
      this.spawnTideSchool();
    }
    if (now - this.lastBossSpawnAt > 36_000) {
      this.lastBossSpawnAt = now;
      this.spawnBoss();
    }

    // 2. Move fish along sinusoidal currents
    const aliveFish: InternalFish[] = [];
    for (const fish of this.fishes) {
      const age = (now - fish.spawnTime) / 1000;
      const perpAngle = fish.angle + Math.PI / 2;
      const waveOffsetVel =
        Math.cos(age * fish.waveFreq + fish.phase) * fish.waveAmp * fish.waveFreq;
      fish.x += (fish.vx + Math.cos(perpAngle) * waveOffsetVel) * dt;
      fish.y += (fish.vy + Math.sin(perpAngle) * waveOffsetVel) * dt;

      // Soft vertical bounds within portrait tank
      if (fish.y < 190) {
        fish.y = 190;
        fish.vy = Math.abs(fish.vy);
      } else if (fish.y > ARENA_HEIGHT - 260) {
        fish.y = ARENA_HEIGHT - 260;
        fish.vy = -Math.abs(fish.vy);
      }

      const margin = 260;
      if (fish.x > -margin && fish.x < ARENA_WIDTH + margin) {
        aliveFish.push(fish);
      }
    }
    this.fishes = aliveFish;

    // 3. Move bullets & check collisions
    const remainingBullets: InternalBullet[] = [];
    const removedFishIds = new Set<string>();
    let seatsDirty = false;

    for (const bullet of this.bullets) {
      // Homing if locked fish still alive
      if (bullet.lockedFishId) {
        const target = this.fishes.find(
          (f) => f.id === bullet.lockedFishId && !removedFishIds.has(f.id)
        );
        if (target) {
          const a = Math.atan2(target.y - bullet.y, target.x - bullet.x);
          bullet.vx = Math.cos(a) * BULLET_SPEED;
          bullet.vy = Math.sin(a) * BULLET_SPEED;
        }
      }

      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;

      // Arcade wall ricochet (up to 3 bounces)
      let bounced = false;
      if (bullet.x < 16) {
        bullet.x = 16;
        bullet.vx = Math.abs(bullet.vx);
        bounced = true;
      } else if (bullet.x > ARENA_WIDTH - 16) {
        bullet.x = ARENA_WIDTH - 16;
        bullet.vx = -Math.abs(bullet.vx);
        bounced = true;
      }
      if (bullet.y < 16) {
        bullet.y = 16;
        bullet.vy = Math.abs(bullet.vy);
        bounced = true;
      } else if (bullet.y > ARENA_HEIGHT - 16) {
        bullet.y = ARENA_HEIGHT - 16;
        bullet.vy = -Math.abs(bullet.vy);
        bounced = true;
      }
      if (bounced) bullet.bounces += 1;
      if (bullet.bounces > 3) continue;

      // Hit test against fish
      let hitFish: InternalFish | null = null;
      for (const fish of this.fishes) {
        if (removedFishIds.has(fish.id)) continue;
        // If locked, prioritize locked target unless colliding directly
        const species = FISH_SPECIES[fish.speciesId];
        const dx = bullet.x - fish.x;
        const dy = bullet.y - fish.y;
        const hitRadius = species.radius + 14;
        if (dx * dx + dy * dy <= hitRadius * hitRadius) {
          hitFish = fish;
          break;
        }
      }

      if (!hitFish) {
        remainingBullets.push(bullet);
        continue;
      }

      // Bullet hit! Resolve catch probability using Hold Percentage (20%..100%)
      hitFish.hitFlashUntil = now + 130;
      const holdPercentage = this.store.getRoomConfig().holdPercentage;
      const rtp = holdPercentage >= 100 ? 0 : (100 - holdPercentage) / 100;
      const species = FISH_SPECIES[hitFish.speciesId];

      // Expected return per shot:
      // P(catch) * (multiplier * betLevel) = rtp * 0.86 * betLevel
      // (leaving ~14% RTP room for Bomb Crab, Lightning Eel, Overdrive, and Bonus Games)
      const overdriveBoost = bullet.isOverdrive ? 1.5 : 1;
      const catchChance =
        holdPercentage >= 100
          ? 0
          : Math.min(0.72, (rtp * 0.86 * overdriveBoost) / species.multiplier);

      if (Math.random() < catchChance) {
        removedFishIds.add(hitFish.id);
        const seat = this.seats[bullet.seatIndex];
        const payoutMultiplier = species.multiplier * (bullet.isOverdrive ? 2 : 1);
        let totalPayout = bullet.betLevel * payoutMultiplier;
        const chainTargets: Array<{ x: number; y: number; fishId: string }> = [];
        let effectType: KillEvent['effectType'] =
          species.tier === 'boss' ? 'boss' : 'standard';

        // Special area effects
        if (species.specialFeature === 'bomb') {
          effectType = 'bomb';
          let splashCount = 0;
          for (const other of this.fishes) {
            if (removedFishIds.has(other.id) || other.id === hitFish.id) continue;
            const otherSp = FISH_SPECIES[other.speciesId];
            if (otherSp.tier === 'boss') continue;
            const dist = Math.hypot(other.x - hitFish.x, other.y - hitFish.y);
            if (dist <= 350 && splashCount < 5) {
              removedFishIds.add(other.id);
              totalPayout += Math.round(bullet.betLevel * otherSp.multiplier * 0.7);
              chainTargets.push({ x: other.x, y: other.y, fishId: other.id });
              splashCount += 1;
            }
          }
        } else if (species.specialFeature === 'lightning') {
          effectType = 'lightning';
          let chainCount = 0;
          for (const other of this.fishes) {
            if (removedFishIds.has(other.id) || other.id === hitFish.id) continue;
            const otherSp = FISH_SPECIES[other.speciesId];
            if (otherSp.tier === 'boss') continue;
            if (chainCount < 4) {
              removedFishIds.add(other.id);
              totalPayout += Math.round(bullet.betLevel * otherSp.multiplier * 0.75);
              chainTargets.push({ x: other.x, y: other.y, fishId: other.id });
              chainCount += 1;
            }
          }
        }

        if (seat && seat.occupied && seat.userId === bullet.userId) {
          // Boss overdrive & instant in-arena Treasure Bonus (no interrupting popup)
          if (species.specialFeature === 'overdrive_boss') {
            seat.overdriveUntil = now + 10_000;
          }
          if (
            species.specialFeature === 'chest_bonus' ||
            species.specialFeature === 'wheel_bonus' ||
            species.specialFeature === 'overdrive_boss'
          ) {
            totalPayout += this.awardInstantVaultBonus(seat, bullet.betLevel);
          }

          this.store.recordWinPayout(bullet.userId, totalPayout);
          seat.balanceBirr = this.store.getPlayerBalance(bullet.userId);
          seat.sessionScore += totalPayout;
          seatsDirty = true;
        }

        this.recentKills.push({
          fishId: hitFish.id,
          speciesId: hitFish.speciesId,
          x: hitFish.x,
          y: hitFish.y,
          seatIndex: bullet.seatIndex,
          displayName: seat?.displayName ?? 'Player',
          payout: totalPayout,
          multiplier: species.multiplier,
          chainTargets: chainTargets.length > 0 ? chainTargets : undefined,
          effectType,
        });
      }
    }

    this.bullets = remainingBullets;
    if (removedFishIds.size > 0) {
      this.fishes = this.fishes.filter((f) => !removedFishIds.has(f.id));
    }

    // Expire expired bonuses
    for (const [id, offer] of this.pendingBonuses.entries()) {
      if (offer.expiresAt < now) {
        this.pendingBonuses.delete(id);
      }
    }

    // Broadcast compact 20Hz snapshot
    this.broadcast({
      type: 'tick',
      t: now,
      fishes: this.getFishSnapshots(),
      bullets: this.getBulletSnapshots(),
      kills: this.recentKills.length > 0 ? this.recentKills : undefined,
      seatAngles: this.seats.map((s) => ({
        seatIndex: s.seatIndex,
        angle: s.angle,
        lockedFishId: s.lockedFishId,
        bonusEnergy: s.bonusEnergy,
        overdriveUntil: s.overdriveUntil,
        balanceBirr: s.balanceBirr,
      })),
    });
    this.recentKills = [];

    if (seatsDirty) {
      this.broadcastRoomState();
    }
  }
}
