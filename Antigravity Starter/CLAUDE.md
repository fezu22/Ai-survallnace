# AI Surveillance System (MVP, 4 weeks)

Turns CCTV cameras into a business monitor. The shop's DVR or IP cameras send low-resolution sub-streams to the cloud. An AI service (built by the AI developer, in its own repository) finds events and posts them with a clip to our backend. Owners and managers see alerts in a web app and a mobile app. Nothing is installed in the shop.

Start 10 Dec 2026, delivery 7 Jan 2027. Read `docs/SPEC.md`, `docs/AI_API.md` and `docs/DATABASE.md` before working on a part.

## Stack (free first, paid later)

- Backend: Django + Django REST Framework, Celery + Redis
- Database: MongoDB through the official `django-mongodb-backend` (Atlas Free to start; Docker on the laptop). Django version and backend version must match (for example Django 5.2 with django-mongodb-backend 5.2.x)
- Web: Django templates + HTMX + Tailwind (standalone CLI)
- Mobile: React Native CLI (bare, NOT Expo) + TypeScript, Android first
- Files: S3-compatible storage (Cloudflare R2), private bucket, signed links that expire in 15 minutes
- Login: Django users, JWT for the app API (simplejwt)
- Push: Firebase Cloud Messaging
- Server: Oracle Cloud Always Free VM (or any small VPS), Docker Compose, Caddy for HTTPS
- Not in the MVP: WhatsApp, voice call, daily AI summary, live view, assistant role

## Folder structure

```
/backend    Django project (config/, core/), tests
/mobile     React Native CLI app
/mock       mock_sender.py: posts fake events in the real format
/docs       SPEC.md, AI_API.md, DATABASE.md
CLAUDE.md
```

## Roles (MVP)

`super_admin`, `owner`, `manager`. Only the super admin (Django admin) sets rules, clients, branches and cameras. An owner sees all of the client's branches or chosen ones and can only read rules. A manager sees exactly one branch.

## Rules that must never be broken

1. Every query on branch data goes through `events_for(user)` / `branch_ids_for(user)` in `core/scoping.py`. Never call `Event.objects.get(...)` directly in a view. Return 404, not 403, for something the user may not see.
2. Permissions are checked on the server on every request. Hiding a screen in the app is not security.
3. Owners and managers never write rules.
4. No face recognition and no identity data anywhere. Event `meta` is behaviour only.
5. Never put secrets, RTSP addresses, device keys or the MongoDB URI in code or git. Use `.env` (in `.gitignore`) and the server's environment. Camera addresses are encrypted in the database and never logged.
6. Events from the AI service are idempotent: the same `event_id` sent twice creates one event. Use `get_or_create` on the unique `event_id` and `get_or_create` for the clip.
7. MongoDB does not check choices, ranges or foreign keys. Validate with model `choices`, validators and DRF serializers (call `full_clean()` before saving anything that did not come through a serializer). Never write to the collections by hand.
8. Times are stored in UTC (`USE_TZ = True`) and shown in the branch time zone.
9. Clips are private. The database holds storage keys only; the app gets a signed link valid for 15 minutes.
10. The app API finds an event by its `event_id` (UUID), through `events_for(user)`.
11. Write the permission tests before the screens.

## Contracts (change only by agreement with the AI developer)

- AI API under `/v1/edge`, header `Authorization: Bearer <device key>` (stored as a hash): `GET config`, `POST heartbeat`, `POST uploads`, `POST events`, `GET feedback`. Event format and MVP event types (`after_hours_motion`, `crowding`, `running`, `camera_offline`) are in `docs/AI_API.md`.
- Database names and fields are in `docs/DATABASE.md` (13 collections). `core/models.py` is the source of truth; keep DATABASE.md and the AI API in step with it in the same commit.
- App API under `/api`: `auth/login`, `auth/refresh`, `me`, `events`, `events/{event_id}`, `events/{event_id}/false-alarm` (POST and DELETE), `devices`.

## Order of work

1. Laptop setup, repo, docs, MongoDB (Docker or Atlas), Django project from MongoDB's template.
2. Models, roles and scoping with tests, Django admin, camera Test connection.
3. Mock sender, then the AI API on staging by day 10 (19 Dec).
4. App API, web feed and alert detail, false alarm with undo.
5. Mobile app (can start earlier with mock data), Firebase push.
6. Pilot shop setup and acceptance tests. Cut order if behind: feed filters and branch switcher, then undo, then mobile polish.

## Testing

- A manager cannot read another branch's events, clips or cameras (list and by id).
- A device key can post only for its own branch. Same `event_id` twice gives one event and one clip.
- A wrong event type or confidence outside 0 to 1 is rejected.
- Run the mock sender for every MVP event type. Measure event to push (target under 10 seconds).
- Test mobile on one low-end Android, one recent Android and one iPhone.

## Commands

```
docker compose up -d mongo redis
cd backend && source .venv/bin/activate
python manage.py check
python manage.py migrate
python manage.py runserver
pytest
python mock/mock_sender.py 20
cd mobile/SurveillanceApp && npx react-native start    # then: npx react-native run-android
```
