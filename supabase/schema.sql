-- ALPHA TREASURE 3D Fish Arcade — Supabase Database Schema
-- Run this script in your Supabase SQL Editor to initialize all tables, indexes, and RLS policies.

-- 1. Players / Users Table
CREATE TABLE IF NOT EXISTS public.players (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  phone_number TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  balance_birr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_deposited_birr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_withdrawn_birr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_wagered NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  total_won NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Index for speedy phone number lookups on login and cashier verification
CREATE INDEX IF NOT EXISTS idx_players_phone ON public.players(phone_number);
CREATE INDEX IF NOT EXISTS idx_players_username ON public.players(username);

-- 2. Transactions Table (Telebirr, CBE Birr, Safaricom M-Pesa deposits and withdrawals)
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  player_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('deposit', 'withdraw')),
  amount_birr NUMERIC(12, 2) NOT NULL,
  balance_delta_birr NUMERIC(12, 2) NOT NULL,
  method TEXT NOT NULL,
  account_number TEXT,
  destination_phone TEXT,
  transaction_id TEXT,
  screenshot_data_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rejected')),
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_transactions_user ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON public.transactions(status);
CREATE INDEX IF NOT EXISTS idx_transactions_txid ON public.transactions(transaction_id);

-- 3. Operators Table (For Operator & Super Admin Staff Management)
CREATE TABLE IF NOT EXISTS public.operators (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_operators_username ON public.operators(username);

-- 4. Room Configuration & Live House Profit Metrics
CREATE TABLE IF NOT EXISTS public.room_config (
  id TEXT PRIMARY KEY DEFAULT 'default_room',
  hold_percentage INTEGER NOT NULL DEFAULT 35 CHECK (hold_percentage >= 20 AND hold_percentage <= 100),
  seat_capacity INTEGER NOT NULL DEFAULT 6 CHECK (seat_capacity IN (4, 6, 8, 10)),
  theme TEXT NOT NULL DEFAULT 'golden_treasure',
  total_wagered NUMERIC(16, 2) NOT NULL DEFAULT 0.00,
  total_paid_out NUMERIC(16, 2) NOT NULL DEFAULT 0.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Insert initial room config row if it doesn't exist
INSERT INTO public.room_config (id, hold_percentage, seat_capacity, theme, total_wagered, total_paid_out)
VALUES ('default_room', 35, 6, 'golden_treasure', 0, 0)
ON CONFLICT (id) DO NOTHING;

-- 5. Trophy Catches & Cloud Leaderboard (20x+ Fish & Golden Dragon Catches)
CREATE TABLE IF NOT EXISTS public.trophies (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  species_id TEXT NOT NULL,
  multiplier NUMERIC(8, 2) NOT NULL,
  payout_birr NUMERIC(12, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_trophies_user ON public.trophies(user_id);
CREATE INDEX IF NOT EXISTS idx_trophies_payout ON public.trophies(payout_birr DESC);
CREATE INDEX IF NOT EXISTS idx_trophies_multiplier ON public.trophies(multiplier DESC);

-- 6. Row Level Security (RLS) Configuration
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trophies ENABLE ROW LEVEL SECURITY;

-- Allow public read of room configuration and trophies leaderboard
CREATE POLICY "Public read room config" ON public.room_config FOR SELECT USING (true);
CREATE POLICY "Public read trophies" ON public.trophies FOR SELECT USING (true);
CREATE POLICY "Public insert trophies" ON public.trophies FOR INSERT WITH CHECK (true);

-- Allow service role / server-side backend full access to all tables
CREATE POLICY "Service role full access players" ON public.players FOR ALL USING (true);
CREATE POLICY "Service role full access transactions" ON public.transactions FOR ALL USING (true);
CREATE POLICY "Service role full access operators" ON public.operators FOR ALL USING (true);
CREATE POLICY "Service role full access room_config" ON public.room_config FOR ALL USING (true);
CREATE POLICY "Service role full access trophies" ON public.trophies FOR ALL USING (true);
