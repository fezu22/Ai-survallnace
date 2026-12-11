# AI Surveillance System (MVP, 4 weeks)

Turns CCTV cameras into a business monitor. The shop's DVR or IP cameras send low-resolution sub-streams to the cloud. An AI service (built by the AI developer, in its own repository) finds events and posts them with a clip to our backend. Owners and managers see alerts in a web app and a mobile app. Nothing is installed in the shop.

Start 10 Dec 2026, delivery 7 Jan 2027. Read `docs/SPEC.md`, `docs/AI_API.md` and `docs/DATABASE.md` before working on a part.

## Stack (free first, paid later)

- Backend: Node.js + Express + Mongoose (MongoDB)
- Database: MongoDB (Atlas Free to start; Docker on the laptop). Collections defined in `backend/src/models/index.js`.
- Mobile: React Native CLI (bare, NOT Expo) + TypeScript, Android first
- Files: S3-compatible storage (Cloudflare R2), private bucket, signed links that expire in 15 minutes
- Login: JWT (jsonwebtoken). Django pbkdf2_sha256 passwords are verified for existing users.
- Push: Firebase Cloud Messaging (firebase-admin)
- Server: Oracle Cloud Always Free VM (or any small VPS), Docker Compose, Caddy for HTTPS
- Not in the MVP: WhatsApp, voice call, daily AI summary, live view, assistant role, admin UI

## Folder structure

```
/backend    Node.js/Express app (src/, scripts/, tests/)
/mobile     React Native CLI app
/mock       mock_sender.py: posts fake events in the real format
/docs       SPEC.md, AI_API.md, DATABASE.md
CLAUDE.md
```

## Roles (MVP)

`super_admin`, `owner`, `manager`. The super admin uses `scripts/setup_client.js` to create clients, branches and cameras. An owner sees all of the client's branches or chosen ones and can only read rules. A manager sees exactly one branch. No admin UI -- setup_client script is the only setup tool.

## Rules that must never be broken

1. Every query on branch data goes through scoping in `backend/src/routes/app.js` (branchIdsFor). Never query events directly without scoping. Return 404, not 403, for something the user may not see.
2. Permissions are checked on the server on every request. Hiding a screen in the app is not security.
3. Owners and managers never write rules.
4. No face recognition and no identity data anywhere. Event `meta` is behaviour only.
5. Never put secrets, RTSP addresses, device keys or the MongoDB URI in code or git. Use `.env` (in `.gitignore`) and the server's environment. Camera addresses are encrypted in the database and never logged.
6. Events from the AI service are idempotent: the same `event_id` sent twice creates one event. Use findOneAndUpdate / findOrCreate on the unique `event_id` and for the clip.
7. MongoDB does not enforce choices, ranges or foreign keys. Validate in route handlers with explicit checks before saving.
8. Times are stored in UTC and shown in the branch time zone.
9. Clips are private. The database holds storage keys only; the app gets a signed link valid for 15 minutes.
10. The app API finds an event by its `event_id` (UUID), through scoping.
11. Write the permission tests before the screens.

## Contracts (change only by agreement with the AI developer)

- AI API under `/v1/edge`, header `Authorization: Bearer <device key>` (stored as SHA-256 hash): `GET config`, `POST heartbeat`, `POST uploads`, `POST events`, `GET feedback`. Event format and MVP event types (`after_hours_motion`, `crowding`, `running`, `camera_offline`) are in `docs/AI_API.md`.
- Database names and fields are in `docs/DATABASE.md` (13 collections). `backend/src/models/index.js` is the source of truth.
- App API under `/api`: `auth/login`, `auth/refresh`, `me`, `events`, `events/{event_id}`, `events/{event_id}/false-alarm` (POST and DELETE), `devices`.

## Testing

- A manager cannot read another branch's events, clips or cameras (list and by id).
- A device key can post only for its own branch. Same `event_id` twice gives one event and one clip.
- A wrong event type or confidence outside 0 to 1 is rejected.
- Run the mock sender for every MVP event type. Measure event to push (target under 10 seconds).
- Test mobile on one low-end Android, one recent Android and one iPhone.

## Commands

```
docker compose up -d mongo
cd backend && npm start
cd backend && npm test
BASE_URL=http://127.0.0.1:3000 DEVICE_KEY=<key> python mock/mock_sender.py 20
cd mobile/SurveillanceApp && npx react-native start    # then: npx react-native run-android
```
