import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawSupabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const rawSupabaseKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

function isValidSupabaseUrl(url: string): boolean {
  if (!url || url.includes('your-project-id')) return false;
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export const isSupabaseConfigured = Boolean(
  isValidSupabaseUrl(rawSupabaseUrl) && rawSupabaseKey.length > 0
);

function initSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    if (rawSupabaseUrl.length > 0 && !rawSupabaseUrl.includes('your-project-id')) {
      console.warn(
        '[Supabase] SUPABASE_URL is missing a valid http(s) URL or API key; continuing with local store.'
      );
    }
    return null;
  }
  try {
    return createClient(rawSupabaseUrl, rawSupabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  } catch (err) {
    console.warn('[Supabase] Failed to initialize client; continuing with local store:', err);
    return null;
  }
}

export const supabase: SupabaseClient | null = initSupabaseClient();

/**
 * Persists or updates player state into Supabase public.players table
 */
export async function syncPlayerToSupabase(player: {
  id: string;
  username: string;
  phoneNumber: string;
  displayName: string;
  passwordHash: string;
  balanceBirr: number;
  totalDepositedBirr: number;
  totalWithdrawnBirr: number;
  totalWagered: number;
  totalWon: number;
  createdAt: string;
}): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('players').upsert({
      id: player.id,
      username: player.username,
      phone_number: player.phoneNumber,
      display_name: player.displayName,
      password_hash: player.passwordHash,
      balance_birr: player.balanceBirr,
      total_deposited_birr: player.totalDepositedBirr,
      total_withdrawn_birr: player.totalWithdrawnBirr,
      total_wagered: player.totalWagered,
      total_won: player.totalWon,
      created_at: player.createdAt,
    });
    if (error) {
      console.warn('[Supabase] Failed to sync player:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Error syncing player:', err);
    return false;
  }
}

/**
 * Inserts or updates a deposit or withdrawal transaction into Supabase
 */
export async function syncTransactionToSupabase(tx: {
  id: string;
  userId: string;
  playerName?: string;
  type: string;
  amountBirr: number;
  balanceDeltaBirr: number;
  method: string;
  accountNumber?: string;
  destinationPhone?: string;
  transactionId?: string;
  screenshotDataUrl?: string;
  status: string;
  reviewNote?: string;
  createdAt: string;
}): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('transactions').upsert({
      id: tx.id,
      user_id: tx.userId,
      player_name: tx.playerName ?? 'Player',
      type: tx.type,
      amount_birr: tx.amountBirr,
      balance_delta_birr: tx.balanceDeltaBirr,
      method: tx.method,
      account_number: tx.accountNumber ?? null,
      destination_phone: tx.destinationPhone ?? null,
      transaction_id: tx.transactionId ?? null,
      screenshot_data_url: tx.screenshotDataUrl ? 'attached' : null,
      status: tx.status,
      review_note: tx.reviewNote ?? null,
      created_at: tx.createdAt,
    });
    if (error) {
      console.warn('[Supabase] Failed to sync transaction:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Error syncing transaction:', err);
    return false;
  }
}

/**
 * Persists room hold percentage and house telemetry into Supabase public.room_config
 */
export async function syncRoomConfigToSupabase(config: {
  holdPercentage: number;
  seatCapacity: number;
  theme: string;
  totalWagered: number;
  totalPaidOut: number;
}): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('room_config').upsert({
      id: 'default_room',
      hold_percentage: config.holdPercentage,
      seat_capacity: config.seatCapacity,
      theme: config.theme,
      total_wagered: config.totalWagered,
      total_paid_out: config.totalPaidOut,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.warn('[Supabase] Failed to sync room config:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Error syncing room config:', err);
    return false;
  }
}

/**
 * Records a 20x+ trophy catch into Supabase public.trophies
 */
export async function recordTrophyToSupabase(trophy: {
  id: string;
  userId: string;
  playerName: string;
  speciesId: string;
  multiplier: number;
  payoutBirr: number;
  createdAt: string;
}): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('trophies').insert({
      id: trophy.id,
      user_id: trophy.userId,
      player_name: trophy.playerName,
      species_id: trophy.speciesId,
      multiplier: trophy.multiplier,
      payout_birr: trophy.payoutBirr,
      created_at: trophy.createdAt,
    });
    if (error) {
      console.warn('[Supabase] Failed to record trophy:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Error recording trophy:', err);
    return false;
  }
}
