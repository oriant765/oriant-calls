-- Additional tables for auth throttling and audit metadata. Safe additive migration.
CREATE TABLE IF NOT EXISTS public.oriant_calls_auth_attempts (
  identifier_hash text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz
);
CREATE INDEX IF NOT EXISTS oriant_calls_auth_attempts_blocked_idx
  ON public.oriant_calls_auth_attempts (blocked_until) WHERE blocked_until IS NOT NULL;
