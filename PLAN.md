# AI Surveillance System -- PLAN

Last update: 12 Dec 2026

## Stack

Backend ab Node.js (Express + Mongoose) hai. Python/Django backend hata diya gaya.
Admin panel nahi -- setup_client.js script se client, branch aur camera bante hain.

## Kya bana hua hai

- [x] Backend: Node.js + Express + Mongoose
- [x] Models: 13 Mongoose schemas (same MongoDB collections as before)
- [x] Scoping: branchIdsFor / eventsFor (backend/src/routes/app.js)
- [x] App API: 8 endpoints (/api/*)
- [x] Edge API: 5 endpoints (/v1/edge/*)
- [x] Django pbkdf2_sha256 password compatibility
- [x] Fernet RTSP encryption (Python-compatible)
- [x] Firebase push: backend/src/services/push.js
- [x] R2 signed URLs: backend/src/services/r2.js
- [x] Backend tests: 30/30 pass (Jest + Supertest, surveillance_test DB)
- [x] Docker Compose + Dockerfile (Node 20 Alpine)
- [x] setup_client.js script
- [x] cleanup_clips.js script (30-day)
- [x] Mock sender: mock/mock_sender.py (BASE_URL env var)
- [x] Mobile screens: 4 screens
- [x] Mobile API client: src/api.js
- [x] Mobile push: src/push.js
- [x] Mobile tests: 15/15 pass
- [x] Caddyfile: reverse proxy config (port 3000)
- [x] DEPLOY.md
- [x] docs/AI_DEVELOPER.md
- [x] e2e test script: backend/e2e.ps1
- [x] GitHub Actions: Android debug APK workflow

## Baqi kaam (aap ko khud karna hai)

1. `backend/.env` fill karo: `JWT_SECRET`, `CAMERA_KEY_SECRET`, `FIREBASE_CREDENTIALS_JSON`, `R2_*` (dekho `DEPLOY.md`).
2. Firebase files rakho: `google-services.json` ko `android/app/` mein aur `GoogleService-Info.plist` ko `ios/` mein.
3. Mobile ka `API_BASE_URL` set karo.
4. VPS par deploy karo (`DEPLOY.md` follow karo).
5. `node scripts/setup_client.js` se pehla asli client, branch aur camera banao.
6. AI developer ko `docs/AI_DEVELOPER.md` do.
7. E2E test chalao: `cd backend && .\e2e.ps1`

## Halat

Tamam code mukammal. Deploy ke liye tayyar.
