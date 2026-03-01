You are Cursor. Generate a complete production-ready backend service called `ai-call-orchestrator` using Node.js 20+ and NestJS (TypeScript).

This service MUST integrate with:
- Supabase (as the system of record + tenant auth source)
- Twilio Voice (outbound calls + transfer takeover)
- ElevenLabs Conversational AI (realtime agent + transcripts come from ElevenLabs)

The Orchestrator owns:
- deterministic state machine (script-driven)
- intent classification (rule-based MVP)
- writing call_sessions + transcript_lines into Supabase (so the UI updates via Supabase Realtime)

========================
1) REQUIRED RUNTIME FLOW
========================
- UI calls Orchestrator endpoints with Supabase JWT (Authorization: Bearer <token>)
- Orchestrator verifies JWT, resolves org + user by reading Supabase `profiles`
- Orchestrator creates/updates rows in Supabase tables:
  - call_sessions
  - transcript_lines
- Twilio handles phone call
- ElevenLabs handles voice agent; transcripts are received from ElevenLabs and inserted into transcript_lines
- Takeover is the simplest: Twilio transfer to a human phone number

========================
2) PROJECT STRUCTURE (MUST)
========================
src/
  main.ts
  app.module.ts
  config/
  common/
    errors/
    guards/
  supabase/
    supabase.module.ts
    supabase.service.ts
    supabase.types.ts (table row typings)
  auth/
    auth.module.ts
    supabase-jwt.guard.ts (verifies JWT + loads profile)
    auth.types.ts (RequestUser with userId, orgId, role)
  calls/
    calls.module.ts
    calls.controller.ts
    calls.service.ts
    dto/
  state-machine/
    state-machine.module.ts
    state-machine.service.ts
    intent-classifier.service.ts
    script/bg_referral_script.json
  providers/
    providers.module.ts
    twilio/
      twilio.module.ts
      twilio.service.ts
      twilio.webhook.controller.ts  (TwiML + status callbacks)
      twilio.stream.gateway.ts      (if needed for Media Streams; can be stubbed)
    elevenlabs/
      elevenlabs.module.ts
      elevenlabs.service.ts         (WebSocket client scaffold)
      elevenlabs.types.ts
  realtime/
    realtime.module.ts
    realtime.gateway.ts (Socket.IO optional; UI relies on Supabase Realtime, but keep for debugging)
README.md
.env.example

========================
3) ENV VARS (.env.example)
========================
PORT=4000
NODE_ENV=development

# Supabase
SUPABASE_URL=
SUPABASE_ANON_KEY=            # for JWT verification if needed
SUPABASE_SERVICE_ROLE_KEY=    # server-side writes
SUPABASE_JWT_JWKS_URL=        # or derive from project, used to verify JWT signatures

# Twilio
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
TWILIO_WEBHOOK_BASE_URL=      # public url where Twilio hits this service

# ElevenLabs
ELEVENLABS_API_KEY=
ELEVENLABS_AGENT_ID=

# Dev
ALLOW_DEV_BYPASS_AUTH=false

========================
4) SUPABASE TABLES (ASSUME THEY EXIST)
========================
organizations, profiles, leads, call_sessions, transcript_lines

The Orchestrator MUST write exactly these columns used by UI:
call_sessions:
- status, current_state, objection_type, risk_level, ended_at, result
- meeting_start, meeting_end, meeting_location
- last_intent, last_confidence

transcript_lines:
- organization_id, call_session_id, speaker, text, confidence, created_at

========================
5) AUTH (MUST)
========================
Requests come with Supabase JWT in Authorization header.
Implement SupabaseJwtGuard:
- Verify JWT signature (use JWKS or configured secret approach)
- Extract userId (sub)
- Query Supabase (service role) to fetch profile:
  profiles where user_id = sub -> organization_id, role, full_name
- Attach { userId, orgId, role } to request

Reject if no profile.

========================
6) PUBLIC REST API (MUST MATCH UI)
========================
Base path: /v1/calls

1) POST /v1/calls/start
Body: { leadId: string, humanTransferNumber?: string }
Auth: Supabase JWT
Behavior:
- Verify lead belongs to org (select leads where id=leadId and organization_id=orgId)
- Insert call_sessions row with:
  organization_id=orgId
  lead_id=leadId
  consultant_user_id=userId
  status='ACTIVE'
  current_state='INIT'
  risk_level='OK'
- Return { callSessionId }
- Then asynchronously (within request lifecycle is fine for MVP) start Twilio outbound call and ElevenLabs agent session and immediately transition state to GREETING and write BOT transcript line.

2) POST /v1/calls/:callSessionId/takeover
Body: { destination?: string }
Behavior:
- Load call_session from Supabase, verify org ownership
- Determine destination:
  - use body.destination if provided
  - else use the humanTransferNumber saved somewhere (store it in memory map keyed by callSessionId for MVP, or store in call_sessions.meeting_location? NO. Better: add a server-side map for MVP.)
