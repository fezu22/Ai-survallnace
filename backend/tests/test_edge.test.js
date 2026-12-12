const { randomUUID } = require('crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const { Camera, Event, Clip, Feedback } = require('../src/models');
const { connectTestDb, clearCollections, makeClient, makeBranch, makeCamera, makeDeviceKey, makeEvent, makeUser } = require('./helpers');

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/surveillance';
  await connectTestDb();
});
beforeEach(clearCollections);
afterAll(async () => { await mongoose.disconnect(); });
const auth = (key) => `Bearer ${key}`;
function payload(camera, branch, eventId = randomUUID()) {
  const prefix = `uploads/${branch ? branch._id : 'branch'}/2026-12-10`;
  return { event_id: eventId, camera_id: camera, type: 'after_hours_motion', confidence: 0.85,
    occurred_at: '2026-12-10T01:00:00Z', clip_key: `${prefix}/test.mp4`,
    thumb_key: `${prefix}/test.jpg`, duration_s: 15, meta: {} };
}

test('same event ID twice creates one event and one clip', async () => {
  const branch = await makeBranch(await makeClient());
  await makeCamera(branch);
  const { rawKey } = await makeDeviceKey(branch);
  const data = payload('cam_1', branch);
  await request(app).post('/v1/edge/events').set('Authorization', auth(rawKey)).send(data).expect(201);
  await request(app).post('/v1/edge/events').set('Authorization', auth(rawKey)).send(data).expect(200);
  const events = await Event.find({ event_id: data.event_id });
  expect(events).toHaveLength(1);
  expect(await Clip.countDocuments({ event_id: events[0]._id })).toBe(1);
});

test('wrong key returns 401', async () => {
  await request(app).post('/v1/edge/events').set('Authorization', auth('wrong-key-totally')).send(payload('cam_1')).expect(401);
});

test('key cannot post camera of another branch', async () => {
  const client = await makeClient();
  const a = await makeBranch(client, 'A');
  const b = await makeBranch(client, 'B');
  await makeCamera(b, 'cam_b');
  const { rawKey } = await makeDeviceKey(a);
  await request(app).post('/v1/edge/events').set('Authorization', auth(rawKey)).send(payload('cam_b', a)).expect(400);
});

test('other branch storage key is rejected', async () => {
  const client = await makeClient();
  const a = await makeBranch(client, 'A');
  const b = await makeBranch(client, 'B');
  await makeCamera(a);
  const { rawKey } = await makeDeviceKey(a);
  await request(app).post('/v1/edge/events').set('Authorization', auth(rawKey)).send(payload('cam_1', b)).expect(400);
});

test('duplicate event from another branch returns conflict', async () => {
  const client = await makeClient();
  const a = await makeBranch(client, 'A');
  const b = await makeBranch(client, 'B');
  const event = await makeEvent(a, await makeCamera(a));
  await makeCamera(b);
  const { rawKey } = await makeDeviceKey(b);
  await request(app).post('/v1/edge/events').set('Authorization', auth(rawKey)).send(payload('cam_1', b, event.event_id)).expect(409);
  expect(await Clip.countDocuments({ event_id: event._id })).toBe(0);
});

test('config includes RTSP URL when camera secret is unset', async () => {
  const secret = process.env.CAMERA_KEY_SECRET;
  delete process.env.CAMERA_KEY_SECRET;
  try {
    const branch = await makeBranch(await makeClient());
    await makeCamera(branch);
    const { rawKey } = await makeDeviceKey(branch);
    const res = await request(app).get('/v1/edge/config').set('Authorization', auth(rawKey)).expect(200);
    expect(res.body.cameras[0].rtsp_url).toBe('enc');
  } finally {
    if (secret === undefined) delete process.env.CAMERA_KEY_SECRET;
    else process.env.CAMERA_KEY_SECRET = secret;
  }
});

test('heartbeat updates camera status', async () => {
  const branch = await makeBranch(await makeClient());
  const camera = await makeCamera(branch);
  const { rawKey } = await makeDeviceKey(branch);
  await request(app).post('/v1/edge/heartbeat').set('Authorization', auth(rawKey))
    .send({ cameras: [{ camera_id: camera.camera_key, status: 'online' }] }).expect(200);
  const updated = await Camera.findById(camera._id);
  expect(updated.status).toBe('online');
  expect(updated.last_seen).not.toBeNull();
});

test.each([
  ['wrong event type', { type: 'invalid_type' }],
  ['confidence above 1', { confidence: 1.5 }],
])('rejects %s', async (_name, invalid) => {
  const branch = await makeBranch(await makeClient());
  await makeCamera(branch);
  const { rawKey } = await makeDeviceKey(branch);
  await request(app).post('/v1/edge/events').set('Authorization', auth(rawKey))
    .send({ ...payload('cam_1', branch), ...invalid }).expect(400);
  expect(await Event.countDocuments()).toBe(0);
});

test('feedback returns false alarms since the requested date for this branch', async () => {
  const client = await makeClient();
  const branch = await makeBranch(client, 'A');
  const other = await makeBranch(client, 'B');
  const camera = await makeCamera(branch);
  const user = await makeUser(client, 'owner');
  const recent = await makeEvent(branch, camera);
  const old = await makeEvent(branch, camera);
  const negative = await makeEvent(branch, camera);
  const otherEvent = await makeEvent(other, await makeCamera(other));
  await Feedback.create([
    { event_id: recent, user_id: user, is_false_alarm: true, created_at: new Date('2026-12-11T00:00:00Z') },
    { event_id: old, user_id: user, is_false_alarm: true, created_at: new Date('2026-12-09T00:00:00Z') },
    { event_id: negative, user_id: user, is_false_alarm: false, created_at: new Date('2026-12-11T00:00:00Z') },
    { event_id: otherEvent, user_id: user, is_false_alarm: true, created_at: new Date('2026-12-11T00:00:00Z') },
  ]);
  const { rawKey } = await makeDeviceKey(branch);
  const res = await request(app).get('/v1/edge/feedback').query({ since: '2026-12-10T00:00:00Z' })
    .set('Authorization', auth(rawKey)).expect(200);
  expect(res.body.results).toEqual([{ event_id: recent.event_id, is_false_alarm: true, at: '2026-12-11T00:00:00.000Z' }]);
});


test('config handles an unavailable legacy camera URL without failing', async () => {
  const branch = await makeBranch(await makeClient());
  const camera = await makeCamera(branch);
  camera.rtsp_url_encrypted = 'ENCRYPTED_PLACEHOLDER';
  await camera.save();
  const { rawKey } = await makeDeviceKey(branch);
  const res = await request(app).get('/v1/edge/config').set('Authorization', auth(rawKey)).expect(200);
  expect(res.body.cameras[0].rtsp_url).toBeNull();
});

test('invalid branch storage key explains the rejected field', async () => {
  const branch = await makeBranch(await makeClient());
  await makeCamera(branch);
  const { rawKey } = await makeDeviceKey(branch);
  const data = { ...payload('cam_1', branch), clip_key: 'uploads/wrong/test.mp4' };
  const res = await request(app).post('/v1/edge/events').set('Authorization', auth(rawKey)).send(data).expect(400);
  expect(res.body.error).toBe('clip_key must belong to the device branch.');
});
