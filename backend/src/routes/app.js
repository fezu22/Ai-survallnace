const express = require('express');
const jwt = require('jsonwebtoken');
const { Branch, User, UserBranch, Event, Clip, Feedback, PushToken } = require('../models');
const { jwtAuth } = require('../middleware/auth');
const { verifyDjangoPassword } = require('../services/djangoPassword');
const { getSignedDownloadUrl } = require('../services/r2');

const router = express.Router();
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const invalidCredentials = (res) => res.status(401).json({ detail: 'Invalid credentials' });
const signToken = (userId, expiresIn) => jwt.sign({ sub: String(userId) }, process.env.JWT_SECRET, { expiresIn });

async function branchIdsFor(user) {
  if (user.role === 'super_admin') return Branch.find({}).distinct('_id');
  if (user.role === 'owner') return Branch.find({ client_id: user.client_id }).distinct('_id');
  if (user.role === 'manager') return UserBranch.find({ user_id: user._id }).distinct('branch_id');
  return [];
}

async function serializeEvent(event, clip) {
  const available = clip && !clip.deleted_at;
  const [clipUrl, thumbUrl] = await Promise.all([
    available && clip.clip_key ? getSignedDownloadUrl(clip.clip_key) : null,
    available && clip.thumb_key ? getSignedDownloadUrl(clip.thumb_key) : null,
  ]);
  return {
    id: event.event_id, type: event.type,
    camera_name: event.camera_id ? event.camera_id.name : null,
    branch_name: event.branch_id ? event.branch_id.name : null,
    occurred_at: event.occurred_at, confidence: event.confidence, status: event.status,
    duration_s: available ? clip.duration_s : null, clip_url: clipUrl, thumb_url: thumbUrl,
  };
}

async function scopedEvent(req) {
  const branchIds = await branchIdsFor(req.user);
  return Event.findOne({ event_id: req.params.event_id, branch_id: { $in: branchIds } })
    .populate('camera_id').populate('branch_id');
}

async function eventResponse(event) {
  const clip = await Clip.findOne({ event_id: event._id });
  return serializeEvent(event, clip);
}

router.post('/auth/login', asyncRoute(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') return invalidCredentials(res);
  const user = await User.findOne({ email });
  if (!user || !user.is_active || !(await verifyDjangoPassword(password, user.password))) return invalidCredentials(res);
  return res.json({ access: signToken(user._id, '7d'), refresh: signToken(user._id, '30d') });
}));

router.post('/auth/refresh', asyncRoute(async (req, res) => {
  let payload;
  try {
    payload = jwt.verify((req.body || {}).refresh, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (_) {
    return invalidCredentials(res);
  }
  if (!payload || !payload.sub) return invalidCredentials(res);
  return res.json({ access: signToken(payload.sub, '7d') });
}));

router.get('/me', jwtAuth, asyncRoute(async (req, res) => {
  const ids = await branchIdsFor(req.user);
  const filter = { _id: { $in: ids } };
  if (req.user.role !== 'manager') filter.is_active = true;
  const branches = await Branch.find(filter);
  return res.json({ email: req.user.email, name: req.user.name, role: req.user.role,
    branches: branches.map((branch) => ({ id: branch._id, name: branch.name })) });
}));

router.get('/events', jwtAuth, asyncRoute(async (req, res) => {
  const rawPage = req.query.page === undefined ? '1' : req.query.page;
  if (typeof rawPage !== 'string' || !/^[1-9]\d*$/.test(rawPage) || !Number.isSafeInteger(Number(rawPage))) {
    return res.status(400).json({ detail: 'Invalid page' });
  }
  const page = Number(rawPage);
  const filter = { branch_id: { $in: await branchIdsFor(req.user) } };
  const [count, events] = await Promise.all([
    Event.countDocuments(filter),
    Event.find(filter).populate('camera_id').populate('branch_id').sort({ occurred_at: -1 }).skip((page - 1) * 20).limit(20),
  ]);
  const clips = await Clip.find({ event_id: { $in: events.map((event) => event._id) } });
  const clipsByEvent = new Map(clips.map((clip) => [String(clip.event_id), clip]));
  const results = await Promise.all(events.map((event) => serializeEvent(event, clipsByEvent.get(String(event._id)))));
  return res.json({ count, next: page * 20 < count ? page + 1 : null, previous: page > 1 ? page - 1 : null, results });
}));

router.get('/events/:event_id', jwtAuth, asyncRoute(async (req, res) => {
  const event = await scopedEvent(req);
  if (!event) return res.status(404).json({ detail: 'Not found' });
  return res.json(await eventResponse(event));
}));

async function updateFalseAlarm(req, res, isFalseAlarm) {
  const event = await scopedEvent(req);
  if (!event) return res.status(404).json({ detail: 'Not found' });
  event.status = isFalseAlarm ? 'false_alarm' : 'new';
  await event.save();
  if (isFalseAlarm) {
    await Feedback.findOneAndUpdate({ event_id: event._id, user_id: req.user._id },
      { $set: { is_false_alarm: true } }, { upsert: true, new: true, runValidators: true });
  } else {
    await Feedback.deleteOne({ event_id: event._id, user_id: req.user._id });
  }
  return res.json(await eventResponse(event));
}
router.post('/events/:event_id/false-alarm', jwtAuth, asyncRoute((req, res) => updateFalseAlarm(req, res, true)));
router.delete('/events/:event_id/false-alarm', jwtAuth, asyncRoute((req, res) => updateFalseAlarm(req, res, false)));

router.post('/devices', jwtAuth, asyncRoute(async (req, res) => {
  const { token, platform } = req.body || {};
  if (typeof token !== 'string' || !token || token.length > 400 || !['android', 'ios'].includes(platform)) {
    return res.status(400).json({ detail: 'Invalid token or platform' });
  }
  await PushToken.findOneAndUpdate({ token }, { $set: { user_id: req.user._id, platform } },
    { upsert: true, new: true, runValidators: true });
  return res.status(201).json({ token, platform });
}));

module.exports = router;
