# call-orchestrator

Production-ready NestJS backend that orchestrates referral call sessions for a Lovable/Next.js UI using Supabase Auth/DB/Realtime.

## Features

- Supabase JWT verification via JWKS (`Authorization: Bearer <token>`)
- Tenant isolation using `organization_id` from `profiles`
- Call/session persistence in `call_sessions`
- Realtime transcript persistence in `transcript_lines`
- Deterministic scripted state machine with Bulgarian intent classification
- Objection handling and risk escalation (`RISK_HIGH_UNKNOWN`)
- Mock call simulation (MVP, no Twilio/ElevenLabs needed)
- Future provider stubs for telephony and voice AI

## API

- `GET /health`
- `POST /v1/calls/start?simulate=true|false` body `{ "leadId": "uuid" }`
- `POST /v1/calls/:id/takeover`
- `POST /v1/calls/:id/end`
- `POST /v1/calls/:id/book-meeting` body:
  - `{ "meetingStart": "ISO", "meetingEnd": "ISO", "meetingLocation": "string" }`
- `POST /v1/calls/:id/user-message` body `{ "text": "..." }`

All `/v1/calls/*` routes require a valid Supabase JWT.

## Environment

Use `.env.example`:

```env
PORT=8080
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_JWT_AUDIENCE=authenticated
SUPABASE_JWT_ISSUER=
ORCHESTRATOR_PUBLIC_URL=
SIMULATE_CALLS=true
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
ELEVENLABS_API_KEY=
```

## Local Run

1. Install deps:
   - `npm install`
2. Configure env:
   - copy `.env.example` to `.env`
3. Start service:
   - `npm run start`

Service binds to `PORT` (default `8080`) and host `0.0.0.0`.

## Build + Production

- Build: `npm run build`
- Run: `npm run start:prod`

## Railway Deployment

1. Create a Railway project and connect repository.
2. Set all required env vars from `.env.example`.
3. Railway start command:
   - `npm run start:prod`
4. Railway build command:
   - `npm run build`

Optional Docker deploy is supported via `Dockerfile`.

## Notes

- Script variants are in `src/script/bg_referral_script.json`.
- Simulation can be globally controlled by `SIMULATE_CALLS` or per call with `?simulate=true|false`.
- Twilio and ElevenLabs integrations are intentionally stubbed in `src/providers`.