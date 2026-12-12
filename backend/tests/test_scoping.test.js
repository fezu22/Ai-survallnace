const { randomUUID } = require('crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const { Event, PushToken } = require('../src/models');
const { connectTestDb, clearCollections, makeClient, makeBranch, makeUser, makeCamera, makeEvent, makeDeviceKey, makeJwt } = require('./helpers');

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/surveillance';
  await connectTestDb();
});
beforeEach(async () => { await clearCollections(); });
afterAll(async () => { await mongoose.disconnect(); });
const auth = (user) => `Bearer ${makeJwt(user._id)}`;

async function fixture(other = false) {
  const client = await makeClient();
  const branch = await makeBranch(client, 'A');
  const target = other ? await makeBranch(client, 'B') : branch;
  const manager = await makeUser(client, 'manager', null, branch);
  const camera = await makeCamera(target);
  const event = await makeEvent(target, camera);
  return { manager, branch, camera, event };
}

describe('scoping', () => {
  test('manager cannot see other branch events', async () => {
    const { manager } = await fixture(true);
    const res = await request(app).get('/api/events').set('Authorization', auth(manager)).expect(200);
    expect(res.body.count).toBe(0);
    expect(res.body.results).toEqual([]);
  });
  test('manager cannot get another branch event by id', async () => {
    const { manager, event } = await fixture(true);
    await request(app).get(`/api/events/${event.event_id}`).set('Authorization', auth(manager)).expect(404);
  });
  test('owner sees only own client branches', async () => {
    const a = await makeClient('A');
    const b = await makeClient('B');
    const own = await makeBranch(a);
    await makeBranch(b);
    const owner = await makeUser(a, 'owner');
    const res = await request(app).get('/api/me').set('Authorization', auth(owner)).expect(200);
    expect(res.body.branches.map((branch) => branch.id)).toEqual([String(own._id)]);
  });
  test('client X cannot see client Y events', async () => {
    const x = await makeClient('X');
    const y = await makeClient('Y');
    await makeBranch(x);
    const branch = await makeBranch(y);
    const owner = await makeUser(x, 'owner');
    await makeEvent(branch, await makeCamera(branch));
    const res = await request(app).get('/api/events').set('Authorization', auth(owner)).expect(200);
    expect(res.body.count).toBe(0);
    expect(res.body.results).toEqual([]);
  });
  test.each([
    ['wrong event type', { type: 'invalid_type' }],
    ['confidence above 1', { confidence: 1.5 }],
    ['confidence below 0', { confidence: -0.1 }],
  ])('rejects %s at the edge', async (_name, invalid) => {
    const client = await makeClient();
    const branch = await makeBranch(client);
    const camera = await makeCamera(branch);
    const { rawKey } = await makeDeviceKey(branch);
    const payload = { event_id: randomUUID(), camera_id: camera.camera_key, type: 'crowding', confidence: 0.5,
      occurred_at: '2026-12-10T00:00:00Z', clip_key: `uploads/${branch._id}/clip.mp4`, duration_s: 10, ...invalid };
    await request(app).post('/v1/edge/events').set('Authorization', `Bearer ${rawKey}`).send(payload).expect(400);
    expect(await Event.countDocuments()).toBe(0);
  });
  test('super admin without client can access me', async () => {
    const admin = await makeUser(null, 'super_admin');
    const res = await request(app).get('/api/me').set('Authorization', auth(admin)).expect(200);
    expect(res.body.role).toBe('super_admin');
  });
});

describe('app API', () => {
  test('login accepts Django pbkdf2 password', async () => {
    const user = await makeUser(await makeClient(), 'owner');
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: 'pass' }).expect(200);
    expect(res.body).toEqual(expect.objectContaining({ access: expect.any(String), refresh: expect.any(String) }));
  });
  test('login rejects wrong password', async () => {
    const user = await makeUser(await makeClient(), 'owner');
    await request(app).post('/api/auth/login').send({ email: user.email, password: 'wrong' }).expect(401);
  });
  test('me returns user details and branches', async () => {
    const { manager, branch } = await fixture();
    const res = await request(app).get('/api/me').set('Authorization', auth(manager)).expect(200);
    expect(res.body).toEqual({ email: manager.email, name: manager.name, role: 'manager', branches: [{ id: String(branch._id), name: branch.name }] });
  });
  test('events returns paginated list and count', async () => {
    const { manager, branch, camera } = await fixture();
    for (let i = 0; i < 20; i += 1) await makeEvent(branch, camera);
    const first = await request(app).get('/api/events?page=1').set('Authorization', auth(manager)).expect(200);
    expect(first.body.count).toBe(21);
    expect(first.body.results).toHaveLength(20);
    const second = await request(app).get('/api/events?page=2').set('Authorization', auth(manager)).expect(200);
    expect(second.body.count).toBe(21);
    expect(second.body.results).toHaveLength(1);
  });
  test('event detail returns requested event', async () => {
    const { manager, event } = await fixture();
    const res = await request(app).get(`/api/events/${event.event_id}`).set('Authorization', auth(manager)).expect(200);
    expect(res.body).toEqual(expect.objectContaining({ id: event.event_id, type: event.type, status: 'new' }));
  });
  test('event detail returns 404 for wrong branch', async () => {
    const { manager, event } = await fixture(true);
    await request(app).get(`/api/events/${event.event_id}`).set('Authorization', auth(manager)).expect(404);
  });
  test('posting false alarm sets status', async () => {
    const { manager, event } = await fixture();
    const res = await request(app).post(`/api/events/${event.event_id}/false-alarm`).set('Authorization', auth(manager)).expect(200);
    expect(res.body.status).toBe('false_alarm');
    expect((await Event.findById(event._id)).status).toBe('false_alarm');
  });
  test('deleting false alarm resets status', async () => {
    const { manager, event } = await fixture();
    const url = `/api/events/${event.event_id}/false-alarm`;
    await request(app).post(url).set('Authorization', auth(manager)).expect(200);
    const res = await request(app).delete(url).set('Authorization', auth(manager)).expect(200);
    expect(res.body.status).toBe('new');
    expect((await Event.findById(event._id)).status).toBe('new');
  });
  test('devices creates push token', async () => {
    const user = await makeUser(await makeClient(), 'owner');
    await request(app).post('/api/devices').set('Authorization', auth(user)).send({ token: 'test-token', platform: 'android' }).expect(201);
    expect(await PushToken.findOne({ token: 'test-token', user_id: user._id, platform: 'android' })).not.toBeNull();
  });
  test('me requires a token', async () => {
    await request(app).get('/api/me').expect(401);
  });
  test('refresh returns an access token', async () => {
    const user = await makeUser(await makeClient(), 'owner');
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: 'pass' }).expect(200);
    const res = await request(app).post('/api/auth/refresh').send({ refresh: login.body.refresh }).expect(200);
    expect(res.body.access).toEqual(expect.any(String));
    await request(app).get('/api/me').set('Authorization', `Bearer ${res.body.access}`).expect(200);
  });
  test('manager cannot mark another branch event as false alarm', async () => {
    const { manager, event } = await fixture(true);
    await request(app).post(`/api/events/${event.event_id}/false-alarm`).set('Authorization', auth(manager)).expect(404);
    expect((await Event.findById(event._id)).status).toBe('new');
  });
});
