export const ARENA_WIDTH = 1080;
export const ARENA_HEIGHT = 1920;

export type SeatCapacity = 4 | 6 | 8 | 10;
export type RoomTheme = 'golden_treasure';
export type BonusGameType = 'wheel' | 'chest_pick' | 'dragon_dice';

export const MIN_SHOT_BIRR = 2;
export const MAX_SHOT_BIRR = 100;
export const SHOT_STEP_BIRR = 2;

export const BET_LEVELS: readonly number[] = Array.from(
  { length: (MAX_SHOT_BIRR - MIN_SHOT_BIRR) / SHOT_STEP_BIRR + 1 },
  (_, i) => MIN_SHOT_BIRR + i * SHOT_STEP_BIRR
);

export const BET_PRESETS: readonly number[] = [2, 4, 10, 20, 50, 100];
export type BetLevel = number;

export function isValidBetLevel(val: unknown): val is number {
  return (
    typeof val === 'number' &&
    Number.isInteger(val) &&
    val >= MIN_SHOT_BIRR &&
    val <= MAX_SHOT_BIRR &&
    val % SHOT_STEP_BIRR === 0
  );
}

export function normalizeBetLevel(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return MIN_SHOT_BIRR;
  const snapped = Math.round(num / SHOT_STEP_BIRR) * SHOT_STEP_BIRR;
  return Math.max(MIN_SHOT_BIRR, Math.min(MAX_SHOT_BIRR, snapped));
}

export type EthiopianPaymentId = 'telebirr' | 'cbe_birr' | 'safaricom';

export interface EthiopianPaymentProvider {
  id: EthiopianPaymentId;
  name: string;
  accountNumber: string;
  shortNote: string;
}

export const ETHIOPIAN_PAYMENT_PROVIDERS: readonly EthiopianPaymentProvider[] = [
  {
    id: 'telebirr',
    name: 'Telebirr',
    accountNumber: '0998029070',
    shortNote: 'Send Birr via Telebirr app or *127#',
  },
  {
    id: 'cbe_birr',
    name: 'CBE Birr',
    accountNumber: '0909690135',
    shortNote: 'Send Birr via CBE Birr app or *847#',
  },
  {
    id: 'safaricom',
    name: 'Safaricom (M-Pesa)',
    accountNumber: '0710736453',
    shortNote: 'Send Birr via M-Pesa / Safaricom',
  },
] as const;

export interface SeatLayout {
  seatIndex: number;
  x: number;
  y: number;
  side: 'bottom' | 'top' | 'left' | 'right';
  defaultAngle: number;
  color: string;
  accent: string;
  label: string;
}

const SEAT_COLORS = [
  { color: '#f59e0b', accent: '#fef3c7', label: 'Imperial Gold' },
  { color: '#06b6d4', accent: '#cffafe', label: 'Sapphire Tide' },
  { color: '#f43f5e', accent: '#ffe4e6', label: 'Royal Crimson' },
  { color: '#10b981', accent: '#d1fae5', label: 'Jade Emperor' },
  { color: '#8b5cf6', accent: '#ede9fe', label: 'Amethyst Crown' },
  { color: '#fb923c', accent: '#ffedd5', label: 'Solar Amber' },
  { color: '#38bdf8', accent: '#e0f2fe', label: 'Cerulean Crest' },
  { color: '#ec4899', accent: '#fce7f3', label: 'Lotus Pearl' },
  { color: '#a3e635', accent: '#ecfccb', label: 'Seafoam Mint' },
  { color: '#eab308', accent: '#fef9c3', label: 'Sovereign Brass' },
];

export function getSeatLayouts(capacity: SeatCapacity): SeatLayout[] {
  const layouts: SeatLayout[] = [];

  const pushSeat = (
    seatIndex: number,
    x: number,
    y: number,
    side: 'bottom' | 'top' | 'left' | 'right'
  ) => {
    const palette = SEAT_COLORS[seatIndex % SEAT_COLORS.length];
    const defaultAngle =
      side === 'bottom'
        ? -Math.PI / 2
        : side === 'top'
          ? Math.PI / 2
          : side === 'left'
            ? 0
            : Math.PI;
    layouts.push({
      seatIndex,
      x,
      y,
      side,
      defaultAngle,
      color: palette.color,
      accent: palette.accent,
      label: palette.label,
    });
  };

  if (capacity === 4) {
    pushSeat(0, 320, 1852, 'bottom');
    pushSeat(1, 760, 1852, 'bottom');
    pushSeat(2, 760, 68, 'top');
    pushSeat(3, 320, 68, 'top');
  } else if (capacity === 6) {
    pushSeat(0, 240, 1852, 'bottom');
    pushSeat(1, 540, 1852, 'bottom');
    pushSeat(2, 840, 1852, 'bottom');
    pushSeat(3, 840, 68, 'top');
    pushSeat(4, 540, 68, 'top');
    pushSeat(5, 240, 68, 'top');
  } else if (capacity === 8) {
    pushSeat(0, 240, 1852, 'bottom');
    pushSeat(1, 540, 1852, 'bottom');
    pushSeat(2, 840, 1852, 'bottom');
    pushSeat(3, 1020, 960, 'right');
    pushSeat(4, 840, 68, 'top');
    pushSeat(5, 540, 68, 'top');
    pushSeat(6, 240, 68, 'top');
    pushSeat(7, 60, 960, 'left');
  } else {
    pushSeat(0, 200, 1852, 'bottom');
    pushSeat(1, 425, 1852, 'bottom');
    pushSeat(2, 655, 1852, 'bottom');
    pushSeat(3, 880, 1852, 'bottom');
    pushSeat(4, 1020, 960, 'right');
    pushSeat(5, 880, 68, 'top');
    pushSeat(6, 655, 68, 'top');
    pushSeat(7, 425, 68, 'top');
    pushSeat(8, 200, 68, 'top');
    pushSeat(9, 60, 960, 'left');
  }

  return layouts;
}

