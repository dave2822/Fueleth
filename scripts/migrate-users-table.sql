-- FuelETH — Users table migration
-- Run this once in Supabase → SQL Editor

-- 1. Add missing columns
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS first_name        text,
  ADD COLUMN IF NOT EXISTS username          text,
  ADD COLUMN IF NOT EXISTS consent_given_at  timestamptz,
  ADD COLUMN IF NOT EXISTS first_seen_at     timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS report_count      integer     DEFAULT 0;

-- 2. Index for fast consent lookups
CREATE INDEX IF NOT EXISTS idx_users_consent ON users (telegram_id, consent_given_at);

-- 3. Fix RLS — allow the bot's anon key to read and write user rows
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon can upsert users" ON users;
CREATE POLICY "anon can upsert users"
  ON users FOR ALL
  USING (true)
  WITH CHECK (true);
