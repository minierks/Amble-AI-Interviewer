# CLAUDE.md: project context for Claude Code

AI Interview Platform, a college project. An interviewer creates an interview and shares a join link. The student and interviewer meet in a WebRTC video room with live transcription. When the interview ends, the platform produces AI reports, analytics and PDFs. There are also AI mock interviews for students and a Chrome extension for Google Meet and Zoom.

**Work only inside this folder (`Interview-Platform-main`).** Other folders on the Desktop are unrelated.

## Stack

| Part | Tech |
|---|---|
| client/ | React 18, Vite 6, Tailwind 4 (light theme; `ink-*` palette), react-router 7, socket.io-client |
| server/ | Node and Express 5 (CommonJS), Socket.IO, PostgreSQL (Neon, via `pg`), JWT auth, multer, pdfkit |
| AI | Groq `openai/gpt-oss-120b` (free tier: 8000 tokens per minute, so `groq.service.js` retries 429s up to 3 times, honouring "try again in Ns") |
| Speech | Deepgram Nova-3. Live: linear16 over socket. Prerecorded: the uploaded audio when the interview ends. Language comes from `DEEPGRAM_LANGUAGE` (default `en`; `multi` misdetected English as Telugu or Urdu). |
| extension/ | Chrome MV3 side panel ("Amble"). Captures Meet or Zoom tab audio and calls the same API. |
| database/ | `schema.sql` plus `migration_phase*.sql`. Apply them with `npm run db:setup` in server/. |

## Setting up on a new laptop

