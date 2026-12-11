-- AI Surveillance System: database structure (PostgreSQL 14 or newer)
-- MVP version. Shared reference for the backend developer and the AI developer.
--
-- Who touches what:
--   * ONLY the Django backend connects to this database.
--   * The AI service never connects to it. It uses the AI API (/v1/edge/...).
--     The comments "API:" below show which API field matches which column.
--   * Times are stored in UTC (timestamptz). Convert to branches.timezone when showing.
--   * Django: create these as models with the same names (set db_table), or run this file
--     on an empty database and use unmanaged models. Do not do both.

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- ---------------------------------------------------------------------------
-- 1. Clients, branches, users
-- ---------------------------------------------------------------------------

CREATE TABLE clients (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text        NOT NULL,
    is_active   boolean     NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE branches (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id           uuid        NOT NULL REFERENCES clients(id),
    name                text        NOT NULL,
    address             text,
    timezone            text        NOT NULL DEFAULT 'Asia/Karachi',
    -- Rules the AI service reads through GET /v1/edge/config. Only the super admin edits them.
    after_hours_start   time        NOT NULL DEFAULT '21:00',   -- shop closes
    after_hours_end     time        NOT NULL DEFAULT '08:00',   -- shop opens
    crowd_limit         integer     NOT NULL DEFAULT 5  CHECK (crowd_limit > 0),
    running_enabled     boolean     NOT NULL DEFAULT true,
    is_active           boolean     NOT NULL DEFAULT true,
    created_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (client_id, name)
);

CREATE TABLE users (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id       uuid REFERENCES clients(id),          -- NULL for super_admin only
    email           text        NOT NULL UNIQUE,
    name            text        NOT NULL,
    password_hash   text        NOT NULL,                 -- Django hashes it; never store plain text
    role            text        NOT NULL CHECK (role IN ('super_admin', 'owner', 'manager')),
    is_active       boolean     NOT NULL DEFAULT true,
    last_login      timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CHECK ((role = 'super_admin') = (client_id IS NULL))
);

-- Which branches a user may see. The backend filters EVERY query through this table.
--   owner: all of the client's branches, or the ones chosen here
--   manager: exactly one branch (enforced by the backend)
CREATE TABLE user_branches (
    user_id     uuid NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
    branch_id   uuid NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, branch_id)
);

-- ---------------------------------------------------------------------------
-- 2. Cameras and zones (the AI service reads these through GET /v1/edge/config)
-- ---------------------------------------------------------------------------

CREATE TABLE cameras (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id           uuid        NOT NULL REFERENCES branches(id),
    camera_key          text        NOT NULL,   -- API: camera_id. Short stable name, e.g. cam_front_door
    name                text        NOT NULL,   -- shown to people, e.g. "Front door"
    rtsp_url_encrypted  text        NOT NULL,   -- sub-stream address with password; ENCRYPTED, never logged
    enabled             boolean     NOT NULL DEFAULT true,
    status              text        NOT NULL DEFAULT 'unknown'
                                    CHECK (status IN ('online', 'offline', 'unknown')),
    last_seen           timestamptz,            -- API: updated by POST /v1/edge/heartbeat
    created_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (branch_id, camera_key)
);

CREATE TABLE zones (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    camera_id   uuid  NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
    name        text  NOT NULL,
    type        text  NOT NULL CHECK (type IN ('after_hours', 'crowd', 'restricted')),
    polygon     jsonb NOT NULL,   -- list of [x, y] points, each 0 to 1 of the frame width and height
    UNIQUE (camera_id, name)
);

