# Deployment Guide

## 1. Set up the VPS

Rent a small VPS from Oracle Cloud Free or DigitalOcean, and connect to it using SSH. Install Docker and the Docker Compose plugin on the VPS.

## 2. Get the project ready

Clone this repository onto the VPS and open its folder. Run `cp backend/.env.example backend/.env`, then edit `backend/.env`: set `DJANGO_DEBUG=False` and add your domain to `DJANGO_ALLOWED_HOSTS`.

## 3. Generate the camera key

Run `python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'` and put the result in `CAMERA_KEY_SECRET` in `backend/.env`. Keep this key safe; you may need to install Python's `cryptography` package first.

## 4. Generate the Django key

Run `python -c 'import secrets; print(secrets.token_urlsafe(50))'` and put the result in `DJANGO_SECRET_KEY` in `backend/.env`. Keep this key private.

## 5. Set up Cloudflare R2

In Cloudflare R2, create a bucket and an API token with access to that bucket. Fill in `R2_ENDPOINT`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, and `R2_BUCKET` in `backend/.env`.

## 6. Set up Firebase

Create a Firebase project, enable Cloud Messaging, and download a service account JSON file from Project Settings → Service Accounts. Place the file safely on the VPS, add a read-only volume for it under the `backend` service in `docker-compose.yml`, and set `FIREBASE_CREDENTIALS_JSON` in `backend/.env` to its path inside the container.

## 7. Start the services

From the project root, run `docker compose up -d`. Docker will build and start the services in the background.

## 8. Prepare the database

Run `docker compose exec backend python manage.py migrate` from the project root. This prepares the database for the app.

## 9. Collect static files

Run `docker compose exec backend python manage.py collectstatic --noinput`. Copy the collected files from the backend container to the project’s `backend/staticfiles` folder so Caddy can serve them: `docker compose cp backend:/app/staticfiles/. backend/staticfiles/`.

## 10. Set up Caddy

Point your domain to the VPS and allow ports 80 and 443, then install Caddy. Copy the project’s `Caddyfile` to `/etc/caddy/Caddyfile`, replace `yourdomain.com` with your domain, set the static file path to the full path of `backend/staticfiles`, and start or restart Caddy.

## 11. Create your first client

Run the example below with your real client, branch, camera, and RTSP details. Save the device key printed by the command somewhere safe; it will not be shown again.

```sh
docker compose exec backend python manage.py setup_client --client-name "My Client" --branch-name "Main Branch" --branch-address "Lahore" --branch-tz "Asia/Karachi" --camera-key "camera-1" --camera-name "Front Camera" --rtsp-url "rtsp://username:password@camera-address/stream"
```

## 12. Test the app

Open `https://yourdomain.com/api/events` in your browser, using your own domain. A `401` response means the app is reachable and is asking for authentication.

---

## JavaScript Backend (backend-js)

The Node.js/Express backend is an alternative to the Python backend. It connects to the same MongoDB, uses the same API contracts, and supports the same mobile app and AI service without changes.

### Setup

```sh
cp backend-js/.env.example backend-js/.env
# Fill in MONGODB_URI, JWT_SECRET, CAMERA_KEY_SECRET, R2_*, FIREBASE_CREDENTIALS_JSON
```

Generate a JWT secret:
```sh
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The same `CAMERA_KEY_SECRET` Fernet key from the Python backend works here too (compatible encryption).

### Start

```sh
docker compose up -d backend-js
```

The service listens on port 3000. Update your Caddyfile to reverse proxy to `localhost:3000` instead of `localhost:8000` if switching to the JS backend.

### Create first client

```sh
docker compose exec backend-js node scripts/setup_client.js \
  --client-name "My Client" --branch-name "Main Branch" \
  --branch-address "Lahore" --branch-tz "Asia/Karachi" \
  --camera-key "camera-1" --camera-name "Front Camera" \
  --rtsp-url "rtsp://user:pass@camera/stream"
```

### Run tests

```sh
cd backend-js && npm test
```

### Cleanup clips (cron, daily)

```sh
docker compose exec backend-js node scripts/cleanup_clips.js
```
