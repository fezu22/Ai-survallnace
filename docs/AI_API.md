# AI API contract (backend <-> AI service)

This is the only link between the Django backend and the AI developer's service.
Change it only by agreement with the AI developer, and update this file, DATABASE and models.py in the same change.

Base path `/v1/edge`. Header: `Authorization: Bearer <device key>`. The key belongs to one branch and is stored as a hash. HTTPS only (HTTP is fine on localhost).

| Method and path | Purpose |
| --- | --- |
| GET /v1/edge/config | Enabled cameras (camera_id, rtsp_url), zones and rules for the key's branch. Called every 5 minutes |
| POST /v1/edge/heartbeat | Body: software version, queue size, cameras [{camera_id, status}]. Updates cameras.status and last_seen; writes camera_status_history on a change |
| POST /v1/edge/uploads | Body: camera_id, kind (clip or thumb), content_type. Returns a signed upload URL and the storage key |
| POST /v1/edge/events | Body below. 201 the first time, 200 if the same event_id came again |
| GET /v1/edge/feedback?since= | False alarm labels since a time |

## Event body

```json
{
  "event_id": "b1f0c2a4-0d1e-4c53-9b64-1d2f0f3a7a10",
  "camera_id": "cam_front_door",
  "type": "after_hours_motion",
  "confidence": 0.87,
  "occurred_at": "2026-12-19T15:41:12Z",
  "clip_key": "uploads/branch_12/2026-12-19/b1f0c2a4.mp4",
  "thumb_key": "uploads/branch_12/2026-12-19/b1f0c2a4.jpg",
  "duration_s": 18,
  "meta": { "zone": "entrance", "people": 1 }
}
```

MVP event types: `after_hours_motion`, `crowding`, `running`, `camera_offline`.
Allowed for later: `unusual_movement`, `fight`, `fall`, `robbery`, `suspicious_behaviour`, `forced_entry`, `customer_wait_over`, `queue_over_limit`, `cash_drawer_no_sale`, `fire`, `smoke`, `camera_tamper`.

## Rules for both sides

1. `event_id` is created by the AI service (a UUID). Sending the same id twice must not create a second event.
2. Upload the clip first, then send the event. If the event call fails, retry with the same id.
3. Times are UTC, ISO 8601.
4. The backend decides severity, recipients and channels. The AI service only reports what it saw.
5. Never send faces, names or identity data. Behaviour only.
6. `camera_id` in the API is `cameras.camera_key` in the database.
