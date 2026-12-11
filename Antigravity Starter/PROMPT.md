# Prompt for the coding agent (copy everything below into Antigravity)

You are building the backend foundation of an "AI Surveillance System" MVP. Work inside this project folder. Read these files first and follow them: `CLAUDE.md`, `docs/AI_API.md`, `docs/MONGODB_GUIDE.pdf`, `docs/DATABASE.pdf`. `backend/core/models.py` is already written and tested for Django 5.2 + django-mongodb-backend 5.2.x: use it as it is. Do not rename collections, models or fields.

## Goal

A Django project that uses MongoDB (Atlas) through the official `django-mongodb-backend`, with 13 collections created by migrations, a working Django admin, branch-scoping with tests, and the AI API for events.

## Security rules (strict)

1. `backend/.env` holds real secrets. Never print its contents, never copy secrets into code, logs, the terminal output you show me, commit messages or any other file. Never commit `.env`; check that `.gitignore` already ignores it.
2. Read settings from the environment with `django-environ`: `MONGODB_URI`, `MONGODB_DB`, `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`.
3. Do not run `git push`, do not create cloud resources, do not open network ports, do not install system-wide software. Work inside a virtual environment in `backend/.venv`.
4. If `MONGODB_URI` in `.env` still contains `USERNAME` or `YOUR-CLUSTER-HOST`, stop and tell me to fill it in. Do not guess it.
5. If something fails, do not switch to another database and do not change the models to make an error go away. Stop and report the exact error text.

## Phase 1: project, database, admin (do this first, then stop and report)

1. Check the Python version (3.11 or newer). Create `backend/.venv` and activate it.
2. Install pinned versions that match each other: Django 5.2.x and `django-mongodb-backend` 5.2.x (run `pip index versions django-mongodb-backend` to see the matching version), plus `djangorestframework`, `djangorestframework-simplejwt`, `django-environ`, `django-htmx`, `celery`, `redis`, `boto3`, `firebase-admin`, `pytest`, `pytest-django`. Write them to `backend/requirements.txt`.
3. Create the Django project in `backend/` as `config` using MongoDB's project template for Django 5.2:
   `django-admin startproject config . --template https://github.com/mongodb-labs/django-mongodb-project/archive/refs/heads/5.2.x.zip`
   If the download fails, read https://www.mongodb.com/docs/languages/python/django-mongodb/current/get-started/ and rebuild what the template provides (the `Mongo*Config` app classes in `config/apps.py`, the `mongo_migrations/` folder, `DEFAULT_AUTO_FIELD = "django_mongodb_backend.fields.ObjectIdAutoField"` and `MIGRATION_MODULES`).
4. Create the app `core` (`python manage.py startapp core`) and keep the provided `core/models.py`.
5. Edit `config/settings.py`:
   - read `.env` with django-environ;
   - `DATABASES["default"] = {"ENGINE": "django_mongodb_backend", "HOST": env("MONGODB_URI"), "NAME": env("MONGODB_DB", default="surveillance")}`;
   - `INSTALLED_APPS`: `core`, the three `config.apps.Mongo*Config` apps (admin, auth, contenttypes), sessions, messages, staticfiles, `rest_framework`, `django_htmx`;
   - `AUTH_USER_MODEL = "core.User"` (before the first migrate), `USE_TZ = True`, `ALLOWED_HOSTS` and `DEBUG` from the environment;
   - `REST_FRAMEWORK` default authentication: simplejwt `JWTAuthentication`.
6. Register all 13 models in `core/admin.py`. Make `Event`, `Clip`, `Feedback`, `CameraStatusHistory` and `AuditLog` read only. For `Camera`, hide the raw `rtsp_url_encrypted` value in list views.
7. Run `python manage.py check`, then `python manage.py makemigrations core`, then `python manage.py migrate`. Then `python manage.py createsuperuser` is for me to run: do not create passwords yourself.
8. Verify with a small script (not committed) that the database `surveillance` now has these 13 collections: clients, branches, users, user_branches, cameras, zones, camera_status_history, device_keys, events, clips, feedback, push_tokens, audit_log, and that `events` has a unique index on `event_id`, and `cameras` has a unique index on (branch, camera_key). Do not print the connection string.

Stop here and report: what you installed (with versions), what you changed in settings, the result of check and migrate, and the collections and indexes you found. Wait for my "continue".

## Phase 2: scoping and tests (after I say "continue")

1. Create `core/scoping.py` with `branch_ids_for(user)` and `events_for(user)` exactly as described in `docs/MONGODB_GUIDE.pdf` section 6.3.
2. Write pytest tests (use a separate test database name, never the real data) for: a manager cannot read another branch's events (list and by id, 404); an owner sees only the client's branches; a user of client X never sees client Y; wrong event type or confidence outside 0 to 1 fails `full_clean()`; a user without a client who is not a super admin fails `full_clean()`; unique rules for camera_key per branch and zone name per camera.
3. Run the tests and report the result.

## Phase 3: AI API and mock sender (after I say "continue")

1. Implement under `/v1/edge` (DRF): `GET config`, `POST heartbeat`, `POST uploads`, `POST events`, `GET feedback`, exactly as in `docs/AI_API.md`. Authenticate with `Authorization: Bearer <device key>` by comparing the SHA-256 hash with `DeviceKey.key_hash` (active keys only). A key can act only on its own branch.
2. `POST events`: validate with a DRF serializer; save with `get_or_create` on `event_id` and `get_or_create` for the clip; return 201 when created and 200 when the same `event_id` came again. Unknown `camera_id` for the key's branch gives 400.
3. `POST uploads`: for now return a clearly marked fake signed URL when `R2_ENDPOINT` is empty; use boto3 presigned URLs when it is set.
4. Write `mock/mock_sender.py` that posts random events (types after_hours_motion, crowding, running) in the real format using a device key from an environment variable.
5. Tests: same `event_id` twice gives one event and one clip; a wrong key gives 401; a key for branch A cannot post for a camera of branch B.
6. Report what works and what you did not finish.

## Output style

Keep answers short. After each phase give: what you did, files changed, commands run with results, and anything you need from me. Do not start the next phase without my "continue".
