-- Oriant Calls schema (additive only).
-- Applied to Neon project billowing-band-52206292 / database oriant_calls.
-- This file intentionally creates only Oriant Calls-prefixed objects.

CREATE TABLE IF NOT EXISTS public.oriant_calls_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  email_normalized text GENERATED ALWAYS AS (lower(btrim(email))) STORED,
  password_hash text NOT NULL,
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT oriant_calls_users_email_nonempty CHECK (length(btrim(email)) BETWEEN 3 AND 320),
  CONSTRAINT oriant_calls_users_password_hash_nonempty CHECK (length(password_hash) >= 20)
);
CREATE UNIQUE INDEX IF NOT EXISTS oriant_calls_users_email_normalized_uidx
  ON public.oriant_calls_users (email_normalized);

CREATE TABLE IF NOT EXISTS public.oriant_calls_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.oriant_calls_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  user_agent text,
  ip_hash text,
  CONSTRAINT oriant_calls_sessions_token_hash_length CHECK (length(token_hash) >= 32)
);
CREATE INDEX IF NOT EXISTS oriant_calls_sessions_user_expiry_idx
  ON public.oriant_calls_sessions (user_id, expires_at);

CREATE TABLE IF NOT EXISTS public.oriant_calls_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code text NOT NULL UNIQUE,
  title text NOT NULL DEFAULT 'Новый звонок',
  created_by uuid NOT NULL REFERENCES public.oriant_calls_users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  max_participants smallint NOT NULL DEFAULT 8 CHECK (max_participants BETWEEN 2 AND 32),
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  CONSTRAINT oriant_calls_rooms_invite_code_length CHECK (length(invite_code) BETWEEN 12 AND 64)
);
CREATE INDEX IF NOT EXISTS oriant_calls_rooms_owner_created_idx
  ON public.oriant_calls_rooms (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS oriant_calls_rooms_status_expiry_idx
  ON public.oriant_calls_rooms (status, expires_at);

CREATE TABLE IF NOT EXISTS public.oriant_calls_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.oriant_calls_rooms(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.oriant_calls_users(id) ON DELETE SET NULL,
  display_name text NOT NULL,
  participant_token_hash text NOT NULL UNIQUE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  is_muted boolean NOT NULL DEFAULT false,
  CONSTRAINT oriant_calls_participants_name_length CHECK (length(btrim(display_name)) BETWEEN 1 AND 80),
  CONSTRAINT oriant_calls_participants_token_length CHECK (length(participant_token_hash) >= 32)
);
CREATE INDEX IF NOT EXISTS oriant_calls_participants_room_active_idx
  ON public.oriant_calls_participants (room_id, joined_at) WHERE left_at IS NULL;
CREATE INDEX IF NOT EXISTS oriant_calls_participants_user_idx
  ON public.oriant_calls_participants (user_id, joined_at DESC);