export type FishSpeciesId =
  | 'clownfish'
  | 'damselfish'
  | 'butterfly'
  | 'puffer'
  | 'lionfish'
  | 'angler'
  | 'sea_turtle'
  | 'manta_ray'
  | 'hammerhead'
  | 'bomb_crab'
  | 'treasure_chest'
  | 'lightning_eel'
  | 'golden_toad'
  | 'golden_dragon';

export interface FishSpecies {
  id: FishSpeciesId;
  name: string;
  multiplier: number;
  radius: number;
  speed: number;
  tier: 'common' | 'uncommon' | 'rare' | 'special' | 'boss';
  primaryColor: string;
  secondaryColor: string;
  finColor: string;
  specialFeature?: 'bomb' | 'lightning' | 'chest_bonus' | 'wheel_bonus' | 'overdrive_boss';
  spawnWeight: number;
}

export const FISH_SPECIES: Record<FishSpeciesId, FishSpecies> = {
  clownfish: {
    id: 'clownfish',
    name: 'Golden Clownfish',
    multiplier: 2,
    radius: 26,
    speed: 145,
    tier: 'common',
    primaryColor: '#ff7b29',
    secondaryColor: '#fff7ed',
    finColor: '#fb923c',
    spawnWeight: 22,
  },
  damselfish: {
    id: 'damselfish',
    name: 'Sapphire Damselfish',
    multiplier: 3,
    radius: 28,
    speed: 155,
    tier: 'common',
    primaryColor: '#0ea5e9',
    secondaryColor: '#bae6fd',
    finColor: '#38bdf8',
    spawnWeight: 18,
  },
  butterfly: {
    id: 'butterfly',
    name: 'Imperial Butterflyfish',
    multiplier: 5,
    radius: 33,
    speed: 135,
    tier: 'common',
    primaryColor: '#facc15',
    secondaryColor: '#1e293b',
    finColor: '#fde047',
    spawnWeight: 15,
  },
  puffer: {
    id: 'puffer',
    name: 'Jade Pufferfish',
    multiplier: 8,
    radius: 38,
    speed: 112,
    tier: 'uncommon',
    primaryColor: '#10b981',
    secondaryColor: '#d1fae5',
    finColor: '#34d399',
    spawnWeight: 12,
  },
  lionfish: {
    id: 'lionfish',
    name: 'Crimson Lionfish',
    multiplier: 12,
    radius: 42,
    speed: 120,
    tier: 'uncommon',
    primaryColor: '#e11d48',
    secondaryColor: '#fecdd3',
    finColor: '#fb7185',
    spawnWeight: 10,
  },
  angler: {
    id: 'angler',
    name: 'Abyssal Lanternfish',
    multiplier: 15,
    radius: 45,
    speed: 108,
    tier: 'uncommon',
    primaryColor: '#7c3aed',
    secondaryColor: '#fde047',
    finColor: '#a78bfa',
    spawnWeight: 8,
  },
  sea_turtle: {
    id: 'sea_turtle',
    name: 'Emerald Sea Turtle',
    multiplier: 20,
    radius: 52,
    speed: 92,
    tier: 'rare',
    primaryColor: '#059669',
    secondaryColor: '#fbbf24',
    finColor: '#34d399',
    spawnWeight: 6,
  },
  manta_ray: {
    id: 'manta_ray',
    name: 'Imperial Manta Ray',
    multiplier: 30,
    radius: 62,
    speed: 105,
    tier: 'rare',
    primaryColor: '#2563eb',
    secondaryColor: '#93c5fd',
    finColor: '#60a5fa',
    spawnWeight: 4,
  },
  hammerhead: {
    id: 'hammerhead',
    name: 'Silver Hammerhead',
    multiplier: 40,
    radius: 68,
    speed: 132,
    tier: 'rare',
    primaryColor: '#64748b',
    secondaryColor: '#e2e8f0',
    finColor: '#94a3b8',
    spawnWeight: 3,
  },
  bomb_crab: {
    id: 'bomb_crab',
    name: 'Blazing Bomb Crab',
    multiplier: 35,
    radius: 56,
    speed: 88,
    tier: 'special',
    primaryColor: '#dc2626',
    secondaryColor: '#facc15',
    finColor: '#f97316',
    specialFeature: 'bomb',
    spawnWeight: 2,
  },
  treasure_chest: {
    id: 'treasure_chest',
    name: 'Sunken Treasure Chest',
    multiplier: 45,
    radius: 52,
    speed: 74,
    tier: 'special',
    primaryColor: '#d97706',
    secondaryColor: '#fef08a',
    finColor: '#fbbf24',
    specialFeature: 'chest_bonus',
    spawnWeight: 2,
  },
  lightning_eel: {
    id: 'lightning_eel',
    name: 'Storm Chain Eel',
    multiplier: 50,
    radius: 54,
    speed: 140,
    tier: 'special',
    primaryColor: '#06b6d4',
    secondaryColor: '#fef08a',
    finColor: '#22d3ee',
    specialFeature: 'lightning',
    spawnWeight: 1.8,
  },
  golden_toad: {
    id: 'golden_toad',
    name: 'Golden Fortune Toad',
    multiplier: 60,
    radius: 58,
    speed: 82,
    tier: 'special',
    primaryColor: '#eab308',
    secondaryColor: '#fef9c3',
    finColor: '#f59e0b',
    specialFeature: 'wheel_bonus',
    spawnWeight: 1.5,
  },
  golden_dragon: {
    id: 'golden_dragon',
    name: 'Imperial Golden Dragon',
    multiplier: 250,
    radius: 96,
    speed: 86,
    tier: 'boss',
    primaryColor: '#f59e0b',
    secondaryColor: '#10b981',
    finColor: '#fde047',
    specialFeature: 'overdrive_boss',
    spawnWeight: 0,
  },
};