1. Install Node 20+, Git and Chrome. Install ngrok if links must be shared outside the LAN.
2. `cd server && npm install`, then `cd ../client && npm install`.
3. Create the env files. They are gitignored and were **not** copied, so the user must supply the secrets. Never commit them or paste them into chat logs or docs.
   - `server/.env` (see `server/.env.example`). Needs: PORT=5000, NODE_ENV, CLIENT_URL (the public ngrok URL when sharing links), DATABASE_URL (Neon), JWT_SECRET, JWT_EXPIRES_IN, DEEPGRAM_API_KEY, DEEPGRAM_LANGUAGE=en, GROQ_API_KEY, GROQ_MODEL=openai/gpt-oss-120b, SMTP_USER=amble.interviews@gmail.com, SMTP_PASS (a Gmail App Password named "Amble Server", not the account password).
   - `client/.env`. Needs: `VITE_API_URL=/api` and `VITE_ICE_SERVERS=` set to a JSON array of STUN and TURN servers (Google STUN plus Metered TURN; the credentials are in the user's Metered dashboard). Without TURN, calls fail between different networks (symmetric NAT or CGNAT).
4. The database already exists on Neon, so only run `npm run db:setup` for a fresh database.
5. Run:
   - `cd server && npm start` (API and sockets on :5000)
   - `cd client && npx vite --port 5173 --strictPort` (Vite proxies `/api` and `/socket.io` to :5000)
   - Sharing links: `ngrok http 5173 --domain=action-sessions-busboy.ngrok-free.dev`. This is the user's free static domain. Run `ngrok config add-authtoken <token>` first. Set `CLIENT_URL` in server/.env to that URL and restart the server.
   - Vite must be restarted after any `client/.env` change.

## Tests

- `cd server && npm test`: unit tests (12).
- `npm run test:e2e`: full API and socket end-to-end suite (76 with AI; it also has a quick mode). It creates its own `e2e-*@example.com` accounts and deletes them afterwards, including uploaded files.
- `cd client && npm run build`: build check.
- Browser video tests used puppeteer-core with the system Chrome and `--use-fake-device-for-media-stream`. The script lived in a temp scratchpad and is not in the repo. Rewrite it if needed: two browsers, the student joins first, then check the remote `<video>` has `videoWidth>0` and `currentTime` advancing. `iceTransportPolicy:"relay"` forces TURN.

## History (see `git log`)

1. **Phase 1**: student accounts with JWT. A student claims an interview through the join link (`POST /interviews/join/:token/claim`).
2. **Phase 2**: profession-based tracks (`server/src/config/professions.js`) and better AI prompts.
3. **Phase 3**: AI mock interviews for students (`practice` routes and services).
4. **Phase 4**: Chrome extension and shareable reports (`share` routes).
5. **Phase 5**: UI polish and security hardening (helmet, rate limits, exact production CORS origin allowlist).
6. **Live-testing fixes**:
   - **One-way video**, fixed in `client/src/hooks/useWebRTC.js`:
     - The interviewer is always the offerer and owns the transceivers (`addTransceiver(kind,{direction:"sendrecv"})`).
     - The candidate creates no transceivers. On an offer it attaches its tracks to the offered transceivers (`replaceTrack` plus sendrecv), then answers.
     - The candidate sends `webrtc-request-offer` every 2 s until it has a remote description. The interviewer throttles repeat requests (4 s) and rebuilds the peer (`peerEpoch`) if asked again after connecting, or when the other side leaves.
     - Each side emits `webrtc-status`, and the server logs it (`📹 role "name" video: connected / route:relay|direct`).
   - **Room close on end**: `endInterview` emits `interview-ended`, then `roomService.closeRoom()` and `socketsLeave`. Clicking Leave during a live interview opens a modal: "Leave without ending" or "End & get report".
   - **Camera off/on blank self-view**: fixed in `useLocalMedia.js` by re-attaching the stream whenever the `<video>` remounts.
   - **Report pages unreadable**: they were white text on a white background (dark-theme classes on a light theme). CandidateReport, InterviewerReport, InterviewAnalytics and Transcript now use the `ink-*` light palette.
   - **PDF overlapping lines**: the cards now measure their text (`measure()` helper) and grow to fit. `server/src/services/pdf/pdfText.js` cleans characters Helvetica can't draw and replaces non-Latin script with "[non-English speech]".
   - **Speaking time 0%**: live transcript chunks now store real start and end times (seconds).
   - Duplicate audio-record insert at the end of an interview (23505) is tolerated.
7. **TURN relay (Metered)** was added through `VITE_ICE_SERVERS`. It was verified across different networks (route:relay) and in a full live rehearsal: join, rejoin, start, a student drop-out mid-interview, end, both reports, analytics and PDF all OK.

8. **Email checks, verification and invites** (Phase 10, `database/migration_phase10.sql`):
   - **Zod** validates request bodies. See `server/src/validation/schemas.js` and `middleware/validate.js`, which return 400 `{ message, errors: { field } }`. The client mirrors the format rules in `client/src/lib/validation.js`.
   - **Domain check**: `utils/emailDomain.js` looks up MX records (3 s timeout; on DNS failure the address is allowed), blocks disposable inboxes, and suggests fixes for typos of popular providers ("Did you mean x@gmail.com?").
   - **Verify on sign-up**:
     - New accounts get `email_verified=false` and a 6-digit code: hashed, 10-minute expiry, 5 tries, 60 s resend cooldown (`services/auth/verification.service.js`).
     - The JWT carries `verified`. `protect` returns 403 `EMAIL_NOT_VERIFIED` (sockets too), except `/auth/me`, `/auth/verify-email` and `/auth/resend-code`.
     - The client page is `/verify-email`. Accounts from before Phase 10 count as verified.
     - A new sign-up may take over an email whose account was never verified.
   - **Invites**: creating a web interview emails the join link from `amble.interviews@gmail.com` as "<Interviewer> via Amble", with Reply-To set to the interviewer (`services/email/mailer.js` and `templates.js`).
     - Status is stored in `interviews.invite_status`, `invite_sent_at` and `invite_error`.
     - `POST /interviews/:id/invite` resends (60 s cooldown).
     - Changing the candidate email or making a new link emails the new invite. Changing the email also unlinks any student who claimed it.
   - **Only the invited email can claim** a join link. The match is case-insensitive, and a student who already claimed it keeps access. The public join preview shows a masked `invited_email`.
   - **Tests**: reserved `@example.com` addresses are never mailed, and outside production the register response includes `verification.devCode` (the e2e suite uses it).

## Gotchas

- **Don't edit client code during someone's live test call.** Vite hot-reloads both people's pages. Since the fixes below this no longer breaks the call, but it still interrupts it.
- **One connection per person in a room.** On join-room, the server closes the same user's older sockets (`session-replaced`), so a refreshed phone doesn't appear 2-3 times.
- **A page refresh while live keeps the transcript.** The new socket takes over the speaker's open Deepgram stream (`owner` in liveTranscription.service). The recorder discards (does not upload) a half recording when the page unloads.
- **Camera killed by the phone (app switch or lock).** `useLocalMedia` re-acquires the track (`restartTrack`). `media-state` socket events tell the other side "Camera off".
- **TIMESTAMP columns are UTC.** `config/db.js` sets a pg type parser for OID 1114. Without it, times read 5h30 off in India, e.g. the live timer started at 05:30:00.

- Old interviews created before the fixes still show 0% speaking time or non-English transcript text. New interviews are fine.
- Groq free-tier rate limits slow report generation. They retry automatically, so wait about 1 minute after the end.
- ngrok free shows a browser warning page. The extension sends `ngrok-skip-browser-warning: 1`.
- Do not store ngrok authtokens in the repository. Configure them with the ngrok CLI and rotate any credentials that were exposed.
- WebRTC needs HTTPS (or localhost) for camera access, which is why ngrok is used for sharing.

## Pending or next

- **Deployment phase**: deployment configuration and production environment templates are prepared. The user still needs to choose/attach hosting, set real domains and secrets in provider dashboards, run migrations, and complete production smoke tests. Suggested services are Vercel for the client, Render or Railway for the WebSocket server, and Neon for PostgreSQL.
- Before the demo: keep the laptop awake, use Chrome, and keep a backup recording.
- Suggested to the user: rotate the ngrok authtoken and Metered credential, since they were shared in chat.