-- Camera online/offline history (written when the heartbeat shows a change)
CREATE TABLE camera_status_history (
    id          bigserial PRIMARY KEY,
    camera_id   uuid        NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
    status      text        NOT NULL CHECK (status IN ('online', 'offline')),
    at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_camera_status_history ON camera_status_history (camera_id, at DESC);

-- ---------------------------------------------------------------------------
-- 3. The AI service's access key (one per shop or per AI service)
-- ---------------------------------------------------------------------------

CREATE TABLE device_keys (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id     uuid        NOT NULL REFERENCES branches(id),
    name          text        NOT NULL,
    key_hash      text        NOT NULL UNIQUE,   -- hash of the key; the key itself is shown once
    is_active     boolean     NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_used_at  timestamptz
);

-- ---------------------------------------------------------------------------
-- 4. Events, clips, feedback
-- ---------------------------------------------------------------------------

CREATE TABLE events (
    id           uuid PRIMARY KEY,               -- API: event_id. Created by the AI service.
                                                 -- The primary key makes a repeated event_id harmless.
    branch_id    uuid          NOT NULL REFERENCES branches(id),
    camera_id    uuid          NOT NULL REFERENCES cameras(id),   -- API: camera_id is cameras.camera_key
    type         text          NOT NULL CHECK (type IN (
                    -- MVP
                    'after_hours_motion', 'crowding', 'running', 'camera_offline',
                    -- later versions (kept so the contract does not change)
                    'unusual_movement', 'fight', 'fall', 'robbery', 'suspicious_behaviour',
                    'forced_entry', 'customer_wait_over', 'queue_over_limit',
                    'cash_drawer_no_sale', 'fire', 'smoke', 'camera_tamper')),
    confidence   numeric(4,3)  NOT NULL CHECK (confidence BETWEEN 0 AND 1),   -- API: confidence
    occurred_at  timestamptz   NOT NULL,                                       -- API: occurred_at (UTC)
    meta         jsonb         NOT NULL DEFAULT '{}',                          -- API: meta, e.g. {"zone":"entrance","people":3}
    status       text          NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'false_alarm')),
    created_at   timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX idx_events_branch_time      ON events (branch_id, occurred_at DESC);
CREATE INDEX idx_events_branch_type_time ON events (branch_id, type, occurred_at DESC);
CREATE INDEX idx_events_camera_time      ON events (camera_id, occurred_at DESC);

-- One clip and thumbnail per event. Files live in storage (S3 compatible); only keys are stored.
CREATE TABLE clips (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id    uuid        NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
    clip_key    text        NOT NULL,   -- API: clip_key,  uploads/branch_<id>/<yyyy-mm-dd>/<event_id>.mp4
    thumb_key   text,                   -- API: thumb_key, .jpg
    duration_s  integer     NOT NULL CHECK (duration_s BETWEEN 1 AND 60),   -- API: duration_s
    created_at  timestamptz NOT NULL DEFAULT now(),
    deleted_at  timestamptz             -- set by the 30 day clean-up job after the file is removed
);
CREATE INDEX idx_clips_cleanup ON clips (created_at) WHERE deleted_at IS NULL;

-- False alarm labels from the apps. The AI service reads them with GET /v1/edge/feedback?since=
CREATE TABLE feedback (
    id              bigserial PRIMARY KEY,
    event_id        uuid        NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id         uuid        NOT NULL REFERENCES users(id),
    is_false_alarm  boolean     NOT NULL,   -- undo sets this to false (or deletes the row)
    reason          text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (event_id, user_id)
);
CREATE INDEX idx_feedback_since ON feedback (created_at);

-- ---------------------------------------------------------------------------
-- 5. Push tokens and audit log
-- ---------------------------------------------------------------------------

CREATE TABLE push_tokens (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token       text        NOT NULL UNIQUE,
    platform    text        NOT NULL CHECK (platform IN ('android', 'ios')),
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
    id           bigserial PRIMARY KEY,
    user_id      uuid REFERENCES users(id),
    action       text        NOT NULL,   -- login, login_failed, rule_changed, camera_added, ...
    object_type  text,
    object_id    text,
    details      jsonb       NOT NULL DEFAULT '{}',
    at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_time ON audit_log (at DESC);

-- ---------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------
-- * Branch scoping: every read of events, clips, cameras goes through user_branches.
--   Keep that in ONE function in the backend and test it.
-- * Retention (proposed): clips and their files are deleted after 30 days; events stay one year.
-- * Not in the MVP (added later): analytics tables (footfall, queue samples, heatmaps),
--   staff attendance, alert delivery log (WhatsApp, voice call), search embeddings,
--   daily summaries, assistant role.