export interface FishSnapshot {
  id: string;
  speciesId: FishSpeciesId;
  x: number;
  y: number;
  angle: number;
  hitFlashUntil: number;
}

export interface BulletSnapshot {
  id: string;
  seatIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  betLevel: BetLevel;
  color: string;
  isOverdrive: boolean;
}

export interface SeatState {
  seatIndex: number;
  occupied: boolean;
  userId: string | null;
  username: string | null;
  displayName: string | null;
  balanceBirr: number;
  sessionScore: number;
  betLevel: BetLevel;
  angle: number;
  lockedFishId: string | null;
  overdriveUntil: number;
  bonusEnergy: number; // 0 to 100
}

export interface BonusOffer {
  offerId: string;
  userId: string;
  seatIndex: number;
  triggerLabel: string;
  baseStake: number;
  availableChoices: BonusGameType[];
  expiresAt: number;
}

export interface BonusResult {
  offerId: string;
  userId: string;
  seatIndex: number;
  displayName: string;
  gameType: BonusGameType;
  multiplier: number;
  payout: number;
  detailText: string;
}

export interface RoomPublicState {
  theme: RoomTheme;
  seatCapacity: SeatCapacity;
  holdPercentage: number; // 20..100
  effectiveRtp: number; // 0..80
  seats: SeatState[];
  bossBanner: {
    speciesId: FishSpeciesId;
    name: string;
    multiplier: number;
    endsAt: number;
  } | null;
}

export interface KillEvent {
  fishId: string;
  speciesId: FishSpeciesId;
  x: number;
  y: number;
  seatIndex: number;
  displayName: string;
  payout: number;
  multiplier: number;
  chainTargets?: Array<{ x: number; y: number; fishId: string }>;
  effectType?: 'standard' | 'bomb' | 'lightning' | 'boss';
}

export interface TransactionRecord {
  id: string;
  userId: string;
  playerName?: string;
  type: 'deposit' | 'withdraw';
  amountBirr: number;
  balanceDeltaBirr: number;
  method: string;
  accountNumber?: string;
  transactionId?: string;
  screenshotDataUrl?: string;
  destinationPhone?: string;
  status: 'pending' | 'completed' | 'rejected';
  reviewNote?: string;
  createdAt: string;
}

export interface PlayerPublicProfile {
  id: string;
  username: string;
  phoneNumber: string;
  displayName: string;
  balanceBirr: number;
  totalDepositedBirr: number;
  totalWithdrawnBirr: number;
  totalWagered: number;
  totalWon: number;
  createdAt: string;
}

export interface OperatorMetrics {
  holdPercentage: number;
  effectiveRtp: number;
  seatCapacity: SeatCapacity;
  theme: RoomTheme;
  totalWagered: number;
  totalPaidOut: number;
  netHouseProfit: number;
  actualHoldPercentage: number;
  activePlayers: number;
  onlinePlayers?: number;
  totalRegisteredPlayers: number;
  pendingDepositsCount: number;
  pendingWithdrawalsCount: number;
}
