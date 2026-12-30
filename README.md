# Oriant Calls

Voice rooms with shareable invite links.

## Stack
- Next.js App Router for the web application and API
- Neon PostgreSQL for application data
- Custom email/password authentication (bcrypt + opaque HttpOnly sessions)
- WebRTC peer-to-peer audio with a separate WebSocket signaling service
- Supabase Edge Function for auxiliary health checks

## Local setup
1. Install Node.js 20+.
2. Copy `.env.example` to `.env.local`.
3. Set `DATABASE_URL` to the pooled connection string for the **Oriant Calls** Neon database.
4. Set `SIGNALING_SECRET` to a random secret of at least 32 characters.
5. Set `NEXT_PUBLIC_SIGNALING_URL` to the deployed signaling WebSocket URL (wss://...).
6. Run `npm install`.
7. Apply `database/schema.sql` and `database/migrations/002_auth_attempts.sql` to Neon.
8. Run `npm run dev`.

## Signaling service
Deploy the `signaling/` directory as its own Railway service. Configure:
- `SIGNALING_SECRET`: same secret as the Next.js app
- `ALLOWED_ORIGINS`: exact HTTPS origin(s) of the web app, comma-separated
- `PORT`: provided by Railway

The current audio implementation uses WebRTC mesh with public STUN servers. For robust connectivity across restrictive NAT/firewalls, configure a TURN server. For larger rooms, replace mesh with an SFU such as LiveKit.

## Security
- Passwords are bcrypt-hashed; raw passwords are never stored.
- Session cookies are HttpOnly, SameSite=Lax and Secure in production.
- Session and participant tokens are random; only their SHA-256 hashes are stored.
- SQL statements use parameterized queries.
- Email confirmation and OTP are intentionally not part of this app.
- Apply edge-level abuse protection and configure TURN credentials before a public launch.
