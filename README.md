# ai-call-orchestrator

NestJS backend service that orchestrates outbound referral calls with:
- Supabase as system of record and tenant auth source
- Twilio Voice for outbound calls, transfer takeover, and call ending
- ElevenLabs Conversational AI for transcript-driven state transitions

The orchestrator owns deterministic call-state logic and writes directly to
Supabase `call_sessions` and `transcript_lines` so the UI can update through
Supabase Realtime.

## Requirements

- Node.js 20+
- Existing Supabase tables:
  - `organizations`
  - `profiles`
  - `leads`
  - `call_sessions`
  - `transcript_lines`

## Setup

1. Install dependencies:
   - `npm install`
2. Copy environment template:
   - `copy .env.example .env` (Windows)
   - `cp .env.example .env` (macOS/Linux)
3. Fill all required env vars.
4. Start in development:
   - `npm run start:dev`

## Environment Variables

`README` is synced with `.env.example`:

```env
PORT=
NODE_ENV=development

# Supabase
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_JWT_JWKS_URL=
SUPABASE_JWT_ISSUER=
SUPABASE_JWT_AUDIENCE=authenticated
SUPABASE_JWT_SECRET=

# Twilio
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
TWILIO_WEBHOOK_BASE_URL=

# ElevenLabs
ELEVENLABS_API_KEY=
ELEVENLABS_AGENT_ID=

# Runtime
PROVIDER_MODE=mock
ALLOW_DEV_BYPASS_AUTH=false
DEV_BYPASS_USER_ID=
DEV_BYPASS_ORG_ID=
DEV_BYPASS_ROLE=consultant
```

## Scripts

- `npm run build` - compile TypeScript into `dist`
- `npm run start` - run compiled server
- `npm run start:dev` - run server with ts-node
- `npm run test` - run jest tests

## API

- `GET /health`
- `POST /v1/calls/start`
- `POST /v1/calls/:callSessionId/takeover`
- `POST /v1/calls/:callSessionId/end`
- `POST /v1/calls/:callSessionId/book-meeting`
- `POST /v1/calls/:callSessionId/mock-user-says` (only `PROVIDER_MODE=mock`)

All `/v1/calls/*` endpoints require `Authorization: Bearer <supabase_jwt>`.

## Auth flow

`SupabaseJwtGuard`:
- Verifies JWT signature (JWKS URL or derived from Supabase URL, with optional secret mode)
- Extracts `sub` as user id
- Loads `profiles` by `user_id = sub`
- Attaches `request.user = { userId, orgId, role }`

If `ALLOW_DEV_BYPASS_AUTH=true`, missing auth header can be bypassed using
`DEV_BYPASS_USER_ID`, `DEV_BYPASS_ORG_ID`, and `DEV_BYPASS_ROLE`.

## Provider Modes

- `PROVIDER_MODE=mock`
  - No real Twilio/ElevenLabs traffic
  - Writes still go to Supabase
  - Use `POST /v1/calls/:callSessionId/mock-user-says` to inject user utterances
- `PROVIDER_MODE=live`
  - Twilio REST call controls are active
  - ElevenLabs service is scaffolded with integration hooks

## Twilio Webhooks

- `POST /twilio/voice` returns TwiML (MVP stub + TODO for media stream bridge)
- `POST /twilio/status` consumes Twilio status updates and marks session ended

Configure `TWILIO_WEBHOOK_BASE_URL` as a public URL where Twilio can reach this service.

## Notes

- State machine and Bulgarian prompt variants live in:
  - `src/state-machine/state-machine.service.ts`
  - `src/state-machine/script/bg_referral_script.json`
- Intent classifier is rule-based MVP:
  - `src/state-machine/intent-classifier.service.ts`