- Call Twilio transfer (referencing providerCallId stored in call_sessions or internal map)
- Update call_sessions.status='HUMAN_ACTIVE', result='HUMAN_TAKEOVER'
- Insert transcript_lines SYSTEM line "Human takeover initiated"
- Return { ok: true }

3) POST /v1/calls/:callSessionId/end
Behavior:
- End Twilio call (if active)
- Stop ElevenLabs session
- Update call_sessions.status='ENDED', ended_at=now()
- Return { ok: true }

4) POST /v1/calls/:callSessionId/book-meeting
Body: { meetingStart: ISO, meetingEnd: ISO, meetingLocation: string }
Behavior:
- Update call_sessions meeting fields + result='BOOKED'
- Insert transcript_lines SYSTEM line "Meeting booked"
- Return { ok: true }

Also:
- GET /health -> { ok: true }

========================
7) STATE MACHINE (ORCHESTRATOR OWNS IT)
========================
States:
INIT
GREETING
REFERRAL_INTRO
CHECK_REFERRAL_AWARENESS
VALUE_PROPOSITION
ASK_MEETING_OPTIONS
HANDLE_OBJECTION
CONFIRM_MEETING
END

Intent classification: rule-based Bulgarian.
Intents:
AFFIRM, DECLINE, NO_INTEREST, NOT_NOW, CHECK_REFERRER, DONT_KNOW_SCHEDULE, TIME_PROPOSAL, UNKNOWN
Return { intent, confidence, entities(day/time) }

Rules:
- Orchestrator selects next state deterministically.
- On objection intent in ANY state -> HANDLE_OBJECTION with objection_type set.
- After objection handled -> return to ASK_MEETING_OPTIONS.
- In ASK_MEETING_OPTIONS if TIME_PROPOSAL -> CONFIRM_MEETING.
- In CONFIRM_MEETING require AFFIRM to END.
- END triggers call end (Twilio hangup) and updates call_sessions.

Risk:
- 2 consecutive UNKNOWN -> risk_level=HIGH, write and insert SYSTEM line recommending takeover
- loop (same state twice without progress) -> risk HIGH
- objection_type OTHER -> risk HIGH

Script file:
src/state-machine/script/bg_referral_script.json
Store per-state variants (2-4 each) and objection responses. Use Bulgarian referral flow content with punctuation for intonation.

The Orchestrator should not hardcode long paragraphs; break into shorter variants.
Meeting options must ALWAYS be exactly two options.

========================
8) ELEVENLABS INTEGRATION (TRANSCRIPTS FROM ELEVENLABS)
========================
Implement ElevenLabsService as a WebSocket client scaffold:
- startSession(callSessionId)
- stopSession(callSessionId)
- sendInstruction(callSessionId, payload) for the current step
- receive transcript events from ElevenLabs (final user utterances)
- on transcript final:
  - insert transcript_lines speaker=USER, text=...
  - run intent classifier + state machine
  - insert transcript_lines speaker=BOT with next step output (what agent will say)
  - update call_sessions current_state/risk/last_intent/last_confidence

For MVP, you may implement a MOCK ElevenLabs mode that simulates transcript events and bot audio, but the real integration stubs must be present.

========================
9) TWILIO INTEGRATION (MVP SIMPLE)
========================
Implement TwilioService:
- startOutboundCall(toPhone, fromNumber, webhookUrl) -> providerCallId
- endCall(providerCallId)
- transferCall(providerCallId, destinationPhoneOrSip)

Provide Twilio webhook controller stubs:
- POST /twilio/voice (returns TwiML to connect Media Stream if needed)
- POST /twilio/status (call status callback to mark ended)

For MVP you can keep media streaming stubs if not implementing full audio bridge yet, but include clear TODOs for Media Streams bridging.
Primary requirement is: outbound call + transfer + end must be implemented (or mocked).

========================
10) MOCK MODE (MUST WORK WITHOUT TWILIO/ELEVEN)
========================
If env PROVIDER_MODE=mock:
- /v1/calls/start creates call_session and then simulates:
  - BOT transcript lines for GREETING etc.
  - user “final transcripts” can be injected via a dev endpoint:
    POST /v1/calls/:callSessionId/mock-user-says { text }
- This endpoint inserts USER transcript, runs state machine, writes BOT response, updates call_sessions, so the Supabase UI works perfectly.

IMPORTANT: Even in mock mode, all writes must go to Supabase tables so UI realtime works the same.

========================
11) RUNNABILITY
========================
- Provide README with steps
- Provide .env.example
- Provide npm scripts: start, start:dev, test
- Add minimal jest tests for intent classifier and state transitions.

Generate the full codebase now.