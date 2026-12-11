# Deployment Guide

## 1. Set up the VPS

Rent a small VPS from Oracle Cloud Free or DigitalOcean, and connect to it using SSH. Install Docker and the Docker Compose plugin on the VPS.

## 2. Get the project ready

Clone this repository onto the VPS and open its folder. Run `cp backend/.env.example backend/.env`, then edit `backend/.env`.

## 3. Generate the camera key

Generate a Fernet key and put the result in `CAMERA_KEY_SECRET` in `backend/.env`:

```sh
node -e "const c=require('crypto'); console.log(c.randomBytes(32).toString('base64'))"
```

Or use Python if available: `python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'`

## 4. Generate the JWT secret

```sh
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Put the result in `JWT_SECRET` in `backend/.env`.

## 5. Set up Cloudflare R2

In Cloudflare R2, create a bucket and an API token with access to that bucket. Fill in `R2_ENDPOINT`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, and `R2_BUCKET` in `backend/.env`.

## 6. Set up Firebase

Create a Firebase project, enable Cloud Messaging, and download a service account JSON file from Project Settings -> Service Accounts. Set `FIREBASE_CREDENTIALS_JSON` in `backend/.env` to the JSON content (as a single-line string).

## 7. Start the services

```sh
docker compose up -d
```

Docker will build and start mongo and backend.

## 8. Set up Caddy

Point your domain to the VPS and allow ports 80 and 443, then install Caddy. Update the `Caddyfile` to reverse proxy to `localhost:3000`, and start Caddy.

## 9. Create your first client

```sh
docker compose exec backend node scripts/setup_client.js \
  --client-name "My Client" \
  --branch-name "Main Branch" \
  --branch-address "Lahore" \
  --branch-tz "Asia/Karachi" \
  --camera-key "camera-1" \
  --camera-name "Front Camera" \
  --rtsp-url "rtsp://username:password@camera-address/stream"
```

Save the device key printed by the command -- it will not be shown again.

## 10. Test the app

Open `https://yourdomain.com/api/events` in your browser. A `401` response means the app is reachable and asking for authentication.

## 11. Cleanup clips (cron, daily)

```sh
docker compose exec backend node scripts/cleanup_clips.js
```

## 12. Run tests

```sh
cd backend && npm test
```
