const express = require('express');
const { randomBytes } = require('crypto');
const { deviceKeyAuth } = require('../middleware/auth');
const { Camera, Zone, CameraStatusHistory, Event, Clip, Feedback } = require('../models');
const { decryptRtsp } = require('../services/encryption');
const { getSignedUploadUrl } = require('../services/r2');
const { sendPushToBranch } = require('../services/push');

const router = express.Router();
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const EVENT_TYPES = [
  'after_hours_motion', 'crowding', 'running', 'camera_offline', 'unusual_movement',
  'fight', 'fall', 'robbery', 'suspicious_behaviour', 'forced_entry',
  'customer_wait_over', 'queue_over_limit', 'cash_drawer_no_sale', 'fire', 'smoke', 'camera_tamper',
];
const nonempty = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));
const badRequest = (res, detail) => res.status(400).json({ error: detail });

router.use(deviceKeyAuth);
router.use(asyncRoute(async (req, res, next) => {
  await req.deviceKey.populate('branch_id');
  if (!req.deviceKey.branch_id) return res.status(401).json({ detail: 'Invalid credentials' });
  return next();
}));

router.get('/config', asyncRoute(async (req, res) => {
  const branch = req.deviceKey.branch_id;
  const cameras = await Camera.find({ branch_id: branch._id, enabled: true });
  const zones = await Zone.find({ camera_id: { $in: cameras.map((camera) => camera._id) } });
  return res.json({
    branch_id: String(branch._id),
    rules: { after_hours_start: branch.after_hours_start, after_hours_end: branch.after_hours_end,
      crowd_limit: branch.crowd_limit, running_enabled: branch.running_enabled },
    cameras: cameras.map((camera) => ({
      camera_id: camera.camera_key, name: camera.name, rtsp_url: decryptRtsp(camera.rtsp_url_encrypted),
      zones: zones.filter((zone) => String(zone.camera_id) === String(camera._id))
        .map((zone) => ({ name: zone.name, type: zone.type, polygon: zone.polygon })),
    })),
  });
}));

router.post('/heartbeat', asyncRoute(async (req, res) => {
  const { cameras = [], software_version, queue_size } = req.body || {};
  if (!Array.isArray(cameras) || (software_version !== undefined && typeof software_version !== 'string') ||
      (queue_size !== undefined && !Number.isInteger(queue_size)) ||
      cameras.some((item) => !item || !nonempty(item.camera_id, 64) || !['online', 'offline'].includes(item.status))) {
    return badRequest(res, 'Invalid heartbeat.');
  }
  const now = new Date();
  for (const item of cameras) {
    const camera = await Camera.findOne({ branch_id: req.deviceKey.branch_id._id, camera_key: item.camera_id });
    if (!camera) continue;
    if (camera.status !== item.status) await CameraStatusHistory.create({ camera_id: camera._id, status: item.status });
    camera.status = item.status;
    camera.last_seen = now;
    await camera.save();
  }
  return res.json({ ok: true });
}));

router.post('/uploads', asyncRoute(async (req, res) => {
  const { camera_id, kind, content_type } = req.body || {};
  if (!nonempty(camera_id, 64) || !['clip', 'thumb'].includes(kind) || !nonempty(content_type, 100)) {
    return badRequest(res, 'Invalid upload request.');
  }
  const storageKey = `uploads/${req.deviceKey.branch_id._id}/${new Date().toISOString().slice(0, 10)}/${randomBytes(4).toString('hex')}.${kind === 'clip' ? 'mp4' : 'jpg'}`;
  const signed = await getSignedUploadUrl(storageKey, content_type);
  return res.json({ upload_url: signed.upload_url, storage_key: storageKey });
}));

router.post('/events', asyncRoute(async (req, res) => {
  const { event_id, camera_id, type, confidence, occurred_at, clip_key, thumb_key, duration_s, meta } = req.body || {};
  const prefix = `uploads/${req.deviceKey.branch_id._id}/`;
  if (typeof event_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(event_id)) return badRequest(res, 'event_id must be a UUID.');
  if (!nonempty(camera_id, 64)) return badRequest(res, 'camera_id is required (maximum 64 characters).');
  if (!EVENT_TYPES.includes(type)) return badRequest(res, 'type is not a supported event type.');
  if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) return badRequest(res, 'confidence must be between 0 and 1.');
  if (!validDate(occurred_at)) return badRequest(res, 'occurred_at must be an ISO datetime.');
  if (!nonempty(clip_key, 300) || !clip_key.startsWith(prefix)) return badRequest(res, 'clip_key must belong to the device branch.');
  if (thumb_key !== undefined && thumb_key !== '' && (!nonempty(thumb_key, 300) || !thumb_key.startsWith(prefix))) return badRequest(res, 'thumb_key must belong to the device branch.');
  if (!Number.isInteger(duration_s) || duration_s < 1 || duration_s > 60) return badRequest(res, 'duration_s must be an integer from 1 to 60.');
  const branch = req.deviceKey.branch_id;
  const camera = await Camera.findOne({ branch_id: branch._id, camera_key: camera_id });
  if (!camera) return badRequest(res, 'camera_id not found for this branch.');
  let event;
  let created = false;
  try {
    event = await Event.create({ event_id, branch_id: branch._id, camera_id: camera._id, type, confidence, occurred_at, meta: meta === undefined ? {} : meta });
    created = true;
  } catch (err) {
    if (err.code !== 11000) throw err;
    event = await Event.findOne({ event_id });
    if (!event) throw err;
  }
  if (String(event.branch_id) !== String(branch._id)) return res.status(409).json({ error: 'Event belongs to another branch.' });
  try {
    await Clip.updateOne({ event_id: event._id }, { $setOnInsert: { event_id: event._id, clip_key, thumb_key: thumb_key || '', duration_s } }, { upsert: true, runValidators: true });
  } catch (err) {
    if (err.code !== 11000 || !(await Clip.findOne({ event_id: event._id }))) throw err;
  }
  if (created) {
    try { await sendPushToBranch(branch, event); } catch (_) { /* Push failures must not block ingestion. */ }
  }
  return res.status(created ? 201 : 200).json({ event_id: event.event_id });
}));

router.get('/feedback', asyncRoute(async (req, res) => {
  const { since } = req.query;
  if (since !== undefined && !validDate(since)) return badRequest(res, "Invalid 'since' datetime.");
  const eventIds = await Event.find({ branch_id: req.deviceKey.branch_id._id }).distinct('_id');
  const query = { event_id: { $in: eventIds }, is_false_alarm: true };
  if (since !== undefined) query.created_at = { $gte: new Date(since) };
  const feedback = await Feedback.find(query).populate('event_id').sort({ created_at: 1 });
  return res.json({ results: feedback.filter((item) => item.event_id).map((item) => ({
    event_id: String(item.event_id.event_id), is_false_alarm: item.is_false_alarm, at: item.created_at,
  })) });
}));

module.exports = router;
