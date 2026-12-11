# AI Surveillance System — PLAN

Last update: 11 Dec 2026

## Kya bana hua hai ✅

- [x] Backend: Django + MongoDB + DRF setup
- [x] Models: tamam 13 collections
- [x] Scoping: `core/scoping.py`
- [x] Serializers: tamam mukammal
- [x] App API: tamam 7 endpoints
- [x] Edge API: tamam 5 endpoints
- [x] Backend tests: 20/20 pass (`surveillance_test` DB, do baar cleanly run hotay hain)
- [x] Firebase push: `core/push.py`
- [x] Docker Compose + Dockerfile
- [x] 30-day clip cleanup: `cleanup_clips` command
- [x] Mock sender: `mock/mock_sender.py`
- [x] Demo seed: `demo/seed.py` (deterministic UUIDs, idempotent)
- [x] Mobile screens: 4 screens
- [x] Mobile API client: `src/api.js`
- [x] Mobile push: `src/push.js`
- [x] Mobile tests: 15/15 pass
- [x] Production settings: `STATIC_ROOT`, HTTPS headers
- [x] Caddyfile: reverse proxy config
- [x] `setup_client` management command
- [x] GitHub Actions: Android debug APK workflow
- [x] `DEPLOY.md`
- [x] `docs/AI_DEVELOPER.md`
- [x] `clear_events.py` utility

## Baqi kaam (aap ko khud karna hai)

1. `.env` fill karo: `CAMERA_KEY_SECRET`, `FIREBASE_CREDENTIALS_JSON`, `R2_*` (dekho `DEPLOY.md`).
2. Firebase files rakho: `google-services.json` ko `android/app/` mein aur `GoogleService-Info.plist` ko `ios/` mein.
3. Mobile ka `API_BASE_URL` set karo (`src/config.js` ya `.env`).
4. VPS par deploy karo (`DEPLOY.md` follow karo).
5. `setup_client` se pehla asli client, branch aur camera banao.
6. AI developer ko `docs/AI_DEVELOPER.md` do.
7. Root folder se `Antigravity Starter` manually delete karo (sirf `__pycache__`, `.venv`, `.pytest_cache` hain — asal code `_old/` mein hai):

   ```powershell
   Remove-Item 'Antigravity Starter' -Recurse -Force
   ```

## Halat

Tamam code mukammal. Deploy ke liye tayyar.
