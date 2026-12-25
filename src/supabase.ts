import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawSupabaseUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || '').trim();
const rawSupabaseAnonKey = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || ''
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

export const isClientSupabaseConfigured = Boolean(
  isValidSupabaseUrl(rawSupabaseUrl) && rawSupabaseAnonKey.length > 0
);

function initSupabaseBrowserClient(): SupabaseClient | null {
  if (!isClientSupabaseConfigured) return null;
  try {
    return createClient(rawSupabaseUrl, rawSupabaseAnonKey);
  } catch (err) {
    console.warn('[Supabase] Failed to initialize browser client:', err);
    return null;
  }
}

export const supabaseClient: SupabaseClient | null = initSupabaseBrowserClient();

export interface SupabaseTrophyRecord {
  id: string;
  user_id: string;
  player_name: string;
  species_id: string;
  multiplier: number;
  payout_birr: number;
  created_at: string;
}

/**
 * Fetches the global top catches leaderboard from Supabase public.trophies
 */
export async function fetchSupabaseLeaderboard(limit = 20): Promise<SupabaseTrophyRecord[]> {
  if (!supabaseClient) return [];
  try {
    const { data, error } = await supabaseClient
      .from('trophies')
      .select('*')
      .order('payout_birr', { ascending: false })
      .limit(limit);

    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as SupabaseTrophyRecord[];
  } catch {
    return [];
  }
}
